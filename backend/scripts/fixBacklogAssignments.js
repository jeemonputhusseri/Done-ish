const { getDb } = require('../database/init');

const db = getDb();

// Clear assignments from backlog stories
db.run(
  `UPDATE stories 
   SET assigneeId = NULL, 
       iterationId = NULL, 
       startDay = NULL, 
       endDay = NULL, 
       startDate = NULL, 
       endDate = NULL,
       assigneeLocked = 0
   WHERE status = 'backlog' OR status = 'completed'`,
  [],
  function(err) {
    if (err) {
      console.error('Error clearing backlog/completed story assignments:', err);
    } else {
      console.log(`✓ Cleared assignments for ${this.changes} backlog/completed stories.`);
      console.log('Backlog and completed stories are now properly unassigned.');
    }
    
    // List remaining backlog stories
    db.all(
      `SELECT id, name, status, priority FROM stories WHERE status = 'backlog' OR status = 'completed'`,
      [],
      (err, rows) => {
        if (err) {
          console.error('Error fetching backlog stories:', err);
        } else {
          console.log(`\nFound ${rows.length} backlog/completed stories:`);
          rows.forEach(row => {
            console.log(`  - ${row.name} (${row.status}, P${row.priority})`);
          });
        }
        process.exit(0);
      }
    );
  }
);

