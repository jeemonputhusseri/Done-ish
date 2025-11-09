const { getDb } = require('../database/init');
const { parseISO, format, eachDayOfInterval, isBefore, isAfter, isEqual, startOfDay, addDays } = require('date-fns');
const { getWeekendDays, getHolidays, getEmployeeLeaves } = require('./capacityCalculator');

/**
 * Check if a date is a working day for an employee (not weekend, holiday, or leave)
 * Also checks employee start/end date constraints
 */
async function isWorkingDay(date, employeeId, employeeStartDate, employeeEndDate) {
  const weekendDays = await getWeekendDays();
  const dateStr = format(date, 'yyyy-MM-dd');
  
  // Check employee date constraints
  if (employeeStartDate) {
    const empStart = parseISO(employeeStartDate);
    if (isBefore(date, empStart)) {
      return false; // Before employee start date
    }
  }
  
  if (employeeEndDate) {
    const empEnd = parseISO(employeeEndDate);
    if (isAfter(date, empEnd)) {
      return false; // After employee end date
    }
  }
  
  // Check weekend
  const dayOfWeek = date.getDay();
  if (weekendDays.includes(dayOfWeek)) {
    return false;
  }
  
  // Check holidays
  const holidays = await getHolidays(dateStr, dateStr);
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
  if (employeeId) {
    const leaves = await getEmployeeLeaves(employeeId, dateStr, dateStr);
    const isOnLeave = leaves.some(leave => {
      const leaveStart = parseISO(leave.startDate);
      const leaveEnd = parseISO(leave.endDate);
      return (date >= leaveStart && date <= leaveEnd);
    });
    if (isOnLeave) {
      return false;
    }
  }
  
  return true;
}

/**
 * Get all working days for an iteration, excluding ONLY weekends
 * Does NOT exclude holidays or employee leaves for day numbering - those are scheduling constraints only
 * Returns an array of { date, dayNumber, weekNumber, iterationNumber, isWorkingForEmployee } objects
 * Day numbers are sequential working days of the iteration (D1 = first working day of iteration)
 * D1-D5 = Week 1, D6-D10 = Week 2, etc.
 * Weekends (Sat-Sun) are skipped, but day numbers remain consistent across all employees
 */
async function getWorkingDaysForIteration(iterationId, employeeId, employeeStartDate = null, employeeEndDate = null) {
  const db = getDb();
  
  return new Promise((resolve, reject) => {
    db.get("SELECT * FROM iterations WHERE id = ?", [iterationId], async (err, iteration) => {
      if (err || !iteration) {
        reject(err || new Error('Iteration not found'));
        return;
      }

      try {
        const startDate = parseISO(iteration.startDate);
        const endDate = parseISO(iteration.endDate);
        const allDays = eachDayOfInterval({ start: startDate, end: endDate });
        const weekendDays = await getWeekendDays();
        
        const workingDays = [];
        let workingDayNumber = 0;
        
        for (const date of allDays) {
          // Check if it's a weekend (ONLY weekends are excluded from day numbering)
          const dayOfWeek = date.getDay();
          const isWeekend = weekendDays.includes(dayOfWeek);
          
          if (!isWeekend) {
            workingDayNumber++;
            // Calculate week number (1-indexed, Monday-based)
            const daysSinceStart = Math.floor((date - startDate) / (1000 * 60 * 60 * 24));
            const weekNumber = Math.floor(daysSinceStart / 7) + 1;
            
            // If employeeId provided, check if they can work this day (considering holidays, leaves, etc.)
            let isWorkingForEmployee = true;
            if (employeeId) {
              isWorkingForEmployee = await isWorkingDay(date, employeeId, employeeStartDate, employeeEndDate);
            }
            
            workingDays.push({
              date: date,
              dateStr: format(date, 'yyyy-MM-dd'),
              dayNumber: workingDayNumber,
              weekNumber: weekNumber,
              iterationNumber: iteration.iterationNumber,
              isWorkingForEmployee: isWorkingForEmployee, // Flag if employee can work this day
            });
          }
        }

        resolve({
          workingDays,
          iteration,
          totalWorkingDays: workingDays.length
        });
      } catch (error) {
        reject(error);
      }
    });
  });
}

