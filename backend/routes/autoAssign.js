const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const { parseISO, format, eachDayOfInterval, isAfter, addDays } = require('date-fns');
const { getCapacityForIteration } = require('../utils/capacityCalculator');
const { getEmployeeStorySchedule, findAvailableDays, isWorkingDay } = require('../utils/dayScheduler');
const logger = require('../utils/logger');

// Auto-assign stories to developers across PI iterations with day-level scheduling
router.post('/stories', async (req, res) => {
  try {
    const db = getDb();
    const { piId, iterationId, ignoreLocked = true, replanAll = false } = req.body;

    if (!piId && !iterationId) {
      res.status(400).json({ error: 'Either piId or iterationId is required' });
      return;
    }

    // If replanAll is true, clear assignments first (respecting locks)
    if (replanAll) {
      logger.info('Replan All requested - clearing assignments first (respecting locks)...');
      
      try {
        let clearQuery = `UPDATE stories 
                         SET assigneeId = CASE 
                             WHEN (assigneeLocked = 1) THEN assigneeId 
                             ELSE NULL 
                           END,
                           iterationId = CASE 
                             WHEN (iterationLocked = 1) THEN iterationId 
                             ELSE NULL 
                           END,
                           startDay = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN startDay 
                             ELSE NULL 
                           END,
                           endDay = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN endDay 
                             ELSE NULL 
                           END,
                           startDate = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN startDate 
                             ELSE NULL 
                           END,
                           endDate = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN endDate 
                             ELSE NULL 
                           END,
                           spansIterations = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN spansIterations 
                             ELSE 0 
                           END,
                           endIterationNumber = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN endIterationNumber 
                             ELSE NULL 
                           END,
                           translationExpectedDate = CASE 
                             WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN translationExpectedDate 
                             ELSE NULL 
                           END,
                           updatedAt = CURRENT_TIMESTAMP
                         WHERE status != 'completed'`;
        const clearParams = [];
        
        if (piId) {
          clearQuery += ` AND (iterationId IS NULL OR EXISTS (
            SELECT 1 FROM iterations i WHERE i.id = iterationId AND i.piId = ?
          ))`;
          clearParams.push(piId);
        } else if (iterationId) {
          clearQuery += ` AND (iterationId IS NULL OR iterationId = ?)`;
          clearParams.push(iterationId);
        }
        
        await new Promise((resolve, reject) => {
          db.run(clearQuery, clearParams, function(err) {
            if (err) {
              logger.error('Error clearing assignments for replan:', err);
              reject(err);
            } else {
              logger.info(`Cleared assignments for ${this.changes} stories (locked fields were preserved)`);
              resolve();
            }
          });
        });
      } catch (clearError) {
        logger.error('Error during clear operation:', clearError);
        res.status(500).json({ error: `Failed to clear assignments: ${clearError.message}` });
        return;
      }
    }

    // Get stories for planning - EXCLUDE completed AND backlog
    // Include stories that are:
    // 1. Not completed (status != 'completed')
    // 2. Not in backlog (status != 'backlog') - backlog stories are not ready for planning
    // 3. Not already fully planned (if they have assignee, iteration, and day info, skip them) - UNLESS replanAll is true
    // 4. For PI-level: unassigned OR in this PI's iterations
    // 5. For iteration-level: unassigned OR in this iteration
    let query = `SELECT s.*, e.priority as epicPriority, e.startDate as epicStartDate, s.plannedStartDate
                 FROM stories s 
                 LEFT JOIN epics e ON s.epicId = e.id 
                 WHERE s.status != 'completed' 
                 AND s.status != 'backlog'`;
    const params = [];
    
    if (ignoreLocked) {
      // Only exclude stories where BOTH assignee AND iteration are locked
      // If only assignee is locked, we can still assign iteration
      // If only iteration is locked, we can still assign assignee
      query += " AND NOT (s.assigneeLocked = 1 AND s.iterationLocked = 1)";
    }
    
    // Exclude already fully planned stories (have assignee, iterationId, startDay, endDay)
    // UNLESS replanAll is true - in that case, include them for replanning
    if (!replanAll) {
      query += " AND NOT (s.assigneeId IS NOT NULL AND s.assigneeId != '' AND s.iterationId IS NOT NULL AND s.startDay IS NOT NULL AND s.endDay IS NOT NULL)";
    }
    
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
    logger.info('Auto-assign query:', query);
    logger.info('Query params:', params);
    
    db.all(query, params, async (err, stories) => {
      if (err) {
        logger.error('Query error:', err);
        res.status(500).json({ error: err.message });
        return;
      }
      
      logger.info(`Found ${stories.length} stories for planning`);
      
      // Log all story names for debugging
      if (stories.length > 0) {
        logger.info('Stories found:', stories.map(s => s.name).join(', '));
        logger.info('Sample story:', {
          id: stories[0].id,
          name: stories[0].name,
          status: stories[0].status,
          priority: stories[0].priority,
          epicPriority: stories[0].epicPriority,
          estimatedHours: stories[0].estimatedHours,
          storyPoints: stories[0].storyPoints,
        });
        
        // Check if "fasdfas" is in the list
        const fasdfasStory = stories.find(s => s.name && s.name.toLowerCase().includes('fasdfas'));
        if (fasdfasStory) {
          logger.info('✓ Found "fasdfas" in stories list:', {
            id: fasdfasStory.id,
            name: fasdfasStory.name,
            status: fasdfasStory.status,
            estimatedHours: fasdfasStory.estimatedHours,
            storyPoints: fasdfasStory.storyPoints,
            assigneeId: fasdfasStory.assigneeId,
            iterationId: fasdfasStory.iterationId,
            startDay: fasdfasStory.startDay,
            endDay: fasdfasStory.endDay,
          });
        } else {
          logger.info('✗ "fasdfas" NOT found in stories list - may be filtered out by query');
        }
      }

      // Get all employees
      db.all("SELECT * FROM employees", async (err, employees) => {
        if (err) {
          logger.error('Employee query error:', err);
          res.status(500).json({ error: err.message });
          return;
        }
        
        logger.info(`Found ${employees.length} employees`);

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
              logger.info(`Found ${iterations.length} iterations for PI`);
              if (iterations.length > 0) {
                logger.info('First iteration:', {
                  id: iterations[0].id,
                  iterationNumber: iterations[0].iterationNumber,
                  startDate: iterations[0].startDate,
                  endDate: iterations[0].endDate,
                });
              }
              await performAssignment(stories, employees, pi, iterations, res, db, false, ignoreLocked, replanAll);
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
              await performAssignment(stories, employees, pi, iterations, res, db, false, ignoreLocked, replanAll);
            });
          });
        }
      });
    });
  } catch (error) {
    logger.error('Auto-assign endpoint error:', error);
    logger.error('Error stack:', error.stack);
    res.status(500).json({ error: error.message || 'Internal server error during auto-assignment' });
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

async function performAssignment(stories, employees, pi, iterations, res, db, isReplan = false, ignoreLocked = true, replanAll = false) {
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

  // IMPORTANT: Sort stories to ensure dependencies are assigned BEFORE dependent stories
  // This ensures that when we check for dependencies, they already have endDate set
  // First, build a dependency graph to understand the order
  const dependencyMap = new Map(); // storyId -> [dependsOnStoryId, ...]
  const dependentMap = new Map(); // dependsOnStoryId -> [storyId, ...]
  
  // Build dependency maps
  for (const story of stories) {
    const deps = await new Promise((resolve, reject) => {
      db.all(
        `SELECT dependsOnStoryId FROM storyDependencies WHERE storyId = ?`,
        [story.id],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    const depIds = deps.map(d => d.dependsOnStoryId);
    dependencyMap.set(story.id, depIds);
    
    for (const depId of depIds) {
      if (!dependentMap.has(depId)) {
        dependentMap.set(depId, []);
      }
      dependentMap.get(depId).push(story.id);
    }
  }
  
  // Topological sort: stories without dependencies first, then their dependents
  const sortedStories = [];
  const processed = new Set();
  const inProgress = new Set();
  
  function processStory(story) {
    if (processed.has(story.id)) return;
    if (inProgress.has(story.id)) return; // Circular dependency protection
    
    inProgress.add(story.id);
    
    // Process dependencies first
    const deps = dependencyMap.get(story.id) || [];
    for (const depId of deps) {
      const depStory = stories.find(s => s.id === depId);
      if (depStory && !processed.has(depId)) {
        processStory(depStory);
      }
    }
    
    inProgress.delete(story.id);
    processed.add(story.id);
    sortedStories.push(story);
  }
  
  // Process all stories
  for (const story of stories) {
    processStory(story);
  }
  
  // For stories that couldn't be sorted (circular dependencies or missing dependencies),
  // fall back to priority-based sorting
  const remainingStories = stories.filter(s => !processed.has(s.id));
  if (remainingStories.length > 0) {
    logger.info(`  ⚠️ ${remainingStories.length} stories couldn't be dependency-sorted, using priority sort`);
    remainingStories.sort((a, b) => {
      const epicPriorityA = a.epicPriority ?? 999;
      const epicPriorityB = b.epicPriority ?? 999;
      if (epicPriorityA !== epicPriorityB) {
        return epicPriorityA - epicPriorityB;
      }
      const storyPriorityA = a.priority ?? 999;
      const storyPriorityB = b.priority ?? 999;
      if (storyPriorityA !== storyPriorityB) {
        return storyPriorityA - storyPriorityB;
      }
      return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    });
    sortedStories.push(...remainingStories);
  }
  
  logger.info(`  📋 Sorted ${sortedStories.length} stories (dependencies first, then dependents)`);

  // Helper function to get the latest dependency end date
  // Returns the date after which the story can start (one day after the latest dependency ends)
  // Also checks assignments array for dependencies assigned in this run
  async function getDependencyStartDate(storyId, db, assignmentsArray = []) {
    let latestEndDate = null;
    
    // Check story dependencies (only those with endDate - planned dependencies)
    const storyDeps = await new Promise((resolve, reject) => {
      db.all(
        `SELECT sd.dependsOnStoryId, s.endDate, s.name
         FROM storyDependencies sd 
         JOIN stories s ON sd.dependsOnStoryId = s.id 
         WHERE sd.storyId = ? AND s.endDate IS NOT NULL`,
        [storyId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    logger.info(`    [getDependencyStartDate] Found ${storyDeps.length} planned story dependencies for story ${storyId}`);
    
    // Find the latest end date from story dependencies
    for (const dep of storyDeps) {
      if (dep.endDate) {
        const depEndDate = parseISO(dep.endDate);
        logger.info(`    [getDependencyStartDate] Story dependency "${dep.name}" ends on ${dep.endDate}`);
        if (!latestEndDate || isAfter(depEndDate, latestEndDate)) {
          latestEndDate = depEndDate;
          logger.info(`    [getDependencyStartDate] Latest end date updated to ${dep.endDate}`);
        }
      }
    }
    
    // IMPORTANT: Also check assignments array for dependencies assigned in this run
    // This handles the case where both stories are being assigned in the same run
    const storyDepsInRun = await new Promise((resolve, reject) => {
      db.all(
        `SELECT sd.dependsOnStoryId, s.name
         FROM storyDependencies sd 
         JOIN stories s ON sd.dependsOnStoryId = s.id 
         WHERE sd.storyId = ?`,
        [storyId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    for (const dep of storyDepsInRun) {
      // Check if this dependency was assigned in this run
      const depAssignment = assignmentsArray.find(a => a.storyId === dep.dependsOnStoryId);
      if (depAssignment && depAssignment.endDate) {
        const depEndDate = parseISO(depAssignment.endDate);
        logger.info(`    [getDependencyStartDate] Story dependency "${dep.name}" was assigned in this run, ends on ${depAssignment.endDate}`);
        if (!latestEndDate || isAfter(depEndDate, latestEndDate)) {
          latestEndDate = depEndDate;
          logger.info(`    [getDependencyStartDate] Latest end date updated to ${depAssignment.endDate} (from current run)`);
        }
      }
    }
    
    // Check epic dependencies
    const epicDeps = await new Promise((resolve, reject) => {
      db.all(
        `SELECT sed.dependsOnEpicId, e.name
         FROM storyEpicDependencies sed 
         JOIN epics e ON sed.dependsOnEpicId = e.id
         WHERE sed.storyId = ?`,
        [storyId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    logger.info(`    [getDependencyStartDate] Found ${epicDeps.length} epic dependencies for story ${storyId}`);
    
    // For epic dependencies, find the latest end date of all stories in the epic
    for (const epicDep of epicDeps) {
      logger.info(`    [getDependencyStartDate] Checking epic dependency "${epicDep.name}" (ID: ${epicDep.dependsOnEpicId})`);
      
      // First, get all stories in the epic from database
      const epicStories = await new Promise((resolve, reject) => {
        db.all(
          "SELECT id, endDate FROM stories WHERE epicId = ? AND endDate IS NOT NULL",
          [epicDep.dependsOnEpicId],
          (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
          }
        );
      });
      
      logger.info(`    [getDependencyStartDate] Epic "${epicDep.name}" has ${epicStories.length} planned stories in database`);
      
      // Check end dates from database
      for (const epicStory of epicStories) {
        if (epicStory.endDate) {
          const epicStoryEndDate = parseISO(epicStory.endDate);
          logger.info(`    [getDependencyStartDate] Epic story ${epicStory.id} ends on ${epicStory.endDate}`);
          if (!latestEndDate || isAfter(epicStoryEndDate, latestEndDate)) {
            latestEndDate = epicStoryEndDate;
            logger.info(`    [getDependencyStartDate] Latest end date updated to ${epicStory.endDate}`);
          }
        }
      }
      
      // IMPORTANT: Also check assignments array for epic stories assigned in this run
      // Get all stories in the epic (even if not planned yet)
      const allEpicStories = await new Promise((resolve, reject) => {
        db.all(
          "SELECT id FROM stories WHERE epicId = ?",
          [epicDep.dependsOnEpicId],
          (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
          }
        );
      });
      
      for (const epicStory of allEpicStories) {
        // Check if this epic story was assigned in this run
        const epicStoryAssignment = assignmentsArray.find(a => a.storyId === epicStory.id);
        if (epicStoryAssignment && epicStoryAssignment.endDate) {
          const epicStoryEndDate = parseISO(epicStoryAssignment.endDate);
          logger.info(`    [getDependencyStartDate] Epic story ${epicStory.id} was assigned in this run, ends on ${epicStoryAssignment.endDate}`);
          if (!latestEndDate || isAfter(epicStoryEndDate, latestEndDate)) {
            latestEndDate = epicStoryEndDate;
            logger.info(`    [getDependencyStartDate] Latest end date updated to ${epicStoryAssignment.endDate} (from current run)`);
          }
        }
      }
    }
    
    // If we have a dependency end date, return the next working day (after dependency completes)
    if (latestEndDate) {
      // Add one day to get the start date for the dependent story
      // Use date-fns addDays to handle edge cases (month/year boundaries)
      const nextDay = addDays(latestEndDate, 1);
      const startDate = format(nextDay, 'yyyy-MM-dd');
      logger.info(`    [getDependencyStartDate] Calculated dependency start date: ${startDate} (one day after ${format(latestEndDate, 'yyyy-MM-dd')})`);
      return startDate;
    }
    
    logger.info(`    [getDependencyStartDate] No dependency start date found (no planned dependencies)`);
    return null; // No dependencies or dependencies don't have end dates yet
  }

  // Assign stories in priority order, always trying the earliest iteration first
  // This ensures ITR1 fills up before moving to ITR2
  logger.info(`\n=== Processing ${sortedStories.length} stories for assignment ===`);
  
  // Check if "fasdfas" is in the sorted stories
  const fasdfasStory = sortedStories.find(s => s.name && s.name.toLowerCase().includes('fasdfas'));
  if (fasdfasStory) {
    logger.info(`\n🔍 "fasdfas" found in sorted stories at position ${sortedStories.indexOf(fasdfasStory) + 1}`);
  }
  
  for (const story of sortedStories) {
    // Skip if story was already assigned in this run
    const alreadyAssigned = assignments.find(a => a.storyId === story.id);
    if (alreadyAssigned) {
      logger.info(`  ⏭ Skipping "${story.name}" - already assigned in this run`);
      continue;
    }
    
    // IMPORTANT: Skip if both are locked - Fully locked stories should NEVER be reassigned
    if (story.assigneeLocked && story.iterationLocked) {
      logger.info(`  🔒 Skipping "${story.name}" - both assignee and iteration are locked (preserving assignment)`);
      continue;
    }
    
    // Skip if already fully planned (has assignee, iteration, and day info)
    // UNLESS replanAll is true - in that case, we want to replan them
    if (!replanAll && story.assigneeId && story.assigneeId !== '' && 
        story.iterationId && story.startDay != null && story.endDay != null) {
      logger.info(`  ✓ Skipping "${story.name}" - already fully planned`);
      continue;
    }
    
    // Determine preselected assignee and iteration
    // If locked, must use the locked value; if not locked but has value, prefer it
    const preselectedAssigneeId = story.assigneeLocked ? story.assigneeId : (story.assigneeId || null);
    const preselectedIterationId = story.iterationLocked ? story.iterationId : (story.iterationId || null);
    
    if (preselectedAssigneeId) {
      logger.info(`  👤 "${story.name}" has preselected assignee: ${preselectedAssigneeId}${story.assigneeLocked ? ' (LOCKED)' : ''}`);
    }
    if (preselectedIterationId) {
      logger.info(`  📅 "${story.name}" has preselected iteration: ${preselectedIterationId}${story.iterationLocked ? ' (LOCKED)' : ''}`);
    }
    
    // Skip if backlog or completed
    if (story.status === 'backlog' || story.status === 'completed') {
      logger.info(`  ⏭ Skipping "${story.name}" - status is ${story.status}`);
      continue;
    }

    // Get dependency start date (when dependencies finish, this story can start)
    // Pass assignments array to check for dependencies assigned in this run
    logger.info(`\n  🔍 Checking dependencies for "${story.name}" (ID: ${story.id})...`);
    logger.info(`  🔍 Current assignments count: ${assignments.length}`);
    if (assignments.length > 0) {
      logger.info(`  🔍 Recent assignments:`, assignments.slice(-3).map(a => `${a.storyName} (${a.storyId}) ends ${a.endDate || 'N/A'}`).join(', '));
    }
    
    // First, verify the dependency relationship exists in the database
    const dependencyCheck = await new Promise((resolve, reject) => {
      db.all(
        `SELECT sd.dependsOnStoryId, s.name as depName, s.endDate as depEndDate
         FROM storyDependencies sd 
         JOIN stories s ON sd.dependsOnStoryId = s.id 
         WHERE sd.storyId = ?`,
        [story.id],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    if (dependencyCheck.length > 0) {
      logger.info(`  🔍 Found ${dependencyCheck.length} dependency relationship(s) in database:`);
      dependencyCheck.forEach(dep => {
        logger.info(`    - Depends on "${dep.depName}" (ID: ${dep.dependsOnStoryId}), endDate: ${dep.depEndDate || 'NOT PLANNED'}`);
      });
    } else {
      logger.info(`  ⚠️ No dependency relationships found in database for "${story.name}" (ID: ${story.id})`);
    }
    
    const dependencyStartDate = await getDependencyStartDate(story.id, db, assignments);
    logger.info(`  🔍 Dependency start date for "${story.name}": ${dependencyStartDate || 'NONE'}`);
    
    // Get all dependencies for logging
    const allStoryDeps = await new Promise((resolve, reject) => {
      db.all(
        `SELECT sd.dependsOnStoryId, s.endDate, s.name, s.status
         FROM storyDependencies sd 
         JOIN stories s ON sd.dependsOnStoryId = s.id 
         WHERE sd.storyId = ?`,
        [story.id],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    const allEpicDeps = await new Promise((resolve, reject) => {
      db.all(
        `SELECT sed.dependsOnEpicId, e.name 
         FROM storyEpicDependencies sed 
         JOIN epics e ON sed.dependsOnEpicId = e.id 
         WHERE sed.storyId = ?`,
        [story.id],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        }
      );
    });
    
    const totalDependencies = allStoryDeps.length + allEpicDeps.length;
    logger.info(`  🔍 Found ${totalDependencies} dependencies for "${story.name}" (${allStoryDeps.length} story, ${allEpicDeps.length} epic)`);
    
    // Log dependency information for debugging
    if (totalDependencies > 0) {
      logger.info(`  🔗 "${story.name}" has ${totalDependencies} dependencies:`);
      allStoryDeps.forEach(dep => {
        logger.info(`    - Story: "${dep.name}" (ID: ${dep.dependsOnStoryId}, endDate: ${dep.endDate || 'NOT PLANNED'}, status: ${dep.status})`);
      });
      allEpicDeps.forEach(dep => {
        logger.info(`    - Epic: "${dep.name}" (ID: ${dep.dependsOnEpicId})`);
      });
    } else {
      logger.info(`  ℹ️ "${story.name}" has no dependencies`);
    }
    
    // IMPORTANT: Dependencies are scheduling constraints, NOT blockers
    // - If dependency is planned (has endDate), schedule this story AFTER it completes
    // - If dependency is NOT planned yet, still allow this story to be planned (without dependency constraint)
    //   When the dependency gets planned later, we can update this story's schedule
    
    // Use dependency start date if available, otherwise use existing plannedStartDate or epic start date
    const finalPlannedStartDate = dependencyStartDate || story.plannedStartDate || story.epicStartDate || null;
    logger.info(`  📅 Final planned start date for "${story.name}": ${finalPlannedStartDate || 'NONE (no constraint)'}`);
    
    if (dependencyStartDate) {
      logger.info(`  📅 "${story.name}" will start after dependencies complete (${dependencyStartDate})`);
    } else if (totalDependencies > 0) {
      // Story has dependencies but they're not planned yet - still allow planning
      const unplannedStoryDeps = allStoryDeps.filter(d => !d.endDate);
      const unplannedEpicDeps = [];
      
      for (const epicDep of allEpicDeps) {
        const epicStories = await new Promise((resolve, reject) => {
          db.all(
            "SELECT endDate FROM stories WHERE epicId = ?",
            [epicDep.dependsOnEpicId],
            (err, rows) => {
              if (err) reject(err);
              else resolve(rows || []);
            }
          );
        });
        
        if (epicStories.length === 0 || epicStories.some(s => !s.endDate)) {
          unplannedEpicDeps.push(epicDep.name);
        }
      }
      
      if (unplannedStoryDeps.length > 0 || unplannedEpicDeps.length > 0) {
        const unplannedNames = [
          ...unplannedStoryDeps.map(d => d.name),
          ...unplannedEpicDeps
        ].join(', ');
        logger.info(`  ⚠️ "${story.name}" has unplanned dependencies (${unplannedNames}) - will be scheduled normally (can be updated when dependencies are planned)`);
      }
    }

    // Skip if story doesn't have estimated hours or story points
    const storyHours = story.estimatedHours || (story.storyPoints ? story.storyPoints * 8 : 0);
    if (!storyHours || storyHours <= 0) {
      logger.info(`  ⏭ Skipping "${story.name}" - no estimated hours or story points`);
      continue; // Skip stories without time estimates
    }
    
    logger.info(`\n📋 Assigning story: "${story.name}" (P${story.priority || 'X'}, Epic P${story.epicPriority || 'X'}, ${storyHours}h)`);
    
    // Track if story was assigned
    let storyAssigned = false;
    
    // Filter iterations based on preselected iteration
    let iterationsToTry = iterations;
    if (preselectedIterationId) {
      iterationsToTry = iterations.filter(iter => iter.id === preselectedIterationId);
      if (iterationsToTry.length === 0) {
        logger.info(`  ⚠️ Preselected iteration ${preselectedIterationId} not found in available iterations`);
        continue; // Skip this story if preselected iteration is not available
      }
      logger.info(`  📅 Using preselected iteration: ITR${iterationsToTry[0].iterationNumber}${story.iterationLocked ? ' (LOCKED)' : ''}`);
    }
    
    // Filter employees based on preselected assignee
    let employeesToTry = employees;
    if (preselectedAssigneeId) {
      employeesToTry = employees.filter(emp => emp.id === preselectedAssigneeId);
      if (employeesToTry.length === 0) {
        logger.info(`  ⚠️ Preselected assignee ${preselectedAssigneeId} not found in available employees`);
        continue; // Skip this story if preselected assignee is not available
      }
      logger.info(`  👤 Using preselected assignee: ${employeesToTry[0].name}${story.assigneeLocked ? ' (LOCKED)' : ''}`);
    }
    
    // Try to assign to iterations in order (ITR1, ITR2, ITR3, etc.)
    // This ensures earlier iterations are filled first
    for (const iteration of iterationsToTry) {
      logger.info(`  Trying ITR${iteration.iterationNumber}...`);
      
      // Find best employee and available days
      // P1 stories get priority - they can overlap iterations
      let bestAssignment = null;
      let bestScore = -Infinity;

      for (const employee of employeesToTry) {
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

          // Use the final planned start date (includes dependency constraints)
          const plannedStartDate = finalPlannedStartDate;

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
            logger.info(`    ✗ ${employee.name}: No available days in ITR${iteration.iterationNumber}`);
            continue; // No available days in this iteration
          }

          logger.info(`    ✓ ${employee.name}: Found days in ITR${iteration.iterationNumber}, spans=${availableDays.spansIterations}, endIter=${availableDays.endIterationNumber || 'N/A'}`);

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
            logger.info(`  Employee: ${employee.name}, ITR${iteration.iterationNumber}, Util: ${utilization.toFixed(1)}%, ` +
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
          logger.error(`Error checking employee ${employee.id}:`, error);
          continue;
        }
      }

      if (bestAssignment) {
        const { employee, availableDays } = bestAssignment;
        
        logger.info(`  ✓ Assigned to: ${employee.name} (Score: ${bestScore.toFixed(1)})`);
        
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
          logger.error(`    ✗ Invalid date range for story assignment: startDate=${availableDays.startDate}, endDate=${availableDays.endDate}`);
          continue; // Skip this assignment
        }
        
        const start = parseISO(availableDays.startDate);
        const end = parseISO(availableDays.endDate);
        
        // Validate that end date is after start date
        if (isAfter(start, end)) {
          logger.error(`    ✗ Invalid date range: start date ${availableDays.startDate} is after end date ${availableDays.endDate}`);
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
        logger.info(`  ✗ Could not assign in ITR${iteration.iterationNumber} - trying next iteration...`);
      }
      // If we've tried all iterations and none worked, story remains unassigned
    }
    
    // Log if story couldn't be assigned after trying all iterations
    if (!storyAssigned) {
      const daysNeeded = Math.ceil(storyHours / 8); // Approximate days needed
      let reason = 'No available capacity across all iterations';
      
      // Check if dependency start date constraint might be causing issues
      if (finalPlannedStartDate) {
        const depStartDate = parseISO(finalPlannedStartDate);
        const piStartDate = pi ? parseISO(pi.startDate) : null;
        const piEndDate = pi ? parseISO(pi.endDate) : null;
        
        if (piStartDate && piEndDate && isAfter(depStartDate, piEndDate)) {
          reason = `Dependency start date (${finalPlannedStartDate}) is after PI end date`;
        } else if (piStartDate && isAfter(depStartDate, piStartDate)) {
          // Check if dependency start date is in a later iteration
          const depIteration = iterations.find(iter => {
            const iterStart = parseISO(iter.startDate);
            const iterEnd = parseISO(iter.endDate);
            return depStartDate >= iterStart && depStartDate <= iterEnd;
          });
          
          if (depIteration) {
            reason = `Dependency start date (${finalPlannedStartDate}) requires starting in ITR${depIteration.iterationNumber}, but no capacity available`;
          } else {
            reason = `Dependency start date (${finalPlannedStartDate}) constraint - no capacity available after this date`;
          }
        }
      }
      
      logger.info(`  ✗✗ Could not assign "${story.name}" (${storyHours}h, ~${daysNeeded} days) after trying all ${iterations.length} iterations`);
      logger.info(`     Reason: ${reason}`);
      if (finalPlannedStartDate) {
        logger.info(`     Dependency start date: ${finalPlannedStartDate}`);
      }
      unassignedStories.push({
        storyId: story.id,
        storyName: story.name,
        reason: reason,
      });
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
  logger.info('\n=== Assignment Summary ===');
  logger.info(`Assigned: ${assignments.length} stories`);
  logger.info(`Unassigned: ${unassignedStories.length} stories`);
  
  // Calculate and display final utilization for each employee
  logger.info('\nEmployee Utilization After Assignment:');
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
    logger.info(`  ${employee.name}: ${utilization.toFixed(1)}% [${utilizationBar}] ${totalAllocated}h / ${totalAvailable}h`);
  }
  logger.info('========================\n');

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

        // IMPORTANT: Skip if both are locked - Fully locked stories should NEVER be reassigned
        if (story.assigneeLocked && story.iterationLocked) {
          res.status(400).json({ error: 'Story assignee and iteration are locked and cannot be reassigned' });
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

        // Get dependency start date (when dependencies finish, this story can start)
        const getDependencyStartDate = async (storyId, db) => {
          let latestEndDate = null;
          
          // Check story dependencies
          const storyDeps = await new Promise((resolve, reject) => {
            db.all(
              `SELECT sd.dependsOnStoryId, s.endDate 
               FROM storyDependencies sd 
               JOIN stories s ON sd.dependsOnStoryId = s.id 
               WHERE sd.storyId = ? AND s.endDate IS NOT NULL`,
              [storyId],
              (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
              }
            );
          });
          
          // Find the latest end date from story dependencies
          for (const dep of storyDeps) {
            if (dep.endDate) {
              const depEndDate = parseISO(dep.endDate);
              if (!latestEndDate || isAfter(depEndDate, latestEndDate)) {
                latestEndDate = depEndDate;
              }
            }
          }
          
          // Check epic dependencies
          const epicDeps = await new Promise((resolve, reject) => {
            db.all(
              `SELECT sed.dependsOnEpicId 
               FROM storyEpicDependencies sed 
               WHERE sed.storyId = ?`,
              [storyId],
              (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
              }
            );
          });
          
          // For epic dependencies, find the latest end date of all stories in the epic
          for (const epicDep of epicDeps) {
            const epicStories = await new Promise((resolve, reject) => {
              db.all(
                "SELECT endDate FROM stories WHERE epicId = ? AND endDate IS NOT NULL",
                [epicDep.dependsOnEpicId],
                (err, rows) => {
                  if (err) reject(err);
                  else resolve(rows || []);
                }
              );
            });
            
            for (const epicStory of epicStories) {
              if (epicStory.endDate) {
                const epicStoryEndDate = parseISO(epicStory.endDate);
                if (!latestEndDate || isAfter(epicStoryEndDate, latestEndDate)) {
                  latestEndDate = epicStoryEndDate;
                }
              }
            }
          }
          
          // If we have a dependency end date, return the next day (after dependency completes)
          if (latestEndDate) {
            const nextDay = new Date(latestEndDate);
            nextDay.setDate(nextDay.getDate() + 1);
            return format(nextDay, 'yyyy-MM-dd');
          }
          
          return null;
        };

        const dependencyStartDate = await getDependencyStartDate(story.id, db);
        
        // If story has dependencies but they're not planned yet, we can't schedule this story
        if (!dependencyStartDate) {
          // Check if dependencies exist but don't have end dates
          const storyDeps = await new Promise((resolve, reject) => {
            db.all(
              `SELECT sd.dependsOnStoryId, s.endDate 
               FROM storyDependencies sd 
               JOIN stories s ON sd.dependsOnStoryId = s.id 
               WHERE sd.storyId = ?`,
              [story.id],
              (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
              }
            );
          });
          
          const epicDeps = await new Promise((resolve, reject) => {
            db.all(
              `SELECT sed.dependsOnEpicId 
               FROM storyEpicDependencies sed 
               WHERE sed.storyId = ?`,
              [story.id],
              (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
              }
            );
          });
          
          const hasDependencies = storyDeps.length > 0 || epicDeps.length > 0;
          const hasUnplannedDeps = storyDeps.some(d => !d.endDate) || 
            (await Promise.all(epicDeps.map(async (epicDep) => {
              const epicStories = await new Promise((resolve, reject) => {
                db.all(
                  "SELECT endDate FROM stories WHERE epicId = ?",
                  [epicDep.dependsOnEpicId],
                  (err, rows) => {
                    if (err) reject(err);
                    else resolve(rows || []);
                  }
                );
              });
              return epicStories.length === 0 || epicStories.some(s => !s.endDate);
            }))).some(result => result);
          
          if (hasDependencies && hasUnplannedDeps) {
            res.status(400).json({ 
              error: 'Cannot assign story: dependencies not yet planned',
              assigned: false,
              message: 'This story depends on other stories or epics that are not yet assigned. Please plan dependencies first.'
            });
            return;
          }
        }
        
        // Use dependency start date or existing plannedStartDate or epic start date
        const finalPlannedStartDate = dependencyStartDate || story.plannedStartDate || story.epicStartDate || null;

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
    // Get dependency start date (when dependencies finish, this story can start)
    const getDependencyStartDate = async (storyId, db) => {
      let latestEndDate = null;
      
      // Check story dependencies
      const storyDeps = await new Promise((resolve, reject) => {
        db.all(
          `SELECT sd.dependsOnStoryId, s.endDate 
           FROM storyDependencies sd 
           JOIN stories s ON sd.dependsOnStoryId = s.id 
           WHERE sd.storyId = ? AND s.endDate IS NOT NULL`,
          [storyId],
          (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
          }
        );
      });
      
      // Find the latest end date from story dependencies
      for (const dep of storyDeps) {
        if (dep.endDate) {
          const depEndDate = parseISO(dep.endDate);
          if (!latestEndDate || isAfter(depEndDate, latestEndDate)) {
            latestEndDate = depEndDate;
          }
        }
      }
      
      // Check epic dependencies
      const epicDeps = await new Promise((resolve, reject) => {
        db.all(
          `SELECT sed.dependsOnEpicId 
           FROM storyEpicDependencies sed 
           WHERE sed.storyId = ?`,
          [storyId],
          (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
          }
        );
      });
      
      // For epic dependencies, find the latest end date of all stories in the epic
      for (const epicDep of epicDeps) {
        const epicStories = await new Promise((resolve, reject) => {
          db.all(
            "SELECT endDate FROM stories WHERE epicId = ? AND endDate IS NOT NULL",
            [epicDep.dependsOnEpicId],
            (err, rows) => {
              if (err) reject(err);
              else resolve(rows || []);
            }
          );
        });
        
        for (const epicStory of epicStories) {
          if (epicStory.endDate) {
            const epicStoryEndDate = parseISO(epicStory.endDate);
            if (!latestEndDate || isAfter(epicStoryEndDate, latestEndDate)) {
              latestEndDate = epicStoryEndDate;
            }
          }
        }
      }
      
      // If we have a dependency end date, return the next day (after dependency completes)
      if (latestEndDate) {
        const nextDay = new Date(latestEndDate);
        nextDay.setDate(nextDay.getDate() + 1);
        return format(nextDay, 'yyyy-MM-dd');
      }
      
      return null;
    };

    const dependencyStartDate = await getDependencyStartDate(story.id, db);
    const finalPlannedStartDate = dependencyStartDate || story.plannedStartDate || story.epicStartDate || null;
    
    // Update story with the final planned start date for use in tryAssignStory
    story.plannedStartDate = finalPlannedStartDate;
    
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
        logger.error(`Error checking employee ${employee.id}:`, error);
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
    
    // IMPORTANT: Do NOT clear assignments for locked stories
    // Locked stories should maintain their assignments
    // Clear assignee only if not locked, clear iteration only if not locked
    // Date fields (startDate, endDate, startDay, endDay) depend on BOTH assignee and iteration
    // So dates should be cleared when EITHER assignee OR iteration is cleared
    // Dates should only be preserved when BOTH assignee AND iteration are locked
    let query = `UPDATE stories 
                 SET assigneeId = CASE 
                     WHEN (assigneeLocked = 1) THEN assigneeId 
                     ELSE NULL 
                   END,
                   iterationId = CASE 
                     WHEN (iterationLocked = 1) THEN iterationId 
                     ELSE NULL 
                   END,
                   startDay = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN startDay 
                     ELSE NULL 
                   END,
                   endDay = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN endDay 
                     ELSE NULL 
                   END,
                   startDate = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN startDate 
                     ELSE NULL 
                   END,
                   endDate = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN endDate 
                     ELSE NULL 
                   END,
                   spansIterations = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN spansIterations 
                     ELSE 0 
                   END,
                   endIterationNumber = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN endIterationNumber 
                     ELSE NULL 
                   END,
                   translationExpectedDate = CASE 
                     WHEN (assigneeLocked = 1 AND iterationLocked = 1) THEN translationExpectedDate 
                     ELSE NULL 
                   END,
                   updatedAt = CURRENT_TIMESTAMP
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
        logger.error('Error clearing assignments:', err);
        res.status(500).json({ error: err.message });
        return;
      }
      
      logger.info(`Cleared assignments for ${this.changes} stories (locked fields were preserved)`);
      res.json({ 
        message: `Successfully cleared assignments for ${this.changes} stories (locked fields were preserved)`,
        cleared: this.changes 
      });
    });
  } catch (error) {
    logger.error('Error in clear-assignments:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
