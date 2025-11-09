const { getDb } = require('../database/init');

const db = getDb();

db.run(
  `UPDATE stories 
   SET assigneeId = NULL, 
       iterationId = NULL, 
       startDay = NULL, 
       endDay = NULL, 
       startDate = NULL, 
       endDate = NULL,
       spansIterations = 0,
       endIterationNumber = NULL
   WHERE status != 'completed'`,
  [],
  function(err) {
    if (err) {
      console.error('Error clearing assignments:', err);
    } else {
      console.log(`Cleared assignments for ${this.changes} stories.`);
      console.log('Stories are now ready for auto-assignment.');
    }
    process.exit(0);
  }
);