/**
 * Get all working days across multiple iterations for an employee
 * Returns an array of { date, dayNumber, weekNumber, iterationNumber } objects
 */
async function getWorkingDaysAcrossIterations(iterations, employeeId, employeeStartDate, employeeEndDate) {
  const allWorkingDays = [];
  let globalDayNumber = 0;
  
  for (const iteration of iterations) {
    const { workingDays } = await getWorkingDaysForIteration(
      iteration.id, 
      employeeId, 
      employeeStartDate, 
      employeeEndDate
    );
    
    // Add global day numbers that continue across iterations
    for (const day of workingDays) {
      globalDayNumber++;
      allWorkingDays.push({
        ...day,
        globalDayNumber: globalDayNumber,
      });
    }
  }
  
  return allWorkingDays;
}

/**
 * Get all existing story assignments for an employee in a PI
 * Returns a map of date strings to story hours allocated
 * Only includes working days (excludes weekends, holidays, leaves)
 */
async function getEmployeeStorySchedule(employeeId, piId) {
  const db = getDb();
  
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT s.*, i.startDate as iterationStartDate, i.endDate as iterationEndDate, i.iterationNumber, i.id as iterationId
       FROM stories s
       JOIN iterations i ON s.iterationId = i.id
       WHERE s.assigneeId = ? AND i.piId = ? AND s.status != 'completed'
       AND s.startDate IS NOT NULL AND s.endDate IS NOT NULL
       ORDER BY s.startDate, s.startDay`,
      [employeeId, piId],
      async (err, stories) => {
        if (err) {
          reject(err);
          return;
        }

        // Get employee details for date constraints
        db.get("SELECT * FROM employees WHERE id = ?", [employeeId], async (err, employee) => {
          if (err) {
            reject(err);
            return;
          }

          // Create a map of date -> allocated hours (only working days)
          const schedule = new Map();
          
          for (const story of stories) {
            if (story.startDate && story.endDate) {
              const start = parseISO(story.startDate);
              const end = parseISO(story.endDate);
              const allDays = eachDayOfInterval({ start, end });
              
              // Filter to only working days
              const workingDaysInRange = [];
              for (const day of allDays) {
                const isWorking = await isWorkingDay(
                  day, 
                  employeeId, 
                  employee.startDate, 
                  employee.endDate
                );
                if (isWorking) {
                  workingDaysInRange.push(day);
                }
              }
              
              if (workingDaysInRange.length > 0) {
                const hoursPerDay = story.estimatedHours ? story.estimatedHours / workingDaysInRange.length : 0;
                
                workingDaysInRange.forEach(day => {
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const existing = schedule.get(dateStr) || { hours: 0, stories: [] };
                  existing.hours += hoursPerDay;
                  existing.stories.push({
                    id: story.id,
                    name: story.name,
                    hours: hoursPerDay
                  });
                  schedule.set(dateStr, existing);
                });
              }
            }
          }

          resolve(schedule);
        });
      }
    );
  });
}

/**
 * Find the next available working day after a given date
 * Returns the date and day info for the next working day
 */
async function findNextWorkingDay(afterDate, employeeId, iterationId, employeeStartDate, employeeEndDate) {
  const { workingDays, iteration } = await getWorkingDaysForIteration(
    iterationId, 
    employeeId, 
    employeeStartDate, 
    employeeEndDate
  );
  
  // Find first working day after the given date
  for (const day of workingDays) {
    if (day.date > afterDate) {
      return {
        date: day.date,
        dateStr: day.dateStr,
        dayNumber: day.dayNumber,
        weekNumber: day.weekNumber,
        iterationNumber: iteration.iterationNumber,
        iterationId: iteration.id,
      };
    }
  }
  
  return null; // No more working days in this iteration
}

/**
 * Recursively span across multiple iterations to find enough contiguous days
 * Returns the days from the final iteration and the end iteration info
 */
async function spanAcrossMultipleIterations(
  startIterationNumber,
  daysNeeded,
  allIterations,
  employeeId,
  empStartDate,
  empEndDate,
  existingSchedule,
  storyHours,
  totalDaysNeeded,
  employeeDailyCapacity,
  plannedStartDate = null
) {
  let daysCollected = [];
  let currentIterationNum = startIterationNumber;
  
  // Parse planned start date if provided
  let minStartDate = null;
  if (plannedStartDate) {
    minStartDate = parseISO(plannedStartDate);
  }
  
  while (daysCollected.length < daysNeeded && currentIterationNum <= allIterations.length) {
    const currentIteration = allIterations.find(iter => iter.iterationNumber === currentIterationNum);
    if (!currentIteration) {
      break; // No more iterations
    }
    
    const { workingDays: iterWorkingDays } = await getWorkingDaysForIteration(
      currentIteration.id,
      employeeId,
      empStartDate,
      empEndDate
    );
    
    // Filter to only days where employee can work
    let iterAvailable = iterWorkingDays.filter(d => d.isWorkingForEmployee);
    
    // Further filter to only days on or after planned start date (if set)
    // Only filter for the first iteration (startIterationNumber), subsequent iterations can use any day
    if (minStartDate && currentIterationNum === startIterationNumber) {
      iterAvailable = iterAvailable.filter(day => day.date >= minStartDate);
    }
    
    const stillNeeded = daysNeeded - daysCollected.length;
    
    // Take as many days as needed from this iteration
    const daysToTake = Math.min(stillNeeded, iterAvailable.length);
    const daysFromThisIter = iterAvailable.slice(0, daysToTake);
    
    // Check for capacity conflicts in this iteration's days
    let hasConflict = false;
    for (const day of daysFromThisIter) {
      const scheduleEntry = existingSchedule.get(day.dateStr);
      if (scheduleEntry) {
        const currentLoad = scheduleEntry.hours;
        const hoursPerDay = storyHours / totalDaysNeeded;
        if (currentLoad + hoursPerDay > employeeDailyCapacity) {
          hasConflict = true;
          break;
        }
      }
    }
    
    if (hasConflict) {
      // If there's a conflict, we can't use this iteration's days
      // Try to find a different starting point in a later iteration
      return null;
    }
    
    daysCollected = daysCollected.concat(daysFromThisIter);
    
    if (daysCollected.length >= daysNeeded) {
      // We have enough days!
      return {
        days: daysCollected,
        endIteration: currentIteration
      };
    }
    
    // Move to next iteration
    currentIterationNum++;
  }
  
  // Not enough days found across all iterations
  return null;
}

/**
 * Find available days for a story, considering:
 * 1. Working days only (excludes weekends, holidays, leaves)
 * 2. Employee start/end date constraints
 * 3. Sequential assignment (next available day after previous tasks)
 * 4. Can span across iterations
 * 5. Day numbering is based on working days only (D1 = first working day)
 */
async function findAvailableDays(
  employeeId,
  iterationId,
  storyHours,
  employeeDailyCapacity,
  existingSchedule,
  allIterations = [],
  employeeStartDate = null,
  employeeEndDate = null,
  plannedStartDate = null  // Story or epic planned start date constraint
) {
  // Get employee details
  const db = getDb();
  const employee = await new Promise((resolve, reject) => {
    db.get("SELECT * FROM employees WHERE id = ?", [employeeId], (err, emp) => {
      if (err) reject(err);
      else resolve(emp);
    });
  });

  if (!employee) {
    return null;
  }

  // Use employee dates if provided
  const empStartDate = employeeStartDate || employee.startDate;
  const empEndDate = employeeEndDate || employee.endDate;
  
  // Parse planned start date if provided
  let minStartDate = null;
  if (plannedStartDate) {
    minStartDate = parseISO(plannedStartDate);
  }

  // Get working days for this iteration
  const { workingDays, iteration } = await getWorkingDaysForIteration(
    iterationId, 
    employeeId, 
    empStartDate, 
    empEndDate
  );
  
  console.log(`    [dayScheduler] ITR${iteration.iterationNumber}: ${workingDays.length} working days, employee ${employee.name} has ${workingDays.filter(d => d.isWorkingForEmployee).length} available`);
  
  if (workingDays.length === 0) {
    return null;
  }

  // Calculate how many working days needed
  const daysNeeded = Math.ceil(storyHours / employeeDailyCapacity);
  console.log(`    [dayScheduler] Need ${daysNeeded} days for ${storyHours}h @ ${employeeDailyCapacity}h/day`);
  
  if (minStartDate) {
    console.log(`    [dayScheduler] Dependency constraint: story must start on or after ${format(minStartDate, 'yyyy-MM-dd')}`);
  }
  
  // Find the next available start date (after existing tasks end)
  let startDay = null;
  let startDate = null;
  
  // Find the last end date from existing schedule
  let lastEndDate = null;
  for (const [dateStr, scheduleEntry] of existingSchedule.entries()) {
    const date = parseISO(dateStr);
    if (!lastEndDate || date > lastEndDate) {
      lastEndDate = date;
    }
  }

  // If there are existing tasks, start after the last one ends
  if (lastEndDate) {
    // Find next working day after last task
    const nextDay = await findNextWorkingDay(
      lastEndDate, 
      employeeId, 
      iterationId, 
      empStartDate, 
      empEndDate
    );
    
    if (nextDay) {
      startDay = nextDay.dayNumber;
      startDate = nextDay.date;
      
      // If there's a planned start date (from dependencies), ensure we don't start before it
      if (minStartDate && isBefore(startDate, minStartDate)) {
        console.log(`    [dayScheduler] Start date ${format(startDate, 'yyyy-MM-dd')} is before dependency constraint ${format(minStartDate, 'yyyy-MM-dd')}, adjusting...`);
        // Normalize dates to start of day for comparison
        const minStartDateNormalized = startOfDay(minStartDate);
        
        // Find the corresponding day in the iteration
        const dayAfterMin = workingDays.find(d => {
          const dayDateNormalized = startOfDay(d.date);
          return dayDateNormalized >= minStartDateNormalized && d.isWorkingForEmployee;
        });
        
        if (dayAfterMin) {
          console.log(`    [dayScheduler] Found day after dependency constraint: D${dayAfterMin.dayNumber} (${format(dayAfterMin.date, 'yyyy-MM-dd')})`);
          startDay = dayAfterMin.dayNumber;
          startDate = dayAfterMin.date;
        } else {
          console.log(`    [dayScheduler] No working days after dependency constraint ${format(minStartDate, 'yyyy-MM-dd')} in this iteration, trying next iteration...`);
          // Planned start date is after this iteration, try next iteration
          if (allIterations.length > 0) {
            const currentIterationIndex = allIterations.findIndex(iter => iter.id === iterationId);
            if (currentIterationIndex >= 0 && currentIterationIndex < allIterations.length - 1) {
              const nextIteration = allIterations[currentIterationIndex + 1];
              return await findAvailableDays(
                employeeId,
                nextIteration.id,
                storyHours,
                employeeDailyCapacity,
                existingSchedule,
                allIterations,
                empStartDate,
                empEndDate,
                plannedStartDate  // Pass planned start date to next iteration
              );
            }
          }
          // No working days after planned start date in this iteration
          console.log(`    [dayScheduler] No next iteration available, cannot schedule after dependency constraint`);
          startDate = null;
          startDay = null;
        }
      }
    } else {
      // No more working days in this iteration, check next iteration
      if (allIterations.length > 0) {
        const currentIterationIndex = allIterations.findIndex(iter => iter.id === iterationId);
        if (currentIterationIndex >= 0 && currentIterationIndex < allIterations.length - 1) {
          const nextIteration = allIterations[currentIterationIndex + 1];
          const nextDay = await findNextWorkingDay(
            lastEndDate, 
            employeeId, 
            nextIteration.id, 
            empStartDate, 
            empEndDate
          );
          
          if (nextDay) {
            // Task needs to start in next iteration - use spanning logic to find complete schedule
            // Don't return incomplete result - let the normal spanning logic handle it
            // This ensures we get proper endDate and endIterationNumber
            // We'll continue to the next iteration in the main loop
          }
        }
      }
      
      // No available days found
      return null;
    }
  } else {
    // No existing tasks, start from first working day (or planned start date if set)
    if (minStartDate) {
      // Find first working day on or after planned start date
      const dayAfterMin = workingDays.find(d => d.date >= minStartDate && d.isWorkingForEmployee);
      if (dayAfterMin) {
        startDay = dayAfterMin.dayNumber;
        startDate = dayAfterMin.date;
      } else {
        // No working days after planned start date in this iteration
        startDay = null;
        startDate = null;
      }
    } else {
      startDay = workingDays[0].dayNumber;
      startDate = workingDays[0].date;
    }
  }
  
  // If we don't have a valid start date, return null
  if (!startDate || !startDay) {
    return null;
  }

  // Filter to only days where employee can work (excluding their leaves)
  const employeeAvailableDays = workingDays.filter(day => day.isWorkingForEmployee);
  
  // Further filter to only days on or after planned start date (if set)
  const filteredAvailableDays = minStartDate 
    ? employeeAvailableDays.filter(day => {
        const dayDateNormalized = startOfDay(day.date);
        const minDateNormalized = startOfDay(minStartDate);
        return dayDateNormalized >= minDateNormalized;
      })
    : employeeAvailableDays;
  
  // Find contiguous block of available working days starting from startDate
  // IMPORTANT: filteredAvailableDays is already filtered to only include days >= minStartDate
  // So if startDate < minStartDate, we should use the first day in filteredAvailableDays
  let effectiveStartDate = startDate;
  if (minStartDate && isBefore(startDate, minStartDate)) {
    // Use minStartDate if it's later than startDate
    effectiveStartDate = minStartDate;
    console.log(`    [dayScheduler] Using dependency constraint date ${format(effectiveStartDate, 'yyyy-MM-dd')} instead of ${format(startDate, 'yyyy-MM-dd')}`);
  }
  
  let startIndex = filteredAvailableDays.findIndex(day => {
    const dayDateNormalized = startOfDay(day.date);
    const effectiveDateNormalized = startOfDay(effectiveStartDate);
    return dayDateNormalized >= effectiveDateNormalized;
  });
  
  if (startIndex === -1) {
    // If no days found after effectiveStartDate, use first available day
    // This should only happen if filteredAvailableDays is empty (which means no days after minStartDate)
    if (filteredAvailableDays.length > 0) {
      console.log(`    [dayScheduler] No days found after ${format(effectiveStartDate, 'yyyy-MM-dd')}, using first available day`);
      startIndex = 0;
    } else {
      console.log(`    [dayScheduler] No available days after dependency constraint ${format(effectiveStartDate, 'yyyy-MM-dd')}, trying next iteration...`);
      // Try next iteration
      if (allIterations.length > 0) {
        const currentIterationIndex = allIterations.findIndex(iter => iter.id === iterationId);
        if (currentIterationIndex >= 0 && currentIterationIndex < allIterations.length - 1) {
          const nextIteration = allIterations[currentIterationIndex + 1];
          return await findAvailableDays(
            employeeId,
            nextIteration.id,
            storyHours,
            employeeDailyCapacity,
            existingSchedule,
            allIterations,
            empStartDate,
            empEndDate,
            plannedStartDate  // Pass planned start date to next iteration
          );
        }
      }
      return null; // No available days
    }
  }

  // Try to find a contiguous block of available days FOR THIS EMPLOYEE
  // If we can't fit all days in this iteration, we'll span to the next
  const maxStartIndex = Math.max(0, filteredAvailableDays.length - daysNeeded);
  
  for (let i = startIndex; i <= Math.max(startIndex, filteredAvailableDays.length - 1); i++) {
    // Take as many days as possible from this iteration
    const availableDaysInIteration = filteredAvailableDays.slice(i);
    const block = availableDaysInIteration.slice(0, Math.min(daysNeeded, availableDaysInIteration.length));
    
    if (block.length === 0) {
      continue; // No days available at this position
    }
    
    let hasConflict = false;
    
    // Check if any day in this block has capacity conflicts
    for (const day of block) {
      const scheduleEntry = existingSchedule.get(day.dateStr);
      if (scheduleEntry) {
        const currentLoad = scheduleEntry.hours;
        // Check if adding this story would exceed capacity (strict 100% limit)
        const hoursPerDay = storyHours / daysNeeded;
        if (currentLoad + hoursPerDay > employeeDailyCapacity) {
          hasConflict = true;
          break;
        }
      }
    }
    
    if (!hasConflict) {
      // Check if we need to span to next iteration
      const needsSpanning = block.length < daysNeeded;
      const lastDay = block[block.length - 1];
      const nextIteration = allIterations.length > 0 
        ? allIterations.find(iter => iter.iterationNumber === iteration.iterationNumber + 1)
        : null;
      
      if (needsSpanning && nextIteration) {
        // Task spans to next iteration(s) - recursively span across multiple iterations
        const remainingDays = daysNeeded - block.length;
        console.log(`    [dayScheduler] Task needs to span: ${block.length} days in ITR${iteration.iterationNumber}, ${remainingDays} days needed from subsequent iterations`);
        
        // Recursively span across multiple iterations until we have enough days
        const spanningResult = await spanAcrossMultipleIterations(
          nextIteration.iterationNumber,
          remainingDays,
          allIterations,
          employeeId,
          empStartDate,
          empEndDate,
          existingSchedule,
          storyHours,
          daysNeeded,
          employeeDailyCapacity,
          plannedStartDate
        );
        
        if (spanningResult) {
          const endBlock = spanningResult.days;
          const endIteration = spanningResult.endIteration;
          console.log(`    [dayScheduler] ✓ Found spanning days: ITR${iteration.iterationNumber} D${block[0].dayNumber}-D${block[block.length - 1].dayNumber} + ITR${endIteration.iterationNumber} D${endBlock[0].dayNumber}-D${endBlock[endBlock.length - 1].dayNumber} (spans ${endIteration.iterationNumber - iteration.iterationNumber + 1} iterations)`);
          return {
            startDay: block[0].dayNumber,
            endDay: endBlock[endBlock.length - 1].dayNumber,
            startDate: block[0].dateStr,
            endDate: endBlock[endBlock.length - 1].dateStr,
            iterationId: iteration.id,
            iterationNumber: iteration.iterationNumber,
            weekNumber: block[0].weekNumber,
            spansIterations: true,
            endIterationId: endIteration.id,
            endIterationNumber: endIteration.iterationNumber,
          };
        } else {
          console.log(`    [dayScheduler] ✗ Cannot span: insufficient days across subsequent iterations`);
        }
      } else if (!needsSpanning) {
        // Task fits entirely in this iteration
        const result = {
          startDay: block[0].dayNumber,
          endDay: block[block.length - 1].dayNumber,
          startDate: block[0].dateStr,
          endDate: block[block.length - 1].dateStr,
          iterationId: iteration.id,
          iterationNumber: iteration.iterationNumber,
          weekNumber: block[0].weekNumber,
          spansIterations: false,
        };
        console.log(`    [dayScheduler] ✓ Found days: ITR${result.iterationNumber} D${result.startDay}-D${result.endDay}`);
        return result;
      }
    }
  }
  
  console.log(`    [dayScheduler] ✗ No contiguous block found in ITR${iteration.iterationNumber}`);
  
  // If no contiguous block found in this iteration, try next iteration
  if (allIterations.length > 0) {
    console.log(`    [dayScheduler] Trying next iteration...`);
    const currentIterationIndex = allIterations.findIndex(iter => iter.id === iterationId);
    if (currentIterationIndex >= 0 && currentIterationIndex < allIterations.length - 1) {
      const nextIteration = allIterations[currentIterationIndex + 1];
      return await findAvailableDays(
        employeeId,
        nextIteration.id,
        storyHours,
        employeeDailyCapacity,
        existingSchedule,
        allIterations,
        empStartDate,
        empEndDate,
        plannedStartDate  // Pass planned start date to next iteration
      );
    }
  }
  
  return null; // No available days found
}

/**
 * Format day information as "ITR1-D1 (ITR1-W1)"
 */
function formatDayInfo(iterationNumber, dayNumber, weekNumber) {
  return `ITR${iterationNumber}-D${dayNumber} (ITR${iterationNumber}-W${weekNumber})`;
}

module.exports = {
  getWorkingDaysForIteration,
  getWorkingDaysAcrossIterations,
  getEmployeeStorySchedule,
  findAvailableDays,
  findNextWorkingDay,
  isWorkingDay,
  formatDayInfo,
};
