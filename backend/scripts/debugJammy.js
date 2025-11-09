const { getDb } = require('../database/init');
const { getWorkingDaysForIteration } = require('../utils/dayScheduler');
const { parseISO, format } = require('date-fns');

async function debug() {
  const db = getDb();
  
  // Get Jammy's info
  const jammy = await new Promise((resolve, reject) => {
    db.get("SELECT * FROM employees WHERE name = 'Jammy'", [], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
  
  console.log('=== JAMMY INFO ===');
  console.log(`Name: ${jammy.name}`);
  console.log(`Daily Capacity: ${jammy.dailyCapacity} hours`);
  console.log(`Start Date: ${jammy.startDate}`);
  console.log(`End Date: ${jammy.endDate || 'N/A'}`);
  
  // Get Jammy's leaves
  const leaves = await new Promise((resolve, reject) => {
    db.all("SELECT * FROM leaves WHERE employeeId = ?", [jammy.id], (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
  
  console.log(`\nLeaves: ${leaves.length}`);
  leaves.forEach(leave => {
    console.log(`  ${leave.startDate} to ${leave.endDate} (${leave.type})`);
  });
  
  // Get ITR1
  const itr1 = await new Promise((resolve, reject) => {
    db.get("SELECT * FROM iterations WHERE iterationNumber = 1 LIMIT 1", [], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
  
  console.log(`\n=== ITR1 ===`);
  console.log(`Dates: ${itr1.startDate} to ${itr1.endDate}`);
  
  // Get all calendar days
  const start = parseISO(itr1.startDate);
  const end = parseISO(itr1.endDate);
  console.log(`\nCalendar days:`);
  let current = start;
  while (current <= end) {
    const dayOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][current.getDay()];
    const dateStr = format(current, 'yyyy-MM-dd');
    console.log(`  ${dateStr} (${dayOfWeek})`);
    current = new Date(current.getTime() + 24 * 60 * 60 * 1000);
  }
  
  // Get iteration working days (no employee filter)
  console.log(`\n=== ITERATION WORKING DAYS (excludes weekends/holidays) ===`);
  const iterDays = await getWorkingDaysForIteration(itr1.id, null, null, null);
  iterDays.workingDays.forEach(day => {
    const dayOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.date.getDay()];
    console.log(`  D${day.dayNumber}: ${day.dateStr} (${dayOfWeek})`);
  });
  
  // Get Jammy's available days
  console.log(`\n=== JAMMY'S AVAILABLE DAYS (excludes leaves) ===`);
  const jammyDays = await getWorkingDaysForIteration(itr1.id, jammy.id, jammy.startDate, jammy.endDate);
  jammyDays.workingDays.forEach(day => {
    const marker = day.isWorkingForEmployee ? '✓ Available' : '✗ ON LEAVE';
    const dayOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day.date.getDay()];
    console.log(`  D${day.dayNumber}: ${day.dateStr} (${dayOfWeek}) ${marker}`);
  });
  
  const availableCount = jammyDays.workingDays.filter(d => d.isWorkingForEmployee).length;
  console.log(`\n30h task ÷ ${jammy.dailyCapacity}h/day = ${30 / jammy.dailyCapacity} working days needed`);
  console.log(`Jammy has ${availableCount} available days in ITR1`);
  
  if (availableCount >= 30 / jammy.dailyCapacity) {
    const availableDays = jammyDays.workingDays.filter(d => d.isWorkingForEmployee);
    const startDay = availableDays[0].dayNumber;
    const endDay = availableDays[Math.ceil(30 / jammy.dailyCapacity) - 1].dayNumber;
    console.log(`\n✓ Task FITS in ITR1: D${startDay} to D${endDay}`);
  } else {
    console.log(`\n✗ Task DOES NOT FIT in ITR1, needs to span to ITR2`);
  }
  
  process.exit(0);
}

debug().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

