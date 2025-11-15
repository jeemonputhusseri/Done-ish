const { getDb } = require('../database/init');
const { getCapacityForIteration } = require('../utils/capacityCalculator');

async function debug() {
  const db = getDb();
  
  // Get Jammy's info
  const jammy = await new Promise((resolve, reject) => {
    db.get("SELECT * FROM employees WHERE name = 'Jammy'", [], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
  
  if (!jammy) {
    console.log('Jammy not found');
    process.exit(1);
  }
  
  console.log('=== JAMMY INFO ===');
  console.log(`Name: ${jammy.name}`);
  console.log(`ID: ${jammy.id}`);
  console.log(`Daily Capacity: ${jammy.dailyCapacity} hours`);
  console.log(`Start Date: ${jammy.startDate}`);
  console.log(`End Date: ${jammy.endDate || 'N/A'}\n`);
  
  // Get all iterations
  const iterations = await new Promise((resolve, reject) => {
    db.all("SELECT * FROM iterations ORDER BY iterationNumber", [], (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
  
  // Get all stories assigned to Jammy
  const stories = await new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM stories 
       WHERE assigneeId = ? AND status != 'completed' 
       ORDER BY iterationId, startDate`,
      [jammy.id],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      }
    );
  });
  
  console.log(`\n=== JAMMY'S STORIES (${stories.length} total) ===`);
  stories.forEach(story => {
    console.log(`  ${story.name}`);
    console.log(`    ID: ${story.id}`);
    console.log(`    Hours: ${story.estimatedHours}h`);
    console.log(`    Iteration: ${story.iterationId || 'N/A'}`);
    console.log(`    Spans: ${story.spansIterations ? 'YES' : 'NO'}`);
    console.log(`    Start: ${story.startDate || 'N/A'}`);
    console.log(`    End: ${story.endDate || 'N/A'}`);
    console.log(`    End Iteration: ${story.endIterationNumber || 'N/A'}`);
    console.log('');
  });
  
  // Check capacity for each iteration
  console.log('\n=== CAPACITY BY ITERATION ===');
  let totalAllocated = 0;
  let totalAvailable = 0;
  
  for (const iteration of iterations) {
    try {
      const capacity = await getCapacityForIteration(jammy.id, iteration.id);
      const utilization = capacity.utilizationPercentage || 0;
      
      console.log(`\nITR${iteration.iterationNumber} (${iteration.startDate} to ${iteration.endDate}):`);
      console.log(`  Available Hours: ${capacity.availableHours?.toFixed(1) || 0}`);
      console.log(`  Allocated Hours: ${capacity.allocatedHours?.toFixed(1) || 0}`);
      console.log(`  Remaining Hours: ${capacity.remainingHours?.toFixed(1) || 0}`);
      console.log(`  Utilization: ${utilization.toFixed(1)}%`);
      console.log(`  Status: ${utilization >= 100 ? 'OVER CAPACITY' : utilization >= 90 ? 'NEAR CAPACITY' : utilization >= 70 ? 'MODERATE' : 'GOOD'}`);
      
      totalAllocated += capacity.allocatedHours || 0;
      totalAvailable += capacity.availableHours || 0;
      
      // Check which stories are counted in this iteration
      const storiesInIteration = stories.filter(s => {
        if (s.iterationId === iteration.id) return true;
        if (s.spansIterations && s.startDate && s.endDate) {
          const storyStart = new Date(s.startDate);
          const storyEnd = new Date(s.endDate);
          const iterStart = new Date(iteration.startDate);
          const iterEnd = new Date(iteration.endDate);
          return storyStart <= iterEnd && storyEnd >= iterStart;
        }
        return false;
      });
      
      if (storiesInIteration.length > 0) {
        console.log(`  Stories counted in this iteration (${storiesInIteration.length}):`);
        storiesInIteration.forEach(s => {
          console.log(`    - ${s.name} (${s.estimatedHours}h, spans=${s.spansIterations ? 'YES' : 'NO'})`);
        });
      }
    } catch (error) {
      console.log(`\nITR${iteration.iterationNumber}: ERROR - ${error.message}`);
    }
  }
  
  const overallUtilization = totalAvailable > 0 ? (totalAllocated / totalAvailable * 100) : 0;
  console.log(`\n=== OVERALL ===`);
  console.log(`Total Allocated: ${totalAllocated.toFixed(1)}h`);
  console.log(`Total Available: ${totalAvailable.toFixed(1)}h`);
  console.log(`Overall Utilization: ${overallUtilization.toFixed(1)}%`);
  console.log(`Status: ${overallUtilization >= 100 ? 'OVER CAPACITY' : overallUtilization >= 90 ? 'NEAR CAPACITY' : overallUtilization >= 70 ? 'MODERATE' : 'GOOD'}`);
  
  process.exit(0);
}

debug().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

