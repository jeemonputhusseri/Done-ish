const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { parseISO, format, eachDayOfInterval } = require('date-fns');
const { getDb } = require('../database/init');
const { findAvailableDays, getEmployeeStorySchedule } = require('../utils/dayScheduler');
const logger = require('../utils/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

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
  const { epicId, name, description, storyPoints, priority, status, assigneeId, iterationId, taskType, estimatedHours, assigneeLocked, iterationLocked, plannedStartDate, figmaReady, groomingComplete, solutioningComplete, needsTranslation, translationRequestDate, translationExpectedDate, translationReceivedDate, keywords } = req.body;
  
  if (!name) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  // Validate estimatedHours if provided
  if (estimatedHours !== undefined && estimatedHours !== null) {
    const hours = parseFloat(estimatedHours);
    if (isNaN(hours) || hours <= 0) {
      res.status(400).json({ error: 'Estimated hours must be a positive number' });
      return;
    }
  }
  
  // Validate foreign keys exist if provided (validate all in parallel)
  const validations = [];
  
  if (epicId) {
    validations.push(new Promise((resolve, reject) => {
      db.get("SELECT id FROM epics WHERE id = ?", [epicId], (err, epic) => {
        if (err) reject(err);
        else if (!epic) reject(new Error('Epic not found'));
        else resolve();
      });
    }));
  }
  
  if (assigneeId) {
    validations.push(new Promise((resolve, reject) => {
      db.get("SELECT id FROM employees WHERE id = ?", [assigneeId], (err, employee) => {
        if (err) reject(err);
        else if (!employee) reject(new Error('Employee not found'));
        else resolve();
      });
    }));
  }
  
  if (iterationId) {
    validations.push(new Promise((resolve, reject) => {
      db.get("SELECT id FROM iterations WHERE id = ?", [iterationId], (err, iteration) => {
        if (err) reject(err);
        else if (!iteration) reject(new Error('Iteration not found'));
        else resolve();
      });
    }));
  }
  
  // Wait for all validations, then create
  Promise.all(validations)
    .then(() => {
      const id = uuidv4();
      
      db.run(
        `INSERT INTO stories (id, epicId, name, description, storyPoints, priority, status, assigneeId, iterationId, taskType, estimatedHours, assigneeLocked, iterationLocked, plannedStartDate, figmaReady, groomingComplete, solutioningComplete, needsTranslation, translationRequestDate, translationExpectedDate, translationReceivedDate, keywords) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, epicId || null, name, description || null, storyPoints || null, priority || 3, status || 'backlog', 
         assigneeId || null, iterationId || null, taskType || 'development', estimatedHours || null, assigneeLocked ? 1 : 0, iterationLocked ? 1 : 0, plannedStartDate || null,
         figmaReady ? 1 : 0, groomingComplete ? 1 : 0, solutioningComplete ? 1 : 0, needsTranslation ? 1 : 0,
         translationRequestDate || null, translationExpectedDate || null, translationReceivedDate || null, keywords || null],
        function(err) {
          if (err) {
            res.status(500).json({ error: err.message });
            return;
          }
          db.get("SELECT * FROM stories WHERE id = ?", [id], (err, row) => {
            if (err) {
              res.status(500).json({ error: err.message });
              return;
            }
            res.status(201).json(row);
          });
        }
      );
    })
    .catch((error) => {
      res.status(400).json({ error: error.message });
    });
});

// Update story
router.put('/:id', async (req, res) => {
  const db = getDb();
  const { epicId, name, description, storyPoints, priority, status, assigneeId, iterationId, taskType, estimatedHours, assigneeLocked, iterationLocked, startDate, endDate, startDay, endDay, spansIterations, endIterationNumber, plannedStartDate, figmaReady, groomingComplete, solutioningComplete, needsTranslation, translationRequestDate, translationExpectedDate, translationReceivedDate, keywords, userId } = req.body;
  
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

    // If status is changing to backlog, clear all assignment fields
    // IMPORTANT: However, if the story is locked, preserve its assignments
    // For completed stories, keep iterationId and assigneeId for tracking progress
    // Preserve existing date values if not provided in the update (undefined means don't change)
    let finalAssigneeId = assigneeId !== undefined ? assigneeId : oldStory.assigneeId;
    let finalIterationId = iterationId !== undefined ? iterationId : oldStory.iterationId;
    let finalStartDate = startDate !== undefined ? startDate : oldStory.startDate;
    let finalEndDate = endDate !== undefined ? endDate : oldStory.endDate;
    // If startDate/endDate are being updated, clear day-based fields
    let finalStartDay = (startDate !== undefined || endDate !== undefined) ? null : (startDay !== undefined ? startDay : oldStory.startDay);
    let finalEndDay = (startDate !== undefined || endDate !== undefined) ? null : (endDay !== undefined ? endDay : oldStory.endDay);
    let finalSpansIterations = spansIterations !== undefined ? (spansIterations ? 1 : 0) : null;
    let finalEndIterationNumber = endIterationNumber !== undefined ? endIterationNumber : null;
    
    if (status === 'backlog') {
      // Backlog stories should not have assignments
      // BUT: If story is locked, preserve assignments to respect the lock
      if (!oldStory.assigneeLocked && !oldStory.iterationLocked) {
        finalAssigneeId = null;
        finalIterationId = null;
        finalStartDate = null;
        finalEndDate = null;
        finalStartDay = null;
        finalEndDay = null;
        finalSpansIterations = 0;
        finalEndIterationNumber = null;
      } else {
        // Story has locks - preserve existing assignments even when moving to backlog
        if (oldStory.assigneeLocked) {
          if (finalAssigneeId === undefined || finalAssigneeId === null) {
            finalAssigneeId = oldStory.assigneeId;
          }
          if (finalStartDate === undefined || finalStartDate === null) {
            finalStartDate = oldStory.startDate;
          }
          if (finalStartDay === undefined || finalStartDay === null) {
            finalStartDay = oldStory.startDay;
          }
        } else {
          // Assignee not locked, clear it
          finalAssigneeId = null;
          finalStartDate = null;
          finalStartDay = null;
        }
        
        if (oldStory.iterationLocked) {
          if (finalIterationId === undefined || finalIterationId === null) {
            finalIterationId = oldStory.iterationId;
          }
          if (finalEndDate === undefined || finalEndDate === null) {
            finalEndDate = oldStory.endDate;
          }
          if (finalEndDay === undefined || finalEndDay === null) {
            finalEndDay = oldStory.endDay;
          }
        } else {
          // Iteration not locked, clear it
          finalIterationId = null;
          finalEndDate = null;
          finalEndDay = null;
          finalSpansIterations = 0;
          finalEndIterationNumber = null;
        }
      }
    } else if (status === 'completed') {
      // For completed stories, keep iterationId and assigneeId for tracking
      // But clear day-level scheduling details as they're no longer needed
      // Use existing values if not explicitly provided in the update
      if (finalIterationId === undefined || finalIterationId === null) {
        finalIterationId = oldStory.iterationId; // Keep existing iteration
      }
      if (finalAssigneeId === undefined || finalAssigneeId === null) {
        finalAssigneeId = oldStory.assigneeId; // Keep existing assignee
      }
      // Clear day-level details but keep dates if they exist
      if (finalStartDate === undefined || finalStartDate === null) {
        finalStartDate = oldStory.startDate; // Keep existing start date
      }
      if (finalEndDate === undefined || finalEndDate === null) {
        finalEndDate = oldStory.endDate; // Keep existing end date
      }
      // Clear day numbers as they're scheduling details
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
        logger.error('Error auto-calculating days for story:', error);
        // Continue without auto-calculating if there's an error
      }
    }

    // Respect locked fields - don't allow changes if locked
    const finalAssigneeLocked = assigneeLocked !== undefined ? (assigneeLocked ? 1 : 0) : (oldStory.assigneeLocked || 0);
    const finalIterationLocked = iterationLocked !== undefined ? (iterationLocked ? 1 : 0) : (oldStory.iterationLocked || 0);
    
    // If assignee is locked, preserve existing assignee
    if (oldStory.assigneeLocked && finalAssigneeId !== oldStory.assigneeId) {
      finalAssigneeId = oldStory.assigneeId;
    }
    
    // If iteration is locked, preserve existing iteration
    if (oldStory.iterationLocked && finalIterationId !== oldStory.iterationId) {
      finalIterationId = oldStory.iterationId;
    }
    
    // Log activity for changed fields
    const fieldsToLog = [
      { name: 'name', old: oldStory.name, new: name },
      { name: 'description', old: oldStory.description, new: description },
      { name: 'storyPoints', old: oldStory.storyPoints, new: storyPoints },
      { name: 'priority', old: oldStory.priority, new: priority },
      { name: 'status', old: oldStory.status, new: status },
      { name: 'assigneeId', old: oldStory.assigneeId, new: finalAssigneeId },
      { name: 'iterationId', old: oldStory.iterationId, new: finalIterationId },
      { name: 'taskType', old: oldStory.taskType, new: taskType },
      { name: 'estimatedHours', old: oldStory.estimatedHours, new: estimatedHours },
      { name: 'startDate', old: oldStory.startDate, new: finalStartDate },
      { name: 'endDate', old: oldStory.endDate, new: finalEndDate },
      { name: 'figmaReady', old: oldStory.figmaReady, new: figmaReady !== undefined ? (figmaReady ? 1 : 0) : oldStory.figmaReady },
      { name: 'groomingComplete', old: oldStory.groomingComplete, new: groomingComplete !== undefined ? (groomingComplete ? 1 : 0) : oldStory.groomingComplete },
      { name: 'solutioningComplete', old: oldStory.solutioningComplete, new: solutioningComplete !== undefined ? (solutioningComplete ? 1 : 0) : oldStory.solutioningComplete },
      { name: 'needsTranslation', old: oldStory.needsTranslation, new: needsTranslation !== undefined ? (needsTranslation ? 1 : 0) : oldStory.needsTranslation },
    ];
    
    fieldsToLog.forEach(field => {
      if (field.new !== undefined && String(field.old) !== String(field.new)) {
        logStoryActivity(db, req.params.id, 'UPDATE', field.name, field.old, field.new, userId);
      }
    });
    
    db.run(
      `UPDATE stories 
       SET epicId = ?, name = ?, description = ?, storyPoints = ?, priority = ?, status = ?, 
           assigneeId = ?, iterationId = ?, taskType = ?, estimatedHours = ?, assigneeLocked = ?, iterationLocked = ?, 
           startDate = ?, endDate = ?, startDay = ?, endDay = ?, 
           spansIterations = ?, endIterationNumber = ?, plannedStartDate = ?, 
           figmaReady = ?, groomingComplete = ?, solutioningComplete = ?, needsTranslation = ?,
           translationRequestDate = ?, translationExpectedDate = ?, translationReceivedDate = ?,
           keywords = ?, updatedAt = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        epicId, name, description, storyPoints, priority, status, finalAssigneeId, finalIterationId, 
        taskType, estimatedHours, finalAssigneeLocked, finalIterationLocked, 
        finalStartDate, 
        finalEndDate, 
        finalStartDay, 
        finalEndDay, 
        finalSpansIterations !== null ? finalSpansIterations : (oldStory.spansIterations || 0),
        finalEndIterationNumber !== null ? finalEndIterationNumber : (oldStory.endIterationNumber || null),
        plannedStartDate !== undefined ? plannedStartDate : oldStory.plannedStartDate,
        figmaReady !== undefined ? (figmaReady ? 1 : 0) : (oldStory.figmaReady || 0),
        groomingComplete !== undefined ? (groomingComplete ? 1 : 0) : (oldStory.groomingComplete || 0),
        solutioningComplete !== undefined ? (solutioningComplete ? 1 : 0) : (oldStory.solutioningComplete || 0),
        needsTranslation !== undefined ? (needsTranslation ? 1 : 0) : (oldStory.needsTranslation || 0),
        translationRequestDate !== undefined ? translationRequestDate : (oldStory.translationRequestDate || null),
        translationExpectedDate !== undefined ? translationExpectedDate : (oldStory.translationExpectedDate || null),
        translationReceivedDate !== undefined ? translationReceivedDate : (oldStory.translationReceivedDate || null),
        keywords !== undefined ? keywords : (oldStory.keywords || null),
        req.params.id
      ],
      async function(err) {
        if (err) {
          logger.error('Database update error:', err);
          res.status(500).json({ error: err.message });
          return;
        }
        if (this.changes === 0) {
          logger.warn('No rows updated for story:', req.params.id);
          res.status(404).json({ error: 'Story not found or no changes made' });
          return;
        }
        
        logger.info(`Story ${req.params.id} updated successfully. Changes: ${this.changes}`);
        
        // Trigger replanning if priority changed
        if (priorityChanged && employeeId && piId) {
          try {
            // Use setTimeout to avoid blocking the response
            setTimeout(async () => {
              try {
                const axios = require('axios');
                await axios.post(`http://localhost:5000/api/auto-assign/replan/${employeeId}`, { piId });
                logger.info(`Replanned assignments for employee ${employeeId}`);
              } catch (err) {
                logger.error('Replan failed:', err);
              }
            }, 100);
          } catch (error) {
            logger.error('Error triggering replan:', error);
          }
        }

        // Return updated story
        db.get("SELECT * FROM stories WHERE id = ?", [req.params.id], (err, row) => {
          if (err) {
            logger.error('Error fetching updated story:', err);
            res.status(500).json({ error: 'Failed to fetch updated story' });
            return;
          }
          if (!row) {
            logger.error('Updated story not found:', req.params.id);
            res.status(404).json({ error: 'Updated story not found' });
            return;
          }
          logger.info('Returning updated story:', row.id, 'startDate:', row.startDate, 'endDate:', row.endDate);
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

// Add dependency (story depends on another story)
router.post('/:id/dependencies', (req, res) => {
  const db = getDb();
  const { dependsOnStoryId } = req.body;
  
  if (!dependsOnStoryId) {
    res.status(400).json({ error: 'Missing dependsOnStoryId' });
    return;
  }
  
  // Prevent circular dependencies
  if (req.params.id === dependsOnStoryId) {
    res.status(400).json({ error: 'Cannot depend on itself' });
    return;
  }
  
  // Check for circular dependency chain
  db.all(
    `WITH RECURSIVE dep_chain AS (
      SELECT dependsOnStoryId FROM storyDependencies WHERE storyId = ?
      UNION ALL
      SELECT sd.dependsOnStoryId FROM storyDependencies sd
      INNER JOIN dep_chain dc ON sd.storyId = dc.dependsOnStoryId
    )
    SELECT 1 FROM dep_chain WHERE dependsOnStoryId = ?`,
    [dependsOnStoryId, req.params.id],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      if (rows && rows.length > 0) {
        res.status(400).json({ error: 'Circular dependency detected' });
        return;
      }
      
      const id = uuidv4();
      
      db.run(
        "INSERT INTO storyDependencies (id, storyId, dependsOnStoryId) VALUES (?, ?, ?)",
        [id, req.params.id, dependsOnStoryId],
        function(err2) {
          if (err2) {
            if (err2.message.includes('UNIQUE')) {
              res.status(400).json({ error: 'Dependency already exists' });
            } else {
              res.status(500).json({ error: err2.message });
            }
            return;
          }
          res.status(201).json({ message: 'Dependency added' });
        }
      );
    }
  );
});

// Get dependencies (stories this story depends on)
router.get('/:id/dependencies', (req, res) => {
  const db = getDb();
  
  // Get story dependencies
  db.all(
    `SELECT s.*, 'story' as dependencyType FROM stories s 
     INNER JOIN storyDependencies sd ON s.id = sd.dependsOnStoryId 
     WHERE sd.storyId = ?`,
    [req.params.id],
    async (err, storyDeps) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      // Get epic dependencies
      db.all(
        `SELECT e.*, 'epic' as dependencyType FROM epics e 
         INNER JOIN storyEpicDependencies sed ON e.id = sed.dependsOnEpicId 
         WHERE sed.storyId = ?`,
        [req.params.id],
        (err2, epicDeps) => {
          if (err2) {
            res.status(500).json({ error: err2.message });
            return;
          }
          
          res.json({
            stories: storyDeps || [],
            epics: epicDeps || [],
          });
        }
      );
    }
  );
});

// Remove dependency
router.delete('/:id/dependencies/:dependencyId', (req, res) => {
  const db = getDb();
  const { dependencyId } = req.params;
  const { type } = req.query; // 'story' or 'epic'
  
  if (type === 'epic') {
    db.run(
      "DELETE FROM storyEpicDependencies WHERE storyId = ? AND dependsOnEpicId = ?",
      [req.params.id, dependencyId],
      function(err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.json({ message: 'Dependency removed' });
      }
    );
  } else {
    db.run(
      "DELETE FROM storyDependencies WHERE storyId = ? AND dependsOnStoryId = ?",
      [req.params.id, dependencyId],
      function(err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.json({ message: 'Dependency removed' });
      }
    );
  }
});

// Add epic dependency to story
router.post('/:id/epic-dependencies', (req, res) => {
  const db = getDb();
  const { dependsOnEpicId } = req.body;
  
  if (!dependsOnEpicId) {
    res.status(400).json({ error: 'Missing dependsOnEpicId' });
    return;
  }
  
  // Prevent circular dependencies
  if (req.params.id === dependsOnEpicId) {
    res.status(400).json({ error: 'Cannot depend on itself' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO storyEpicDependencies (id, storyId, dependsOnEpicId) VALUES (?, ?, ?)",
    [id, req.params.id, dependsOnEpicId],
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          res.status(400).json({ error: 'Dependency already exists' });
        } else {
          res.status(500).json({ error: err.message });
        }
        return;
      }
      res.status(201).json({ message: 'Epic dependency added' });
    }
  );
});

// Get overlap detection for stories
router.get('/overlaps/detect', (req, res) => {
  const db = getDb();
  const { piId, iterationId } = req.query;
  
  let query = `
    SELECT s.*, 
           e.name as assigneeName,
           i.iterationNumber,
           i.piId
    FROM stories s
    LEFT JOIN employees e ON s.assigneeId = e.id
    LEFT JOIN iterations i ON s.iterationId = i.id
    WHERE s.status != 'backlog' AND s.status != 'completed'
      AND s.assigneeId IS NOT NULL 
      AND s.startDate IS NOT NULL 
      AND s.endDate IS NOT NULL
  `;
  
  const params = [];
  if (piId) {
    query += ' AND i.piId = ?';
    params.push(piId);
  }
  if (iterationId) {
    query += ' AND s.iterationId = ?';
    params.push(iterationId);
  }
  
  query += ' ORDER BY s.assigneeId, s.startDate';
  
  db.all(query, params, (err, stories) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    
    // Detect overlaps
    const overlaps = [];
    const storyMap = new Map();
    
    // Group stories by assignee
    stories.forEach(story => {
      if (!storyMap.has(story.assigneeId)) {
        storyMap.set(story.assigneeId, []);
      }
      storyMap.get(story.assigneeId).push(story);
    });
    
    // Check for overlaps within each assignee's stories
    storyMap.forEach((assigneeStories, assigneeId) => {
      for (let i = 0; i < assigneeStories.length; i++) {
        for (let j = i + 1; j < assigneeStories.length; j++) {
          const story1 = assigneeStories[i];
          const story2 = assigneeStories[j];
          
          const start1 = parseISO(story1.startDate);
          const end1 = parseISO(story1.endDate);
          const start2 = parseISO(story2.startDate);
          const end2 = parseISO(story2.endDate);
          
          // Check if date ranges overlap
          if ((start1 <= end2 && start2 <= end1)) {
            overlaps.push({
              type: 'assignee',
              assigneeId: assigneeId,
              assigneeName: story1.assigneeName,
              stories: [
                { id: story1.id, name: story1.name, startDate: story1.startDate, endDate: story1.endDate, iterationNumber: story1.iterationNumber },
                { id: story2.id, name: story2.name, startDate: story2.startDate, endDate: story2.endDate, iterationNumber: story2.iterationNumber }
              ],
              overlapStart: format(start1 > start2 ? start1 : start2, 'yyyy-MM-dd'),
              overlapEnd: format(end1 < end2 ? end1 : end2, 'yyyy-MM-dd')
            });
          }
        }
      }
    });
    
    res.json({ overlaps, totalStories: stories.length });
  });
});

// Story Notes/Comments endpoints
// Get all notes for a story
router.get('/:id/notes', (req, res) => {
  const db = getDb();
  db.all(
    `SELECT sn.*, e.name as authorName 
     FROM storyNotes sn 
     LEFT JOIN employees e ON sn.authorId = e.id 
     WHERE sn.storyId = ? 
     ORDER BY sn.createdAt DESC`,
    [req.params.id],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows || []);
    }
  );
});

