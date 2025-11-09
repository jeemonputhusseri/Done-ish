const { getDb } = require('../database/init');

const db = getDb();

console.log('=== ALL STORIES ===\n');
db.all(
  `SELECT name, status, priority, estimatedHours, assigneeId FROM stories ORDER BY priority`,
  [],
  (err, stories) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    
    const planned = stories.filter(s => s.status === 'planned');
    const backlog = stories.filter(s => s.status === 'backlog');
    
    console.log('PLANNED stories (ready for assignment):');
    console.table(planned.map(s => ({
      name: s.name,
      priority: `P${s.priority}`,
      hours: s.estimatedHours,
      assigned: s.assigneeId ? 'Yes' : 'No'
    })));
    
    const totalHours = planned.reduce((sum, s) => sum + (s.estimatedHours || 0), 0);
    console.log(`\nTotal hours to assign: ${totalHours}h`);
    console.log(`Number of stories: ${planned.length}`);
    
    console.log('\n\nBACKLOG stories (not ready):');
    backlog.forEach(s => {
      console.log(`  - ${s.name} (P${s.priority}, ${s.estimatedHours}h)`);
    });
    
    // Get employees
    db.all('SELECT name, dailyCapacity FROM employees', [], (err, emps) => {
      if (err) {
        console.error(err);
        process.exit(1);
      }
      
      console.log('\n\n=== EMPLOYEES ===');
      console.table(emps);
      
      const totalCapacityPerDay = emps.reduce((sum, e) => sum + e.dailyCapacity, 0);
      console.log(`\nTotal team capacity: ${totalCapacityPerDay}h/day`);
      console.log(`For 10 working days: ${totalCapacityPerDay * 10}h`);
      console.log(`Stories to assign: ${totalHours}h`);
      console.log(`Utilization: ${(totalHours / (totalCapacityPerDay * 10) * 100).toFixed(1)}%`);
      
      process.exit(0);
    });
  }
);

