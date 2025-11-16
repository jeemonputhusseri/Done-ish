const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { parseISO, format, eachDayOfInterval, addDays, startOfDay, isAfter, isBefore } = require('date-fns');
const { getWeekendDays, getHolidays, getEmployeeLeaves } = require('../utils/capacityCalculator');
const logger = require('../utils/logger');

// Helper function to check if a date is a working day
async function isWorkingDay(date, employeeId, holidays, leaves, employeeStartDate, employeeEndDate) {
  const weekendDays = await getWeekendDays();
  const dayOfWeek = date.getDay();
  
  // Check weekend
  if (weekendDays.includes(dayOfWeek)) {
    return false;
  }
  
  // Check employee date constraints
  if (employeeStartDate) {
    const empStart = parseISO(employeeStartDate);
    if (isBefore(date, startOfDay(empStart))) {
      return false;
    }
  }
  
  if (employeeEndDate) {
    const empEnd = parseISO(employeeEndDate);
    if (isAfter(date, startOfDay(empEnd))) {
      return false;
    }
  }
  
  // Check holidays
  const dateStr = format(date, 'yyyy-MM-dd');
  const isHoliday = holidays.some(h => {
    const hDate = format(parseISO(h.date), 'yyyy-MM-dd');
    if (h.recurring) {
      return format(parseISO(h.date), 'MM-dd') === format(date, 'MM-dd');
    }
    return hDate === dateStr;
  });
  if (isHoliday) {
    return false;
  }
  
  // Check leaves
  const isOnLeave = leaves.some(leave => {
    const leaveStart = parseISO(leave.startDate);
    const leaveEnd = parseISO(leave.endDate);
    return date >= startOfDay(leaveStart) && date <= startOfDay(leaveEnd);
  });
  if (isOnLeave) {
    return false;
  }
  
  return true;
}

// Helper function to find next working day
async function findNextWorkingDay(date, employeeId, holidays, leaves, employeeStartDate, employeeEndDate, maxDays = 365) {
  let currentDate = startOfDay(date);
  let daysChecked = 0;
  
  while (daysChecked < maxDays) {
    currentDate = addDays(currentDate, 1);
    daysChecked++;
    
    if (await isWorkingDay(currentDate, employeeId, holidays, leaves, employeeStartDate, employeeEndDate)) {
      return currentDate;
    }
  }
  
  return null;
}

// Helper function to calculate end date from hours
async function calculateEndDateFromHours(startDate, estimatedHours, employeeDailyCapacity, employeeId, employeeStartDate, employeeEndDate) {
  const start = parseISO(startDate);
  const holidays = await getHolidays(format(start, 'yyyy-MM-dd'), format(addDays(start, 365), 'yyyy-MM-dd'));
  const leaves = await getEmployeeLeaves(employeeId, format(start, 'yyyy-MM-dd'), format(addDays(start, 365), 'yyyy-MM-dd'));
  
  const workingDaysNeeded = Math.ceil(estimatedHours / employeeDailyCapacity);
  let currentDate = startOfDay(start);
  let workingDaysCounted = 0;
  let daysChecked = 0;
  const maxDays = 365; // Safety limit
  
  // Start from the start date (inclusive)
  while (workingDaysCounted < workingDaysNeeded && daysChecked < maxDays) {
    if (await isWorkingDay(currentDate, employeeId, holidays, leaves, employeeStartDate, employeeEndDate)) {
      workingDaysCounted++;
      if (workingDaysCounted >= workingDaysNeeded) {
        break;
      }
    }
    currentDate = addDays(currentDate, 1);
    daysChecked++;
  }
  
  if (workingDaysCounted < workingDaysNeeded) {
    return null; // Could not find enough working days
  }
  
  return format(currentDate, 'yyyy-MM-dd');
}