// Add note to story
router.post('/:id/notes', (req, res) => {
  const db = getDb();
  const { note, authorId } = req.body;
  
  if (!note || !note.trim()) {
    res.status(400).json({ error: 'Note is required' });
    return;
  }
  
  const id = uuidv4();
  db.run(
    "INSERT INTO storyNotes (id, storyId, note, authorId) VALUES (?, ?, ?, ?)",
    [id, req.params.id, note.trim(), authorId || null],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      // Get the created note with author info
      db.get(
        `SELECT sn.*, e.name as authorName 
         FROM storyNotes sn 
         LEFT JOIN employees e ON sn.authorId = e.id 
         WHERE sn.id = ?`,
        [id],
        (err2, row) => {
          if (err2) {
            res.status(500).json({ error: err2.message });
            return;
          }
          res.status(201).json(row);
        }
      );
    }
  );
});

// Delete note
router.delete('/:id/notes/:noteId', (req, res) => {
  const db = getDb();
  db.run(
    "DELETE FROM storyNotes WHERE id = ? AND storyId = ?",
    [req.params.noteId, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Note not found' });
        return;
      }
      res.json({ message: 'Note deleted successfully' });
    }
  );
});

// Get activity history for a story
router.get('/:id/activity', (req, res) => {
  const db = getDb();
  db.all(
    `SELECT sah.*, e.name as userName 
     FROM storyActivityHistory sah 
     LEFT JOIN employees e ON sah.userId = e.id 
     WHERE sah.storyId = ? 
     ORDER BY sah.createdAt DESC 
     LIMIT 100`,
    [req.params.id],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows || []);
    }
  );
});

