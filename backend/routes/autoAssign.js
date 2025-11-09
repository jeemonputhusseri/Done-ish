const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const { parseISO, format, eachDayOfInterval, isAfter } = require('date-fns');
const { getCapacityForIteration } = require('../utils/capacityCalculator');
const { getEmployeeStorySchedule, findAvailableDays, isWorkingDay } = require('../utils/dayScheduler');

// Auto-assign stories to developers across PI iterations with day-level scheduling
router.post('/stories', async (req, res) => {
  try {
    const db = getDb();
    const { piId, iterationId, ignoreLocked = true } = req.body;

    if (!piId && !iterationId) {
      res.status(400).json({ error: 'Either piId or iterationId is required' });
      return;
    }

    // Get stories for planning - EXCLUDE completed AND backlog
    // Include stories that are:
    // 1. Not completed (status != 'completed')
    // 2. Not in backlog (status != 'backlog') - backlog stories are not ready for planning
    // 3. Not already fully planned (if they have assignee, iteration, and day info, skip them)
    // 4. For PI-level: unassigned OR in this PI's iterations
    // 5. For iteration-level: unassigned OR in this iteration
    let query = `SELECT s.*, e.priority as epicPriority, e.startDate as epicStartDate, s.plannedStartDate
                 FROM stories s 
                 LEFT JOIN epics e ON s.epicId = e.id 
                 WHERE s.status != 'completed' 
                 AND s.status != 'backlog'`;
    const params = [];
    
    if (ignoreLocked) {
      query += " AND (s.assigneeLocked = 0 OR s.assigneeLocked IS NULL)";
    }
    
    // Exclude already fully planned stories (have assignee, iterationId, startDay, endDay)
    // These are already planned and should not be reassigned
    query += " AND NOT (s.assigneeId IS NOT NULL AND s.assigneeId != '' AND s.iterationId IS NOT NULL AND s.startDay IS NOT NULL AND s.endDay IS NOT NULL)";
    
    if (piId) {
      // Get stories that are either:
      // 1. Not assigned to any iteration yet (s.iterationId IS NULL)
      // 2. Assigned to an iteration in this PI (but not fully planned)
      query += " AND (s.iterationId IS NULL OR EXISTS (SELECT 1 FROM iterations i WHERE i.id = s.iterationId AND i.piId = ?))";
      params.push(piId);
    } else if (iterationId) {
      // For specific iteration: include unassigned stories OR stories already in this iteration (but not fully planned)
      query += " AND (s.iterationId IS NULL OR s.iterationId = ?)";
      params.push(iterationId);
    }
    
    // If ignoreLocked is false, only get completely unassigned stories
    if (!ignoreLocked) {
      query += " AND (s.assigneeId IS NULL OR s.assigneeId = '')";
    }
    
    // Sort by priority: Epic priority first (P1=1 is highest), then story priority (P1=1 is highest)
    // Lower number = higher priority, so ASC is correct
    query += " ORDER BY COALESCE(e.priority, 999) ASC, s.priority ASC, s.createdAt ASC";
    
    // Log the query for debugging
    console.log('Auto-assign query:', query);
    console.log('Query params:', params);
    
    db.all(query, params, async (err, stories) => {
      if (err) {
        console.error('Query error:', err);
        res.status(500).json({ error: err.message });
        return;
      }
      
      console.log(`Found ${stories.length} stories for planning`);
      if (stories.length > 0) {
        console.log('Sample story:', {
          id: stories[0].id,
          name: stories[0].name,
          status: stories[0].status,
          priority: stories[0].priority,
          epicPriority: stories[0].epicPriority,
          estimatedHours: stories[0].estimatedHours,
          storyPoints: stories[0].storyPoints,
        });
      }

      // Get all employees
      db.all("SELECT * FROM employees", async (err, employees) => {
        if (err) {
          console.error('Employee query error:', err);
          res.status(500).json({ error: err.message });
          return;
        }
        
        console.log(`Found ${employees.length} employees`);

        // Get PI and iterations
        let pi = null;
        let iterations = [];
        
        if (piId) {
          db.get("SELECT * FROM pis WHERE id = ?", [piId], async (err, piRow) => {
            if (err || !piRow) {
              res.status(404).json({ error: 'PI not found' });
              return;
            }
            pi = piRow;
            
            db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId], async (err, iters) => {
              if (err) {
                res.status(500).json({ error: err.message });
                return;
              }
              iterations = iters || [];
              console.log(`Found ${iterations.length} iterations for PI`);
              if (iterations.length > 0) {
                console.log('First iteration:', {
                  id: iterations[0].id,
                  iterationNumber: iterations[0].iterationNumber,
                  startDate: iterations[0].startDate,
                  endDate: iterations[0].endDate,
                });
              }
              await performAssignment(stories, employees, pi, iterations, res, db, false, ignoreLocked);
            });
          });
        } else if (iterationId) {
          db.get("SELECT * FROM iterations WHERE id = ?", [iterationId], async (err, iter) => {
            if (err || !iter) {
              res.status(404).json({ error: 'Iteration not found' });
              return;
            }
            iterations = [iter];
            db.get("SELECT * FROM pis WHERE id = ?", [iter.piId], async (err, piRow) => {
              pi = piRow;
              await performAssignment(stories, employees, pi, iterations, res, db, false, ignoreLocked);
            });
          });
        }
      });
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Replan assignments for a specific employee when a story is manually prioritized
router.post('/replan/:employeeId', async (req, res) => {
  try {
    const db = getDb();
    const { employeeId } = req.params;
    const { piId } = req.body;

    if (!piId) {
      res.status(400).json({ error: 'piId is required' });
      return;
    }

    // Get all stories assigned to this employee in the PI (excluding locked ones)
    db.all(
      `SELECT s.*, e.priority as epicPriority, e.startDate as epicStartDate, s.plannedStartDate
       FROM stories s 
       LEFT JOIN epics e ON s.epicId = e.id
       JOIN iterations i ON s.iterationId = i.id
       WHERE s.assigneeId = ? AND i.piId = ? AND s.status != 'completed'
       AND (s.assigneeLocked = 0 OR s.assigneeLocked IS NULL)
       ORDER BY COALESCE(e.priority, 999) ASC, s.priority ASC, s.createdAt ASC`,
      [employeeId, piId],
      async (err, stories) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }

        // Get employee
        db.get("SELECT * FROM employees WHERE id = ?", [employeeId], async (err, employee) => {
          if (err || !employee) {
            res.status(404).json({ error: 'Employee not found' });
            return;
          }

          // Get PI and iterations
          db.get("SELECT * FROM pis WHERE id = ?", [piId], async (err, pi) => {
            if (err || !pi) {
              res.status(404).json({ error: 'PI not found' });
              return;
            }

            db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId], async (err, iterations) => {
              if (err) {
                res.status(500).json({ error: err.message });
                return;
              }

              // First, clear existing assignments (but keep the stories)
              for (const story of stories) {
                await new Promise((resolve, reject) => {
                  db.run(
                    "UPDATE stories SET assigneeId = NULL, iterationId = NULL, startDate = NULL, endDate = NULL, startDay = NULL, endDay = NULL WHERE id = ?",
                    [story.id],
                    (err) => err ? reject(err) : resolve()
                  );
                });
              }

              // Now reassign them
              await performAssignment(stories, [employee], pi, iterations, res, db, true, true);
            });
          });
        });
      }
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

async function performAssignment(stories, employees, pi, iterations, res, db, isReplan = false, ignoreLocked = true) {
  const assignments = [];
  const unassignedStories = [];
  
  // Get existing schedule for each employee and calculate total allocated hours
  const employeeSchedules = new Map();
  const employeeTotalAllocated = new Map();
  
  for (const employee of employees) {
    if (pi) {
      const schedule = await getEmployeeStorySchedule(employee.id, pi.id);
      employeeSchedules.set(employee.id, schedule);
      
      // Calculate total allocated hours across all days
      let totalHours = 0;
      for (const [dateStr, dayInfo] of schedule.entries()) {
        totalHours += dayInfo.hours || 0;
      }
      employeeTotalAllocated.set(employee.id, totalHours);
    } else {
      employeeTotalAllocated.set(employee.id, 0);
    }
  }

  // Sort stories by priority: Epic priority first (P1=1 is highest), then story priority (P1=1 is highest)
  // Lower number = higher priority, so P1 (1) comes before P2 (2), etc.
  const sortedStories = [...stories].sort((a, b) => {
    // First compare epic priority (lower number = higher priority)
    const epicPriorityA = a.epicPriority ?? 999; // Use nullish coalescing
    const epicPriorityB = b.epicPriority ?? 999;
    if (epicPriorityA !== epicPriorityB) {
      return epicPriorityA - epicPriorityB; // P1 (1) < P2 (2), so P1 comes first
    }
    // If epic priorities are equal, compare story priority
    const storyPriorityA = a.priority ?? 999;
    const storyPriorityB = b.priority ?? 999;
    if (storyPriorityA !== storyPriorityB) {
      return storyPriorityA - storyPriorityB; // P1 (1) < P2 (2), so P1 comes first
    }
    // If both priorities are equal, use creation date (older first)
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });

  // Assign stories in priority order, always trying the earliest iteration first
  // This ensures ITR1 fills up before moving to ITR2
  for (const story of sortedStories) {
    // Skip if story was already assigned in this run
    const alreadyAssigned = assignments.find(a => a.storyId === story.id);
    if (alreadyAssigned) {
      continue;
    }
    
    // Skip if already fully planned (has assignee, iteration, and day info)
    if (story.assigneeId && story.assigneeId !== '' && 
        story.iterationId && story.startDay != null && story.endDay != null) {
      continue;
    }
    
    // Skip if locked
    if (story.assigneeId && story.assigneeLocked) {
      continue;
    }
    
    // Skip if backlog or completed
    if (story.status === 'backlog' || story.status === 'completed') {
      continue;
    }

    // Skip if story doesn't have estimated hours or story points
    const storyHours = story.estimatedHours || (story.storyPoints ? story.storyPoints * 8 : 0);
    if (!storyHours || storyHours <= 0) {
      continue; // Skip stories without time estimates
    }
    
    console.log(`\nAssigning story: "${story.name}" (P${story.priority || 'X'}, Epic P${story.epicPriority || 'X'}, ${storyHours}h)`);
    
    // Track if story was assigned
    let storyAssigned = false;
    
    // Try to assign to iterations in order (ITR1, ITR2, ITR3, etc.)
    // This ensures earlier iterations are filled first
    for (const iteration of iterations) {
      console.log(`  Trying ITR${iteration.iterationNumber}...`);
      
      // Find best employee and available days
      // P1 stories get priority - they can overlap iterations
      let bestAssignment = null;
      let bestScore = -Infinity;

      for (const employee of employees) {
        try {
          // Get capacity for this iteration
          const capacity = await getCapacityForIteration(employee.id, iteration.id);
          const availableHours = capacity.availableHours || (employee.dailyCapacity * 10);
          const allocatedHours = capacity.allocatedHours || 0;
          const remainingCapacity = availableHours - allocatedHours;

          // NOTE: We don't pre-check capacity here because findAvailableDays handles
          // cross-iteration spanning. If an employee has 56h in ITR1 but needs 60h,
          // they might span 56h in ITR1 + 4h in ITR2. Let findAvailableDays decide!

          // Get existing schedule for this employee
          const schedule = employeeSchedules.get(employee.id) || new Map();

          // Determine planned start date: story.plannedStartDate takes precedence, else epic.startDate
          const plannedStartDate = story.plannedStartDate || story.epicStartDate || null;

          // Find available days - P1 stories can overlap iterations
          // Pass all iterations to allow cross-iteration assignments
          const availableDays = await findAvailableDays(
            employee.id,
            iteration.id,
            storyHours,
            employee.dailyCapacity,
            schedule,
            iterations, // Pass all iterations for cross-iteration support
            employee.startDate,
            employee.endDate,
            plannedStartDate  // Pass planned start date constraint
          );

          if (!availableDays) {
            console.log(`    ✗ ${employee.name}: No available days in ITR${iteration.iterationNumber}`);
            continue; // No available days in this iteration
          }

          console.log(`    ✓ ${employee.name}: Found days in ITR${iteration.iterationNumber}, spans=${availableDays.spansIterations}, endIter=${availableDays.endIterationNumber || 'N/A'}`);

          // Calculate score to prioritize underutilized team members
          const utilization = availableHours > 0 ? (allocatedHours / availableHours) * 100 : 100;
          
          // Priority boost for high-priority stories
          const priorityBoost = story.priority ? (100 - story.priority * 10) : 0; // P1 gets +90, P2 gets +80, etc.
          const epicPriorityBoost = story.epicPriority ? (100 - story.epicPriority * 10) : 0; // Epic P1 gets +90, etc.
          
          // AGGRESSIVE underutilization boost - STRONGLY prioritize employees with low utilization
          // This ensures work is distributed evenly across the team
          let underutilizationBoost = 0;
          if (utilization < 70) {
            // Heavily favor underutilized employees
            // 0% utilization = +500, 30% = +360, 50% = +240, 69% = +12
            underutilizationBoost = (70 - utilization) * 6;
            
            // Massive extra boost for any priority items on underutilized team members
            // This ensures underutilized members get work FIRST before overloading others
            underutilizationBoost *= 2; // Double the boost
          }
          
          // Penalty for over-utilized employees (> 80%)
          let overutilizationPenalty = 0;
          if (utilization > 80) {
            // Heavy penalty for assigning more work to already busy people
            overutilizationPenalty = (utilization - 80) * 20; // 90% gets -200, 95% gets -300
          }
          
          // Calculate final score
          // Prioritize: underutilized employees >> priority >> remaining capacity
          // For underutilized employees (< 70%), ignore remaining capacity differences
          // This ensures work is distributed evenly regardless of individual iteration capacity
          const capacityComponent = utilization < 70 
            ? 0  // Ignore capacity differences for underutilized employees
            : (remainingCapacity / 100); // Only consider capacity for normally/over-utilized employees
          
          // Tie-breaker: prefer employees with less total allocated work across ALL iterations
          // This ensures truly even distribution when multiple employees are equally underutilized
          const totalAllocated = employeeTotalAllocated.get(employee.id) || 0;
          const tieBreaker = -totalAllocated / 100; // Negative so less work = higher score
          
          // Early iteration bonus - prefer filling earlier iterations first
          // ITR1 gets +200, ITR2 gets +100, ITR3 gets +67, etc.
          const earlyIterationBonus = 200 / iteration.iterationNumber;
          
          const score = 
            underutilizationBoost +         // Biggest factor - distribute work evenly (0 to 840+)
            priorityBoost +                  // High priority items important (0 to 90)
            epicPriorityBoost +              // Epic priority matters (0 to 90)
            earlyIterationBonus +            // Prefer earlier iterations (200 for ITR1, 100 for ITR2)
            capacityComponent -              // Only matters for utilized employees
            (utilization * 5) -              // Penalty for high utilization
            overutilizationPenalty +         // Extra penalty for overloaded employees
            tieBreaker;                      // Prefer employees with less total work
          
          // Debug log for all employees for first few stories
          if (assignments.length < 5) {
            console.log(`  Employee: ${employee.name}, ITR${iteration.iterationNumber}, Util: ${utilization.toFixed(1)}%, ` +
              `TotalWork: ${totalAllocated}h, Score: ${score.toFixed(1)} ` +
              `(early: +${earlyIterationBonus.toFixed(0)}, underutil: +${underutilizationBoost}, priority: +${priorityBoost + epicPriorityBoost})`);
          }

          if (score > bestScore) {
            bestScore = score;
            bestAssignment = {
              employee,
              availableDays,
              capacity,
            };
          }
        } catch (error) {
          console.error(`Error checking employee ${employee.id}:`, error);
          continue;
        }
      }

      if (bestAssignment) {
        const { employee, availableDays } = bestAssignment;
        
        console.log(`  ✓ Assigned to: ${employee.name} (Score: ${bestScore.toFixed(1)})`);
        
        // Use the iteration ID from availableDays (may be different if task spans iterations)
        const targetIterationId = availableDays.iterationId || iteration.id;
        const targetIteration = iterations.find(iter => iter.id === targetIterationId) || iteration;
        
        // Update story in database
        await new Promise((resolve, reject) => {
          db.run(
            `UPDATE stories 
             SET assigneeId = ?, iterationId = ?, startDate = ?, endDate = ?, 
                 startDay = ?, endDay = ?, spansIterations = ?, endIterationNumber = ?, 
                 updatedAt = CURRENT_TIMESTAMP 
             WHERE id = ?`,
            [
              employee.id,
              targetIterationId,
              availableDays.startDate,
              availableDays.endDate,
              availableDays.startDay,
              availableDays.endDay,
              availableDays.spansIterations ? 1 : 0,
              availableDays.endIterationNumber || null,
              story.id
            ],
            (err) => {
              if (err) reject(err);
              else resolve();
            }
          );
        });

        // Update schedule - only include working days
        const schedule = employeeSchedules.get(employee.id) || new Map();
        
        // Validate that we have valid start and end dates
        if (!availableDays.startDate || !availableDays.endDate) {
          console.error(`    ✗ Invalid date range for story assignment: startDate=${availableDays.startDate}, endDate=${availableDays.endDate}`);
          continue; // Skip this assignment
        }
        
        const start = parseISO(availableDays.startDate);
        const end = parseISO(availableDays.endDate);
        
        // Validate that end date is after start date
        if (isAfter(start, end)) {
          console.error(`    ✗ Invalid date range: start date ${availableDays.startDate} is after end date ${availableDays.endDate}`);
          continue; // Skip this assignment
        }
        
        const allDays = eachDayOfInterval({ start, end });
        
        // Count working days only
        let workingDayCount = 0;
        for (const day of allDays) {
          const isWorking = await isWorkingDay(day, employee.id, employee.startDate, employee.endDate);
          if (isWorking) {
            workingDayCount++;
          }
        }
        
        const hoursPerDay = workingDayCount > 0 ? storyHours / workingDayCount : 0;

        // Only add hours for working days
        for (const day of allDays) {
          const isWorking = await isWorkingDay(day, employee.id, employee.startDate, employee.endDate);
          if (isWorking) {
            const dateStr = format(day, 'yyyy-MM-dd');
            const existing = schedule.get(dateStr) || { hours: 0, stories: [] };
            existing.hours += hoursPerDay;
            existing.stories.push({ id: story.id, name: story.name, hours: hoursPerDay });
            schedule.set(dateStr, existing);
          }
        }
        employeeSchedules.set(employee.id, schedule);
        
        // Update total allocated hours for this employee
        const currentTotal = employeeTotalAllocated.get(employee.id) || 0;
        employeeTotalAllocated.set(employee.id, currentTotal + storyHours);

        // Format day info - handle cross-iteration spans
        let dayInfo = `ITR${availableDays.iterationNumber}-D${availableDays.startDay}`;
        if (availableDays.spansIterations && availableDays.endIterationNumber) {
          dayInfo += ` to ITR${availableDays.endIterationNumber}-D${availableDays.endDay}`;
        } else {
          dayInfo += `-D${availableDays.endDay}`;
        }
        dayInfo += ` (ITR${availableDays.iterationNumber}-W${availableDays.weekNumber})`;

        assignments.push({
          storyId: story.id,
          storyName: story.name,
          employeeId: employee.id,
          employeeName: employee.name,
          iterationId: targetIterationId,
          iterationNumber: availableDays.iterationNumber,
          hours: storyHours,
          startDay: availableDays.startDay,
          endDay: availableDays.endDay,
          startDate: availableDays.startDate,
          endDate: availableDays.endDate,
          dayInfo: dayInfo,
          spansIterations: availableDays.spansIterations || false,
        });
        
        // Story assigned successfully - break out of iteration loop
        storyAssigned = true;
        break;
      } else {
        console.log(`  ✗ Could not assign in ITR${iteration.iterationNumber} - trying next iteration...`);
      }
      // If we've tried all iterations and none worked, story remains unassigned
    }
    
    // Log if story couldn't be assigned after trying all iterations
    if (!storyAssigned) {
      const daysNeeded = Math.ceil(storyHours / 8); // Approximate days needed
      console.log(`  ✗✗ Could not assign "${story.name}" (${storyHours}h, ~${daysNeeded} days) after trying all ${iterations.length} iterations`);
      console.log(`     This story may be too large to fit in available capacity across all iterations.`);
      console.log(`     Consider splitting this story into smaller tasks or checking employee availability.`);
    }
  }

  // Build unassigned stories list with reasons
  for (const story of sortedStories) {
    if (!assignments.find(a => a.storyId === story.id)) {
      const storyHours = story.estimatedHours || (story.storyPoints ? story.storyPoints * 8 : 8);
      let reason = 'Unknown reason';
      
      if (story.status === 'backlog') {
        reason = 'Story is in backlog (not ready for planning)';
      } else if (story.status === 'completed') {
        reason = 'Story is completed';
      } else if (story.assigneeId && story.iterationId && story.startDay != null && story.endDay != null) {
        reason = 'Already fully planned';
      } else if (story.assigneeLocked) {
        reason = 'Assignee locked';
      } else if (story.assigneeId && story.iterationId) {
        reason = 'Already assigned to iteration';
      } else if (!storyHours || storyHours <= 0) {
        reason = 'No estimated hours or story points';
      } else if (employees.length === 0) {
        reason = 'No employees available';
      } else if (iterations.length === 0) {
        reason = 'No iterations available';
      } else {
        // Calculate approximate days needed
        const daysNeeded = Math.ceil(storyHours / 8);
        reason = `No available capacity or days (requires ~${daysNeeded} working days, may be too large to fit across all iterations)`;
      }
      
      unassignedStories.push({
        storyId: story.id,
        storyName: story.name,
        reason: reason,
        estimatedHours: storyHours,
      });
    }
  }

  // Log final utilization summary
  console.log('\n=== Assignment Summary ===');
  console.log(`Assigned: ${assignments.length} stories`);
  console.log(`Unassigned: ${unassignedStories.length} stories`);
  
  // Calculate and display final utilization for each employee
  console.log('\nEmployee Utilization After Assignment:');
  for (const employee of employees) {
    let totalAllocated = 0;
    let totalAvailable = 0;
    
    for (const iteration of iterations) {
      try {
        const capacity = await getCapacityForIteration(employee.id, iteration.id);
        totalAllocated += capacity.allocatedHours || 0;
        totalAvailable += capacity.availableHours || (employee.dailyCapacity * 10);
      } catch (err) {
        // Skip this iteration if error
      }
    }
    
    const utilization = totalAvailable > 0 ? (totalAllocated / totalAvailable * 100) : 0;
    const utilizationBar = '█'.repeat(Math.floor(utilization / 5)) + '░'.repeat(20 - Math.floor(utilization / 5));
    console.log(`  ${employee.name}: ${utilization.toFixed(1)}% [${utilizationBar}] ${totalAllocated}h / ${totalAvailable}h`);
  }
  console.log('========================\n');

  res.json({
    message: `Assigned ${assignments.length} out of ${stories.length} stories`,
    assignments,
    unassigned: unassignedStories.length,
    unassignedStories,
    isReplan,
    debug: {
      totalStories: stories.length,
      totalEmployees: employees.length,
      totalIterations: iterations.length,
    },
  });
}

// Clear all assignments
// Auto-assign a single story with optional constraints
router.post('/story/:storyId', async (req, res) => {
  try {
    const db = getDb();
    const { storyId } = req.params;
    const { assigneeId: preferredAssigneeId, iterationId: preferredIterationId } = req.body;

    // Get the story with epic info
    db.get(
      `SELECT s.*, e.priority as epicPriority, e.startDate as epicStartDate, s.plannedStartDate
       FROM stories s 
       LEFT JOIN epics e ON s.epicId = e.id 
       WHERE s.id = ?`,
      [storyId],
      async (err, story) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        if (!story) {
          res.status(404).json({ error: 'Story not found' });
          return;
        }

        // Skip if already fully planned (has all day info)
        if (story.assigneeId && story.assigneeId !== '' && 
            story.iterationId && story.startDay != null && story.endDay != null) {
          res.json({ 
            message: 'Story is already fully planned',
            assigned: false 
          });
          return;
        }

        // Skip if backlog or completed
        if (story.status === 'backlog' || story.status === 'completed') {
          res.status(400).json({ error: 'Cannot assign story in backlog or completed status' });
          return;
        }

        // Skip if locked
        if (story.assigneeId && story.assigneeLocked) {
          res.status(400).json({ error: 'Story assignee is locked' });
          return;
        }

        // Check if story has estimated hours
        const storyHours = story.estimatedHours || (story.storyPoints ? story.storyPoints * 8 : 0);
        if (!storyHours || storyHours <= 0) {
          res.status(400).json({ error: 'Story must have estimated hours or story points to be assigned' });
          return;
        }

        // Determine which employees to consider
        // Priority: preferredAssigneeId (from request) > story.assigneeId (existing) > all employees
        const assigneeToUse = preferredAssigneeId || (story.assigneeId && story.assigneeId !== '' ? story.assigneeId : null);
        
        if (assigneeToUse) {
          // Use the specified employee
          db.get("SELECT * FROM employees WHERE id = ?", [assigneeToUse], async (err, emp) => {
            if (err || !emp) {
              res.status(404).json({ error: 'Assignee not found' });
              return;
            }
            const iterationToUse = preferredIterationId || story.iterationId || null;
            await assignSingleStory(story, [emp], iterationToUse, res, db);
          });
        } else {
          // Use all employees
          db.all("SELECT * FROM employees", async (err, employees) => {
            if (err) {
              res.status(500).json({ error: err.message });
              return;
            }
            const iterationToUse = preferredIterationId || story.iterationId || null;
            await assignSingleStory(story, employees || [], iterationToUse, res, db);
          });
        }
      }
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

async function assignSingleStory(story, employees, preferredIterationId, res, db) {
  try {
    // Determine which iterations to consider
    let iterationsToConsider = [];
    
    if (preferredIterationId) {
      // Use the preferred iteration
      db.get("SELECT * FROM iterations WHERE id = ?", [preferredIterationId], async (err, iter) => {
        if (err || !iter) {
          res.status(404).json({ error: 'Preferred iteration not found' });
          return;
        }
        iterationsToConsider = [iter];
        
        // Get PI for this iteration
        db.get("SELECT * FROM pis WHERE id = ?", [iter.piId], async (err, pi) => {
          if (err || !pi) {
            res.status(404).json({ error: 'PI not found for iteration' });
            return;
          }
          
          // Get all iterations for the PI (needed for spanning)
          db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [pi.id], async (err, allIters) => {
            if (err) {
              res.status(500).json({ error: err.message });
              return;
            }
            
            // Try to assign to preferred iteration first, then other iterations in the PI
            const sortedIterations = [iter, ...(allIters || []).filter(i => i.id !== iter.id)];
            await tryAssignStory(story, employees, sortedIterations, allIters || [], pi, res, db);
          });
        });
      });
    } else {
      // Find which PI this story belongs to (if any)
      let piId = null;
      if (story.iterationId) {
        db.get("SELECT piId FROM iterations WHERE id = ?", [story.iterationId], async (err, iter) => {
          if (iter && iter.piId) {
            piId = iter.piId;
          }
          await findPIAndAssign(story, employees, piId, res, db);
        });
      } else {
        await findPIAndAssign(story, employees, null, res, db);
      }
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

async function findPIAndAssign(story, employees, piId, res, db) {
  // If no PI specified, get the first active PI
  if (!piId) {
    db.get("SELECT * FROM pis WHERE status != 'completed' ORDER BY startDate DESC LIMIT 1", async (err, pi) => {
      if (err || !pi) {
        res.status(404).json({ error: 'No active PI found. Please specify an iteration or create a PI.' });
        return;
      }
      piId = pi.id;
      db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId], async (err, iterations) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        await tryAssignStory(story, employees, iterations, iterations, pi, res, db);
      });
    });
  } else {
    db.get("SELECT * FROM pis WHERE id = ?", [piId], async (err, pi) => {
      if (err || !pi) {
        res.status(404).json({ error: 'PI not found' });
        return;
      }
      db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId], async (err, iterations) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        await tryAssignStory(story, employees, iterations, iterations, pi, res, db);
      });
    });
  }
}

async function tryAssignStory(story, employees, iterations, allIterations, pi, res, db) {
  const storyHours = story.estimatedHours || (story.storyPoints ? story.storyPoints * 8 : 0);
  const plannedStartDate = story.plannedStartDate || story.epicStartDate || null;

  // Get existing schedules for all employees
  const employeeSchedules = new Map();
  const employeeTotalAllocated = new Map();
  
  for (const employee of employees) {
    const schedule = await getEmployeeStorySchedule(employee.id, pi.id);
    employeeSchedules.set(employee.id, schedule);
    
    let totalHours = 0;
    for (const [dateStr, dayInfo] of schedule.entries()) {
      totalHours += dayInfo.hours || 0;
    }
    employeeTotalAllocated.set(employee.id, totalHours);
  }

  // Try each iteration in order
  for (const iteration of iterations) {
    let bestAssignment = null;
    let bestScore = -Infinity;

    for (const employee of employees) {
      try {
        // Get capacity for this iteration
        const capacity = await getCapacityForIteration(employee.id, iteration.id);
        const availableHours = capacity.availableHours || (employee.dailyCapacity * 10);
        const allocatedHours = capacity.allocatedHours || 0;
        const remainingCapacity = availableHours - allocatedHours;

        // Get existing schedule for this employee
        const schedule = employeeSchedules.get(employee.id) || new Map();

        // Find available days
        const availableDays = await findAvailableDays(
          employee.id,
          iteration.id,
          storyHours,
          employee.dailyCapacity,
          schedule,
          allIterations,
          employee.startDate,
          employee.endDate,
          plannedStartDate
        );

        if (!availableDays) {
          continue;
        }

        // Calculate score (similar to bulk assignment)
        const utilization = availableHours > 0 ? (allocatedHours / availableHours) * 100 : 100;
        const priorityBoost = story.priority ? (100 - story.priority * 10) : 0;
        const epicPriorityBoost = story.epicPriority ? (100 - story.epicPriority * 10) : 0;
        
        let underutilizationBoost = 0;
        if (utilization < 70) {
          underutilizationBoost = (70 - utilization) * 6 * 2;
        }
        
        let overutilizationPenalty = 0;
        if (utilization > 80) {
          overutilizationPenalty = (utilization - 80) * 20;
        }
        
        const capacityComponent = utilization < 70 ? 0 : (remainingCapacity / 100);
        const totalAllocated = employeeTotalAllocated.get(employee.id) || 0;
        const tieBreaker = -totalAllocated / 100;
        const earlyIterationBonus = 200 / iteration.iterationNumber;
        
        const score = 
          underutilizationBoost +
          priorityBoost +
          epicPriorityBoost +
          earlyIterationBonus +
          capacityComponent -
          (utilization * 5) -
          overutilizationPenalty +
          tieBreaker;

        if (score > bestScore) {
          bestScore = score;
          bestAssignment = {
            employee,
            availableDays,
            capacity,
          };
        }
      } catch (error) {
        console.error(`Error checking employee ${employee.id}:`, error);
        continue;
      }
    }

    if (bestAssignment) {
      const { employee, availableDays } = bestAssignment;
      
      // Use the iteration ID from availableDays (may be different if task spans iterations)
      const targetIterationId = availableDays.iterationId || iteration.id;
      const targetIteration = allIterations.find(iter => iter.id === targetIterationId) || iteration;

      // Update story in database
      await new Promise((resolve, reject) => {
        db.run(
          `UPDATE stories 
           SET assigneeId = ?, iterationId = ?, startDate = ?, endDate = ?, 
               startDay = ?, endDay = ?, spansIterations = ?, endIterationNumber = ?, 
               updatedAt = CURRENT_TIMESTAMP 
           WHERE id = ?`,
          [
            employee.id,
            targetIterationId,
            availableDays.startDate,
            availableDays.endDate,
            availableDays.startDay,
            availableDays.endDay,
            availableDays.spansIterations ? 1 : 0,
            availableDays.endIterationNumber || null,
            story.id
          ],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });

      // Format response
      let dayInfo = `ITR${availableDays.iterationNumber}-D${availableDays.startDay}`;
      if (availableDays.spansIterations && availableDays.endIterationNumber) {
        dayInfo += ` to ITR${availableDays.endIterationNumber}-D${availableDays.endDay}`;
      } else {
        dayInfo += `-D${availableDays.endDay}`;
      }

      res.json({
        message: 'Story assigned successfully',
        assigned: true,
        assignment: {
          storyId: story.id,
          storyName: story.name,
          employeeId: employee.id,
          employeeName: employee.name,
          iterationId: targetIterationId,
          iterationNumber: availableDays.iterationNumber,
          hours: storyHours,
          startDay: availableDays.startDay,
          endDay: availableDays.endDay,
          startDate: availableDays.startDate,
          endDate: availableDays.endDate,
          dayInfo: dayInfo,
          spansIterations: availableDays.spansIterations || false,
        }
      });
      return;
    }
  }

  // Could not assign
  const daysNeeded = Math.ceil(storyHours / 8);
  res.status(400).json({
    error: `Could not assign story "${story.name}" (${storyHours}h, ~${daysNeeded} days)`,
    message: 'No available capacity or days found. Consider adjusting constraints or splitting the story.',
    assigned: false
  });
}

router.post('/clear-assignments', async (req, res) => {
  try {
    const db = getDb();
    const { piId } = req.body;
    
    let query = `UPDATE stories 
                 SET assigneeId = NULL, 
                     iterationId = NULL, 
                     startDay = NULL, 
                     endDay = NULL, 
                     startDate = NULL, 
                     endDate = NULL,
                     spansIterations = 0,
                     endIterationNumber = NULL
                 WHERE status != 'completed'`;
    const params = [];
    
    // If piId is provided, only clear assignments for that PI's stories
    if (piId) {
      query += ` AND (iterationId IS NULL OR EXISTS (
        SELECT 1 FROM iterations i WHERE i.id = iterationId AND i.piId = ?
      ))`;
      params.push(piId);
    }
    
    db.run(query, params, function(err) {
      if (err) {
        console.error('Error clearing assignments:', err);
        res.status(500).json({ error: err.message });
        return;
      }
      
      console.log(`Cleared assignments for ${this.changes} stories`);
      res.json({ 
        message: `Successfully cleared assignments for ${this.changes} stories`,
        cleared: this.changes 
      });
    });
  } catch (error) {
    console.error('Error in clear-assignments:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
