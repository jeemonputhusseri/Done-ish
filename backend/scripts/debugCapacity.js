const { getDb } = require('../database/init');
const { getCapacityForIteration } = require('../utils/capacityCalculator');

async function debug() {
  const db = getDb();
  
  // Get Sand and Shiv
  const employees = await new Promise((resolve) => {
    db.all("SELECT * FROM employees WHERE name IN ('Sand', 'Shiv')", [], (err, rows) => {
      resolve(rows);
    });
  });
  
  // Get ITR1
  const itr1 = await new Promise((resolve) => {
    db.get("SELECT * FROM iterations WHERE iterationNumber = 1 ORDER BY startDate DESC LIMIT 1", [], (err, row) => {
      resolve(row);
    });
  });
  
  console.log('=== ITR1 ===');
  console.log(`Dates: ${itr1.startDate} to ${itr1.endDate}\n`);
  
  for (const emp of employees) {
    console.log(`=== ${emp.name} ===`);
    console.log(`Daily capacity: ${emp.dailyCapacity}h`);
    console.log(`Start date: ${emp.startDate}`);
    console.log(`End date: ${emp.endDate || 'N/A'}`);
    
    const capacity = await getCapacityForIteration(emp.id, itr1.id);
    console.log(`\nITR1 Capacity:`);
    console.log(`  Available: ${capacity.availableHours}h`);
    console.log(`  Allocated: ${capacity.allocatedHours}h`);
    console.log(`  Remaining: ${capacity.availableHours - capacity.allocatedHours}h`);
    console.log(`  Utilization: ${capacity.availableHours > 0 ? ((capacity.allocatedHours / capacity.availableHours) * 100).toFixed(1) : 0}%`);
    console.log();
  }
  
  process.exit(0);
}

debug().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

