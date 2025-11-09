const { getWorkingDaysForIteration } = require('../utils/dayScheduler');

async function test() {
  const iterationId = '48458967-61f8-4d08-95bb-89881636a9ef'; // ITR1
  const jammyId = '8902f70e-fbdd-44e9-9ebd-018226a4845a'; // Jammy
  
  console.log('Testing working days for Jammy in ITR1...\n');
  
  const result = await getWorkingDaysForIteration(iterationId, jammyId, null, null);
  
  console.log(`Iteration: ${result.iteration.startDate} to ${result.iteration.endDate}`);
  console.log(`Total working days: ${result.totalWorkingDays}\n`);
  console.log('Working days:');
  result.workingDays.forEach(day => {
    console.log(`  D${day.dayNumber}: ${day.dateStr} (Week ${day.weekNumber})`);
  });
  
  process.exit(0);
}

test().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

