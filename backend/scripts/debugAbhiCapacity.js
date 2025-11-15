const { getDb } = require('../database/init');
const { getCapacityForIteration } = require('../utils/capacityCalculator');
const { format, parseISO } = require('date-fns');

async function debugAbhiCapacity() {
  const db = getDb();
  
  // Find Abhi's employee ID
  db.get("SELECT * FROM employees WHERE name LIKE '%Abhi%'", async (err, abhi) => {
    if (err || !abhi) {
      console.error('Could not find Abhi:', err);
      process.exit(1);
    }
    
    console.log(`\n=== Debugging Capacity for ${abhi.name} (ID: ${abhi.id}) ===\n`);
    
    // Get all iterations
    db.all("SELECT * FROM iterations ORDER BY iterationNumber", async (err, iterations) => {
      if (err) {
        console.error('Error fetching iterations:', err);
        process.exit(1);
      }
      
      for (const iteration of iterations) {
        console.log(`\n--- ITR${iteration.iterationNumber} (${iteration.startDate} to ${iteration.endDate}) ---`);
        
        try {
          const capacity = await getCapacityForIteration(abhi.id, iteration.id);
          
          console.log(`Available Hours: ${capacity.availableHours}`);
          console.log(`Allocated Hours: ${capacity.allocatedHours}`);
          console.log(`Utilization: ${capacity.utilizationPercentage.toFixed(1)}%`);
          
          // Get all stories assigned to Abhi in this iteration
          db.all(
            `SELECT * FROM stories 
             WHERE assigneeId = ? AND status != 'completed' 
             AND startDate IS NOT NULL 
             AND endDate IS NOT NULL
             AND startDate <= ? 
             AND endDate >= ?`,
            [abhi.id, iteration.endDate, iteration.startDate],
            (err, stories) => {
              if (err) {
                console.error('Error fetching stories:', err);
                return;
              }
              
              console.log(`\nStories counted in calculation (${stories.length}):`);
              stories.forEach((story, idx) => {
                const storyStart = parseISO(story.startDate);
                const storyEnd = parseISO(story.endDate);
                const iterStart = parseISO(iteration.startDate);
                const iterEnd = parseISO(iteration.endDate);
                
                const overlaps = storyEnd >= iterStart && storyStart <= iterEnd;
                const spansIterations = story.spansIterations === 1;
                
                console.log(`  ${idx + 1}. "${story.name}"`);
                console.log(`     Dates: ${story.startDate} to ${story.endDate}`);
                console.log(`     Estimated Hours: ${story.estimatedHours}`);
                console.log(`     Spans Iterations: ${spansIterations}`);
                console.log(`     Overlaps with iteration: ${overlaps}`);
                console.log(`     Iteration ID match: ${story.iterationId === iteration.id}`);
                console.log(`     Status: ${story.status}`);
                
                if (!overlaps) {
                  console.log(`     ⚠️ WARNING: Story dates do not overlap with iteration!`);
                }
              });
            }
          );
        } catch (error) {
          console.error(`Error calculating capacity for ITR${iteration.iterationNumber}:`, error);
        }
      }
      
      // Wait a bit for async operations to complete
      setTimeout(() => {
        process.exit(0);
      }, 2000);
    });
  });
}

debugAbhiCapacity();

