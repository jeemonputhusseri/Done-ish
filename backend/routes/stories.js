const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { parseISO, format, eachDayOfInterval } = require('date-fns');
const { getDb } = require('../database/init');
const { findAvailableDays, getEmployeeStorySchedule } = require('../utils/dayScheduler');

// Get all stories
router.get('/', (req, res) => {
  const db = getDb();
  const { epicId, iterationId, assigneeId, status } = req.query;
  
  let query = "SELECT * FROM stories WHERE 1=1";
  const params = [];
  
  if (epicId) {
    query += " AND epicId = ?";
    params.push(epicId);
  }
  if (iterationId) {
    query += " AND iterationId = ?";
    params.push(iterationId);
  }
  if (assigneeId) {
    query += " AND assigneeId = ?";
    params.push(assigneeId);
  }
  if (status) {
    query += " AND status = ?";
    params.push(status);
  }
  
  query += " ORDER BY priority, name";
  
  db.all(query, params, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get story by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM stories WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Story not found' });
      return;
    }
    res.json(row);
  });
});

// Create story
router.post('/', (req, res) => {
  const db = getDb();
  const { epicId, name, description, storyPoints, priority, status, assigneeId, iterationId, taskType, estimatedHours, assigneeLocked, plannedStartDate } = req.body;
  
  if (!name) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    `INSERT INTO stories (id, epicId, name, description, storyPoints, priority, status, assigneeId, iterationId, taskType, estimatedHours, assigneeLocked, plannedStartDate) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, epicId || null, name, description || null, storyPoints || null, priority || 3, status || 'backlog', 
     assigneeId || null, iterationId || null, taskType || 'development', estimatedHours || null, assigneeLocked ? 1 : 0, plannedStartDate || null],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM stories WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update story
router.put('/:id', async (req, res) => {
  const db = getDb();
  const { epicId, name, description, storyPoints, priority, status, assigneeId, iterationId, taskType, estimatedHours, assigneeLocked, startDate, endDate, startDay, endDay, spansIterations, endIterationNumber, plannedStartDate } = req.body;
  
  // Get old story to check if priority changed
  db.get("SELECT * FROM stories WHERE id = ?", [req.params.id], async (err, oldStory) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!oldStory) {
      res.status(404).json({ error: 'Story not found' });
      return;
    }

    const priorityChanged = oldStory.priority !== priority && oldStory.assigneeId && !oldStory.assigneeLocked;
    const employeeId = oldStory.assigneeId;
    let piId = null;

    // If priority changed and story is assigned, get PI for replanning
    if (priorityChanged && employeeId) {
      if (oldStory.iterationId) {
        db.get("SELECT piId FROM iterations WHERE id = ?", [oldStory.iterationId], async (err, iter) => {
          if (!err && iter) {
            piId = iter.piId;
          }
        });
      }
    }

    // If status is changing to backlog or completed, clear all assignment fields
    let finalAssigneeId = assigneeId;
    let finalIterationId = iterationId;
    let finalStartDate = startDate;
    let finalEndDate = endDate;
    let finalStartDay = startDay;
    let finalEndDay = endDay;
    let finalSpansIterations = spansIterations !== undefined ? (spansIterations ? 1 : 0) : null;
    let finalEndIterationNumber = endIterationNumber !== undefined ? endIterationNumber : null;
    
    if (status === 'backlog' || status === 'completed') {
      finalAssigneeId = null;
      finalIterationId = null;
      finalStartDate = null;
      finalEndDate = null;
      finalStartDay = null;
      finalEndDay = null;
      finalSpansIterations = 0;
      finalEndIterationNumber = null;
    }
    
    // Auto-calculate days if story is being manually assigned with assignee, iteration, and hours
    // But only if day fields are not explicitly provided in the request
    const shouldAutoCalculateDays = status !== 'backlog' && status !== 'completed' &&
      finalAssigneeId && finalIterationId && estimatedHours && 
      startDate === undefined && endDate === undefined && startDay === undefined && endDay === undefined &&
      (!oldStory.startDate || !oldStory.startDay); // Don't recalculate if days already exist unless explicitly cleared
    
    if (shouldAutoCalculateDays) {
      try {
        // Get employee and iteration details
        const employee = await new Promise((res, rej) => {
          db.get("SELECT * FROM employees WHERE id = ?", [finalAssigneeId], (err, row) => {
            if (err) rej(err);
            else res(row);
          });
        });
        
        const iteration = await new Promise((res, rej) => {
          db.get("SELECT * FROM iterations WHERE id = ?", [finalIterationId], (err, row) => {
            if (err) rej(err);
            else res(row);
          });
        });
        
        if (employee && iteration) {
          // Get all iterations for the PI (needed for spanning)
          const allIterations = await new Promise((res, rej) => {
            db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [iteration.piId], (err, rows) => {
              if (err) rej(err);
              else res(rows || []);
            });
          });
          
          // Get existing schedule for this employee (excluding current story)
          // First get the current story's schedule to exclude it
          const currentStorySchedule = await getEmployeeStorySchedule(finalAssigneeId, iteration.piId);
          const schedule = new Map();
          
          // Copy schedule but exclude hours from the current story being updated
          for (const [dateStr, dayInfo] of currentStorySchedule.entries()) {
            // We'll let findAvailableDays handle conflict checking
            // For now, just use the schedule as-is, but we need to exclude the current story
            // The easiest way is to get the schedule, then findAvailableDays will check conflicts
            schedule.set(dateStr, { hours: dayInfo.hours || 0 });
          }
          
          // Get the current story's dates to exclude its hours from the schedule
          if (oldStory.startDate && oldStory.endDate && oldStory.estimatedHours) {
            const start = parseISO(oldStory.startDate);
            const end = parseISO(oldStory.endDate);
            const allDays = eachDayOfInterval({ start, end });
            const hoursPerDay = oldStory.estimatedHours / allDays.length;
            
            for (const day of allDays) {
              const dateStr = format(day, 'yyyy-MM-dd');
              const existing = schedule.get(dateStr);
              if (existing) {
                schedule.set(dateStr, { hours: Math.max(0, existing.hours - hoursPerDay) });
              }
            }
          }
          
          // Get epic start date if story has an epic
          let epicStartDate = null;
          if (oldStory.epicId) {
            const epic = await new Promise((res, rej) => {
              db.get("SELECT startDate FROM epics WHERE id = ?", [oldStory.epicId], (err, row) => {
                if (err) rej(err);
                else res(row);
              });
            });
            if (epic && epic.startDate) {
              epicStartDate = epic.startDate;
            }
          }
          
          // Determine planned start date: story.plannedStartDate takes precedence, else epic.startDate
          const storyPlannedStartDate = plannedStartDate !== undefined ? plannedStartDate : oldStory.plannedStartDate;
          const finalPlannedStartDate = storyPlannedStartDate || epicStartDate || null;
          
          // Calculate available days
          const availableDays = await findAvailableDays(
            finalAssigneeId,
            finalIterationId,
            estimatedHours,
            employee.dailyCapacity,
            schedule,
            allIterations,
            employee.startDate,
            employee.endDate,
            finalPlannedStartDate  // Pass planned start date constraint
          );
          
          if (availableDays) {
            finalStartDate = availableDays.startDate;
            finalEndDate = availableDays.endDate;
            finalStartDay = availableDays.startDay;
            finalEndDay = availableDays.endDay;
            finalSpansIterations = availableDays.spansIterations ? 1 : 0;
            finalEndIterationNumber = availableDays.endIterationNumber || null;
          }
        }
      } catch (error) {
        console.error('Error auto-calculating days for story:', error);
        // Continue without auto-calculating if there's an error
      }
    }

    db.run(
      `UPDATE stories 
       SET epicId = ?, name = ?, description = ?, storyPoints = ?, priority = ?, status = ?, 
           assigneeId = ?, iterationId = ?, taskType = ?, estimatedHours = ?, assigneeLocked = ?, 
           startDate = ?, endDate = ?, startDay = ?, endDay = ?, 
           spansIterations = ?, endIterationNumber = ?, plannedStartDate = ?, updatedAt = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        epicId, name, description, storyPoints, priority, status, finalAssigneeId, finalIterationId, 
        taskType, estimatedHours, assigneeLocked ? 1 : 0, finalStartDate || null, finalEndDate || null, 
        finalStartDay || null, finalEndDay || null, 
        finalSpansIterations !== null ? finalSpansIterations : (oldStory.spansIterations || 0),
        finalEndIterationNumber !== null ? finalEndIterationNumber : (oldStory.endIterationNumber || null),
        plannedStartDate !== undefined ? plannedStartDate : oldStory.plannedStartDate,
        req.params.id
      ],
      async function(err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        if (this.changes === 0) {
          res.status(404).json({ error: 'Story not found' });
          return;
        }
        
        // Trigger replanning if priority changed
        if (priorityChanged && employeeId && piId) {
          try {
            // Use setTimeout to avoid blocking the response
            setTimeout(async () => {
              try {
                const axios = require('axios');
                await axios.post(`http://localhost:5000/api/auto-assign/replan/${employeeId}`, { piId });
                console.log(`Replanned assignments for employee ${employeeId}`);
              } catch (err) {
                console.error('Replan failed:', err);
              }
            }, 100);
          } catch (error) {
            console.error('Error triggering replan:', error);
          }
        }

        db.get("SELECT * FROM stories WHERE id = ?", [req.params.id], (err, row) => {
          res.json(row);
        });
      }
    );
  });
});

// Delete story
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM stories WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Story not found' });
      return;
    }
    res.json({ message: 'Story deleted successfully' });
  });
});

// Add dependency
router.post('/:id/dependencies', (req, res) => {
  const db = getDb();
  const { dependsOnStoryId } = req.body;
  
  if (!dependsOnStoryId) {
    res.status(400).json({ error: 'Missing dependsOnStoryId' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO storyDependencies (id, storyId, dependsOnStoryId) VALUES (?, ?, ?)",
    [id, req.params.id, dependsOnStoryId],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.status(201).json({ message: 'Dependency added' });
    }
  );
});

// Get dependencies
router.get('/:id/dependencies', (req, res) => {
  const db = getDb();
  db.all(
    `SELECT s.* FROM stories s 
     INNER JOIN storyDependencies sd ON s.id = sd.dependsOnStoryId 
     WHERE sd.storyId = ?`,
    [req.params.id],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    }
  );
});

module.exports = router;