// Helper function to recalculate story dates for an employee
async function recalculateEmployeeStoryDates(employeeId) {
  const db = getDb();
  
  return new Promise((resolve, reject) => {
    // Get employee details
    db.get("SELECT * FROM employees WHERE id = ?", [employeeId], async (err, employee) => {
      if (err) {
        logger.error(`Error fetching employee ${employeeId} for story recalculation:`, err);
        reject(err);
        return;
      }
      
      if (!employee) {
        logger.info(`Employee ${employeeId} not found, skipping story recalculation`);
        resolve(); // Employee not found, nothing to do
        return;
      }
      
      // Get all stories for this employee that have dates and estimated hours
      db.all(
        `SELECT * FROM stories 
         WHERE assigneeId = ? 
         AND startDate IS NOT NULL 
         AND endDate IS NOT NULL 
         AND estimatedHours IS NOT NULL 
         AND estimatedHours > 0
         AND status != 'backlog'`,
        [employeeId],
        async (err, stories) => {
          if (err) {
            logger.error(`Error fetching stories for employee ${employeeId}:`, err);
            reject(err);
            return;
          }
          
          if (!stories || stories.length === 0) {
            logger.info(`No stories found for employee ${employeeId} to recalculate`);
            resolve(); // No stories to update
            return;
          }
          
          logger.info(`Recalculating ${stories.length} stories for employee ${employeeId} after leave change`);
          
          try {
            let updatedCount = 0;
            
            // Recalculate each story's dates
            for (const story of stories) {
              try {
                const startDateObj = parseISO(story.startDate);
                const holidays = await getHolidays(format(startDateObj, 'yyyy-MM-dd'), format(addDays(startDateObj, 365), 'yyyy-MM-dd'));
                const leaves = await getEmployeeLeaves(employeeId, format(startDateObj, 'yyyy-MM-dd'), format(addDays(startDateObj, 365), 'yyyy-MM-dd'));
                
                // Check if start date is a working day, if not, adjust it
                let adjustedStartDate = story.startDate;
                if (!(await isWorkingDay(startDateObj, employeeId, holidays, leaves, employee.startDate, employee.endDate))) {
                  const nextWorkingDay = await findNextWorkingDay(startDateObj, employeeId, holidays, leaves, employee.startDate, employee.endDate);
                  if (nextWorkingDay) {
                    adjustedStartDate = format(nextWorkingDay, 'yyyy-MM-dd');
                    logger.info(`Story ${story.id}: Adjusting start date from ${story.startDate} to ${adjustedStartDate}`);
                  }
                }
                
                // Recalculate end date from the (possibly adjusted) start date
                const newEndDate = await calculateEndDateFromHours(
                  adjustedStartDate,
                  story.estimatedHours,
                  employee.dailyCapacity || 8,
                  employeeId,
                  employee.startDate,
                  employee.endDate
                );
                
                if (!newEndDate) {
                  logger.warn(`Story ${story.id}: Could not calculate new end date`);
                  continue;
                }
                
                // Update if either start or end date changed
                if (adjustedStartDate !== story.startDate || newEndDate !== story.endDate) {
                  // Update the story's dates
                  await new Promise((res, rej) => {
                    db.run(
                      `UPDATE stories 
                       SET startDate = ?, endDate = ?, startDay = NULL, endDay = NULL, updatedAt = CURRENT_TIMESTAMP
                       WHERE id = ?`,
                      [adjustedStartDate, newEndDate, story.id],
                      (err) => {
                        if (err) {
                          logger.error(`Error updating story ${story.id}:`, err);
                          rej(err);
                        } else {
                          logger.info(`Story ${story.id}: Updated start date from ${story.startDate} to ${adjustedStartDate}, end date from ${story.endDate} to ${newEndDate}`);
                          res();
                        }
                      }
                    );
                  });
                  
                  updatedCount++;
                }
              } catch (storyError) {
                logger.error(`Error recalculating story ${story.id}:`, storyError);
                // Continue with other stories even if one fails
              }
            }
            
            logger.info(`Completed recalculation for employee ${employeeId}: ${updatedCount} stories updated`);
            resolve();
          } catch (error) {
            logger.error(`Error in story recalculation loop for employee ${employeeId}:`, error);
            reject(error);
          }
        }
      );
    });
  });
}

// Get all leaves
router.get('/', (req, res) => {
  const db = getDb();
  const { employeeId, startDate, endDate } = req.query;
  
  let query = "SELECT * FROM leaves WHERE 1=1";
  const params = [];
  
  if (employeeId) {
    query += " AND employeeId = ?";
    params.push(employeeId);
  }
  if (startDate) {
    query += " AND startDate <= ?";
    params.push(endDate || startDate);
  }
  if (endDate) {
    query += " AND endDate >= ?";
    params.push(startDate || endDate);
  }
  
  query += " ORDER BY startDate";
  
  db.all(query, params, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get leave by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM leaves WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Leave not found' });
      return;
    }
    res.json(row);
  });
});