// Helper function to log activity
function logStoryActivity(db, storyId, action, fieldName, oldValue, newValue, userId) {
  const id = uuidv4();
  db.run(
    "INSERT INTO storyActivityHistory (id, storyId, action, fieldName, oldValue, newValue, userId) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, storyId, action, fieldName, oldValue ? String(oldValue) : null, newValue ? String(newValue) : null, userId || null],
    (err) => {
      if (err) {
          logger.error('Error logging activity:', err);
      }
    }
  );
}

// Bulk update stories
router.post('/bulk-update', async (req, res) => {
  const db = getDb();
  const { storyIds, updates, userId } = req.body;
  
  if (!storyIds || !Array.isArray(storyIds) || storyIds.length === 0) {
    res.status(400).json({ error: 'storyIds array is required' });
    return;
  }
  
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'updates object is required' });
    return;
  }
  
  const updateFields = [];
  const updateValues = [];
  
  // Build dynamic update query
  const allowedFields = [
    'status', 'priority', 'assigneeId', 'iterationId', 'taskType', 'estimatedHours',
    'figmaReady', 'groomingComplete', 'solutioningComplete', 'needsTranslation',
    'translationRequestDate', 'translationExpectedDate', 'translationReceivedDate'
  ];
  
  allowedFields.forEach(field => {
    if (updates[field] !== undefined) {
      if (field === 'figmaReady' || field === 'groomingComplete' || field === 'solutioningComplete' || field === 'needsTranslation') {
        updateFields.push(`${field} = ?`);
        updateValues.push(updates[field] ? 1 : 0);
      } else {
        updateFields.push(`${field} = ?`);
        updateValues.push(updates[field]);
      }
    }
  });
  
  if (updateFields.length === 0) {
    res.status(400).json({ error: 'No valid fields to update' });
    return;
  }
  
  updateFields.push('updatedAt = CURRENT_TIMESTAMP');
  
  const placeholders = storyIds.map(() => '?').join(',');
  updateValues.push(...storyIds);
  
  // Get old stories for activity logging
  db.all(
    `SELECT * FROM stories WHERE id IN (${placeholders})`,
    storyIds,
    (err, oldStories) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      // Log activity for each story
      oldStories.forEach(oldStory => {
        allowedFields.forEach(field => {
          if (updates[field] !== undefined) {
            const oldValue = oldStory[field];
            let newValue = updates[field];
            if (field === 'figmaReady' || field === 'groomingComplete' || field === 'solutioningComplete' || field === 'needsTranslation') {
              newValue = newValue ? 1 : 0;
            }
            if (String(oldValue) !== String(newValue)) {
              logStoryActivity(db, oldStory.id, 'BULK_UPDATE', field, oldValue, newValue, userId);
            }
          }
        });
      });
      
      // Perform bulk update
      db.run(
        `UPDATE stories SET ${updateFields.join(', ')} WHERE id IN (${placeholders})`,
        updateValues,
        function(updateErr) {
          if (updateErr) {
            res.status(500).json({ error: updateErr.message });
            return;
          }
          
          res.json({ 
            message: `Successfully updated ${this.changes} story/stories`,
            updatedCount: this.changes 
          });
        }
      );
    }
  );
});

module.exports = router;

