const { getDb } = require('../database/init');
const { format, parseISO, eachDayOfInterval } = require('date-fns');

async function getWeekendDays() {
  return new Promise((resolve, reject) => {
    const db = getDb();
    db.get("SELECT value FROM config WHERE key = 'weekendDays'", (err, row) => {
      if (err) {
        reject(err);
      } else {
        try {
          const weekendDays = JSON.parse(row?.value || '[0,6]'); // Default: Sunday (0) and Saturday (6)
          resolve(weekendDays);
        } catch (e) {
          resolve([0, 6]);
        }
      }
    });
  });
}

async function getHolidays(startDate, endDate) {
  return new Promise((resolve, reject) => {
    const db = getDb();
    const start = format(parseISO(startDate), 'yyyy-MM-dd');
    const end = format(parseISO(endDate), 'yyyy-MM-dd');
    
    db.all(
      `SELECT * FROM holidays 
       WHERE (date >= ? AND date <= ?) 
       OR (recurring = 1 AND strftime('%m-%d', date) >= strftime('%m-%d', ?) 
       AND strftime('%m-%d', date) <= strftime('%m-%d', ?))`,
      [start, end, start, end],
      (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}

async function getEmployeeLeaves(employeeId, startDate, endDate) {
  return new Promise((resolve, reject) => {
    const db = getDb();
    db.all(
      `SELECT * FROM leaves 
       WHERE employeeId = ? 
       AND startDate <= ? 
       AND endDate >= ?`,
      [employeeId, endDate, startDate],
      (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}

function isWeekendDay(date, weekendDays) {
  const dayOfWeek = date.getDay();
  return weekendDays.includes(dayOfWeek);
}

function isHoliday(date, holidays) {
  const dateStr = format(date, 'yyyy-MM-dd');
  const monthDay = format(date, 'MM-dd');
  
  return holidays.some(holiday => {
    if (holiday.recurring) {
      return format(parseISO(holiday.date), 'MM-dd') === monthDay;
    }
    return holiday.date === dateStr;
  });
}

function isOnLeave(date, leaves) {
  return leaves.some(leave => {
    const leaveStart = parseISO(leave.startDate);
    const leaveEnd = parseISO(leave.endDate);
    return date >= leaveStart && date <= leaveEnd;
  });
}

async function calculateEmployeeCapacity(employeeId, startDate, endDate) {
  const db = getDb();
  
  return new Promise((resolve, reject) => {
    // Get employee details
    db.get("SELECT * FROM employees WHERE id = ?", [employeeId], async (err, employee) => {
      if (err) {
        reject(err);
        return;
      }
      
      if (!employee) {
        reject(new Error('Employee not found'));
        return;
      }

      const empStartDate = parseISO(employee.startDate);
      const empEndDate = employee.endDate ? parseISO(employee.endDate) : null;
      const iterStartDate = parseISO(startDate);
      const iterEndDate = parseISO(endDate);
      
      // Adjust dates if employee started/ends during iteration
      const actualStart = empStartDate > iterStartDate ? empStartDate : iterStartDate;
      const actualEnd = empEndDate && empEndDate < iterEndDate ? empEndDate : iterEndDate;
      
      if (actualStart > actualEnd) {
        resolve({ availableHours: 0, workingDays: 0, totalDays: 0 });
        return;
      }

      try {
        const weekendDays = await getWeekendDays();
        const holidays = await getHolidays(format(actualStart, 'yyyy-MM-dd'), format(actualEnd, 'yyyy-MM-dd'));
        const leaves = await getEmployeeLeaves(employeeId, format(actualStart, 'yyyy-MM-dd'), format(actualEnd, 'yyyy-MM-dd'));
        
        const allDays = eachDayOfInterval({ start: actualStart, end: actualEnd });
        let workingDays = 0;
        
        allDays.forEach(day => {
          if (!isWeekendDay(day, weekendDays) && 
              !isHoliday(day, holidays) && 
              !isOnLeave(day, leaves)) {
            workingDays++;
          }
        });
        
        const availableHours = workingDays * employee.dailyCapacity;
        
        resolve({
          availableHours,
          workingDays,
          totalDays: allDays.length,
          dailyCapacity: employee.dailyCapacity
        });
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function calculateAllocatedHours(employeeId, iterationId) {
  return new Promise(async (resolve, reject) => {
    const db = getDb();
    
    try {
      // Get iteration details
      const iteration = await new Promise((res, rej) => {
        db.get("SELECT * FROM iterations WHERE id = ?", [iterationId], (err, row) => {
          if (err) rej(err);
          else res(row);
        });
      });
      
      if (!iteration) {
        reject(new Error('Iteration not found'));
        return;
      }
      
      // Get all stories assigned to this employee that are in this iteration or span into it
      // For ALL stories (spanned or not), we need to check if the date range overlaps with the iteration
      // Date ranges overlap if: story.startDate <= iteration.endDate AND story.endDate >= iteration.startDate
      // This prevents counting stories that have wrong iterationId but correct dates
      db.all(
        `SELECT * FROM stories 
         WHERE assigneeId = ? AND status != 'completed' 
         AND startDate IS NOT NULL 
         AND endDate IS NOT NULL
         AND startDate <= ? 
         AND endDate >= ?`,
        [
          employeeId, 
          iteration.endDate,  // story.startDate <= iteration.endDate
          iteration.startDate // story.endDate >= iteration.startDate
        ],
        async (err, stories) => {
          if (err) {
            reject(err);
            return;
          }
          
          let totalAllocated = 0;
          
          // Calculate hours for each story
          for (const story of stories) {
            const storyStart = parseISO(story.startDate);
            const storyEnd = parseISO(story.endDate);
            const iterStart = parseISO(iteration.startDate);
            const iterEnd = parseISO(iteration.endDate);
            
            // Double-check date overlap (safety check)
            if (storyEnd < iterStart || storyStart > iterEnd) {
              // No overlap, skip this story
              continue;
            }
            
            if (story.estimatedHours) {
              // Check if story extends beyond iteration boundaries
              // If story starts before iteration or ends after iteration, calculate proportional hours
              const storyStartsBeforeIter = storyStart < iterStart;
              const storyEndsAfterIter = storyEnd > iterEnd;
              const needsProportionalCalc = story.spansIterations || storyStartsBeforeIter || storyEndsAfterIter;
              
              if (needsProportionalCalc) {
                // Calculate proportional hours based on working days within iteration
                const weekendDays = await getWeekendDays();
                const holidays = await getHolidays(format(storyStart, 'yyyy-MM-dd'), format(storyEnd, 'yyyy-MM-dd'));
                const leaves = await getEmployeeLeaves(employeeId, format(storyStart, 'yyyy-MM-dd'), format(storyEnd, 'yyyy-MM-dd'));
                
                const allStoryDays = eachDayOfInterval({ start: storyStart, end: storyEnd });
                let totalStoryWorkingDays = 0;
                let iterationWorkingDays = 0;
                
                allStoryDays.forEach(day => {
                  const isWorking = !isWeekendDay(day, weekendDays) && 
                                    !isHoliday(day, holidays) && 
                                    !isOnLeave(day, leaves);
                  
                  if (isWorking) {
                    totalStoryWorkingDays++;
                    // Check if this working day falls within this iteration
                    if (day >= iterStart && day <= iterEnd) {
                      iterationWorkingDays++;
                    }
                  }
                });
                
                // Proportional allocation: (working days in iteration / total working days) * total hours
                if (totalStoryWorkingDays > 0 && iterationWorkingDays > 0) {
                  const proportionalHours = (iterationWorkingDays / totalStoryWorkingDays) * story.estimatedHours;
                  totalAllocated += proportionalHours;
                }
              } else {
                // Story is completely within iteration - full hours count
                totalAllocated += story.estimatedHours;
              }
            }
          }
          
          // Calculate allocated hours from bugs (regular tasks only)
          db.get(
            `SELECT COALESCE(SUM(estimatedHours), 0) as allocatedHours 
             FROM bugs 
             WHERE assigneeId = ? AND iterationId = ? AND status != 'closed'`,
            [employeeId, iterationId],
            (err, bugRow) => {
              if (err) {
                reject(err);
                return;
              }
              
              totalAllocated += (bugRow?.allocatedHours || 0);
              resolve(totalAllocated);
            }
          );
        }
      );
    } catch (error) {
      reject(error);
    }
  });
}

async function getCapacityForIteration(employeeId, iterationId) {
  return new Promise(async (resolve, reject) => {
    try {
      const db = getDb();
      
      // Get iteration dates
      db.get("SELECT * FROM iterations WHERE id = ?", [iterationId], async (err, iteration) => {
        if (err || !iteration) {
          reject(err || new Error('Iteration not found'));
          return;
        }
        
        try {
          const capacity = await calculateEmployeeCapacity(
            employeeId,
            iteration.startDate,
            iteration.endDate
          );
          
          const allocated = await calculateAllocatedHours(employeeId, iterationId);
          
          resolve({
            ...capacity,
            allocatedHours: allocated,
            remainingHours: capacity.availableHours - allocated,
            utilizationPercentage: capacity.availableHours > 0 
              ? (allocated / capacity.availableHours) * 100 
              : 0
          });
        } catch (error) {
          reject(error);
        }
      });
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = {
  calculateEmployeeCapacity,
  calculateAllocatedHours,
  getCapacityForIteration,
  getWeekendDays,
  getHolidays,
  getEmployeeLeaves
};

