const { getWorkingDaysForIteration } = require('../utils/dayScheduler');

async function test() {
  const iterationId = '48458967-61f8-4d08-95bb-89881636a9ef'; // ITR1
  const jammyId = '8902f70e-fbdd-44e9-9ebd-018226a4845a'; // Jammy
  
  console.log('=== ITERATION Working Days (No Employee Filter) ===\n');
  const iterResult = await getWorkingDaysForIteration(iterationId, null, null, null);
  console.log(`Iteration: ${iterResult.iteration.startDate} to ${iterResult.iteration.endDate}`);
  console.log(`Total iteration working days: ${iterResult.totalWorkingDays}\n`);
  console.log('Iteration working days:');
  iterResult.workingDays.forEach(day => {
    console.log(`  D${day.dayNumber}: ${day.dateStr} (Week ${day.weekNumber})`);
  });
  
  console.log('\n\n=== JAMMY\'s Available Days (With Employee Filter) ===\n');
  const jammyResult = await getWorkingDaysForIteration(iterationId, jammyId, null, null);
  console.log(`Total iteration working days: ${jammyResult.totalWorkingDays}`);
  console.log(`Jammy's available days:`);
  jammyResult.workingDays.forEach(day => {
    const marker = day.isWorkingForEmployee ? '✓' : '✗ (leave)';
    console.log(`  D${day.dayNumber}: ${day.dateStr} ${marker}`);
  });
  
  const availableCount = jammyResult.workingDays.filter(d => d.isWorkingForEmployee).length;
  console.log(`\nJammy can work: ${availableCount} out of ${jammyResult.totalWorkingDays} days`);
  
  process.exit(0);
}

test().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