// Create leave
router.post('/', async (req, res) => {
  const db = getDb();
  const { employeeId, startDate, endDate, type } = req.body;
  
  if (!employeeId || !startDate || !endDate || !type) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO leaves (id, employeeId, startDate, endDate, type) VALUES (?, ?, ?, ?, ?)",
    [id, employeeId, startDate, endDate, type],
    async function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      // Recalculate story dates for this employee
      try {
        logger.info(`Leave created: Recalculating story dates for employee ${employeeId}`);
        await recalculateEmployeeStoryDates(employeeId);
        logger.info(`Story date recalculation completed for leave creation`);
      } catch (error) {
        logger.error('Error recalculating story dates after leave creation:', error);
        logger.error('Error stack:', error.stack);
        // Don't fail the request if recalculation fails, but log it
      }
      
      db.get("SELECT * FROM leaves WHERE id = ?", [id], (err, row) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.status(201).json(row);
      });
    }
  );
});

// Update leave
router.put('/:id', async (req, res) => {
  const db = getDb();
  const { employeeId, startDate, endDate, type } = req.body;
  
  // Get old leave to check if employee changed
  db.get("SELECT * FROM leaves WHERE id = ?", [req.params.id], async (err, oldLeave) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    
    if (!oldLeave) {
      res.status(404).json({ error: 'Leave not found' });
      return;
    }
    
    const oldEmployeeId = oldLeave.employeeId;
    const newEmployeeId = employeeId;
    
    db.run(
      `UPDATE leaves 
       SET employeeId = ?, startDate = ?, endDate = ?, type = ?
       WHERE id = ?`,
      [employeeId, startDate, endDate, type, req.params.id],
      async function(err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        if (this.changes === 0) {
          res.status(404).json({ error: 'Leave not found' });
          return;
        }
        
        // Recalculate story dates for affected employees
        try {
          logger.info(`Leave updated: Recalculating story dates for affected employees`);
          // If employee changed, recalculate for both old and new employee
          if (oldEmployeeId !== newEmployeeId) {
            logger.info(`Employee changed from ${oldEmployeeId} to ${newEmployeeId}, recalculating for both`);
            await Promise.all([
              recalculateEmployeeStoryDates(oldEmployeeId),
              recalculateEmployeeStoryDates(newEmployeeId)
            ]);
          } else {
            // Same employee, just recalculate for that employee
            logger.info(`Recalculating stories for employee ${newEmployeeId}`);
            await recalculateEmployeeStoryDates(newEmployeeId);
          }
          logger.info(`Story date recalculation completed for leave update`);
        } catch (error) {
          logger.error('Error recalculating story dates after leave update:', error);
          logger.error('Error stack:', error.stack);
          // Don't fail the request if recalculation fails, but log it
        }
        
        db.get("SELECT * FROM leaves WHERE id = ?", [req.params.id], (err, row) => {
          if (err) {
            res.status(500).json({ error: err.message });
            return;
          }
          res.json(row);
        });
      }
    );
  });
});

// Delete leave
router.delete('/:id', async (req, res) => {
  const db = getDb();
  
  // Get leave before deleting to know which employee to recalculate
  db.get("SELECT * FROM leaves WHERE id = ?", [req.params.id], async (err, leave) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    
    if (!leave) {
      res.status(404).json({ error: 'Leave not found' });
      return;
    }
    
    const employeeId = leave.employeeId;
    
    db.run("DELETE FROM leaves WHERE id = ?", [req.params.id], async function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Leave not found' });
        return;
      }
      
      // Recalculate story dates for this employee
      try {
        logger.info(`Leave deleted: Recalculating story dates for employee ${employeeId}`);
        await recalculateEmployeeStoryDates(employeeId);
        logger.info(`Story date recalculation completed for leave deletion`);
      } catch (error) {
        logger.error('Error recalculating story dates after leave deletion:', error);
        logger.error('Error stack:', error.stack);
        // Don't fail the request if recalculation fails, but log it
      }
      
      res.json({ message: 'Leave deleted successfully' });
    });
  });
});

module.exports = router;

