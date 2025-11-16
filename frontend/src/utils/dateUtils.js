import { format, parseISO, isWeekend, startOfDay, addDays, eachDayOfInterval } from 'date-fns';

/**
 * Check if a date is a working day (not weekend, holiday, or leave)
 */
export const isWorkingDay = (date, holidays = [], leaves = [], employeeId = null) => {
  const dateStr = format(date, 'yyyy-MM-dd');
  
  // Check if weekend (Saturday = 6, Sunday = 0)
  if (isWeekend(date)) {
    return false;
  }
  
  // Check if holiday
  const isHoliday = holidays.some(h => {
    const hDate = parseISO(h.date);
    if (h.recurring) {
      // Recurring holiday - check month and day
      return format(hDate, 'MM-dd') === format(date, 'MM-dd');
    }
    return format(hDate, 'yyyy-MM-dd') === dateStr;
  });
  if (isHoliday) {
    return false;
  }
  
  // Check if employee is on leave
  if (employeeId) {
    const isOnLeave = leaves.some(leave => {
      if (leave.employeeId !== employeeId) return false;
      const leaveStart = parseISO(leave.startDate);
      const leaveEnd = parseISO(leave.endDate);
      return date >= startOfDay(leaveStart) && date <= startOfDay(leaveEnd);
    });
    if (isOnLeave) {
      return false;
    }
  }
  
  return true;
};

/**
 * Find the next working day from a given date
 */
export const findNextWorkingDay = (date, holidays = [], leaves = [], employeeId = null, maxDays = 30) => {
  let currentDate = startOfDay(date);
  let daysChecked = 0;
  
  while (daysChecked < maxDays) {
    if (isWorkingDay(currentDate, holidays, leaves, employeeId)) {
      return currentDate;
    }
    currentDate = addDays(currentDate, 1);
    daysChecked++;
  }
  
  return null; // No working day found within maxDays
};

/**
 * Calculate working days between two dates
 */
export const calculateWorkingDays = (startDate, endDate, holidays = [], leaves = [], employeeId = null) => {
  const start = startOfDay(parseISO(startDate));
  const end = startOfDay(parseISO(endDate));
  const allDays = eachDayOfInterval({ start, end });
  
  return allDays.filter(day => isWorkingDay(day, holidays, leaves, employeeId)).length;
};

/**
 * Calculate end date from start date and estimated hours
 */
export const calculateEndDateFromHours = (startDate, estimatedHours, employeeDailyCapacity = 8, holidays = [], leaves = [], employeeId = null) => {
  if (!estimatedHours || estimatedHours <= 0) {
    return null;
  }
  
  const daysNeeded = Math.ceil(estimatedHours / employeeDailyCapacity);
  const start = startOfDay(parseISO(startDate));
  
  // Ensure start date is a working day
  let currentDate = isWorkingDay(start, holidays, leaves, employeeId) 
    ? start 
    : findNextWorkingDay(start, holidays, leaves, employeeId);
  
  if (!currentDate) {
    return null;
  }
  
  // Count working days
  let workingDaysCounted = 1; // Start date counts as day 1
  let current = addDays(currentDate, 1);
  
  while (workingDaysCounted < daysNeeded) {
    if (isWorkingDay(current, holidays, leaves, employeeId)) {
      workingDaysCounted++;
    }
    current = addDays(current, 1);
  }
  
  // Ensure end date is a working day (move back if needed)
  current = addDays(current, -1);
  while (!isWorkingDay(current, holidays, leaves, employeeId)) {
    current = addDays(current, -1);
  }
  
  return format(current, 'yyyy-MM-dd');
};

