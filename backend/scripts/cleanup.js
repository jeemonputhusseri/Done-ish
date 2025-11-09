const { getDb, initDatabase } = require('../database/init');

function cleanupDatabase() {
  const db = getDb();
  
  console.log('Starting database cleanup...');
  
  db.serialize(() => {
    // Delete all data in reverse order of dependencies
    db.run('DELETE FROM capacitySnapshots', (err) => {
      if (err) console.error('Error deleting capacitySnapshots:', err);
      else console.log('Cleaned capacitySnapshots');
    });
    
    db.run('DELETE FROM storyDependencies', (err) => {
      if (err) console.error('Error deleting storyDependencies:', err);
      else console.log('Cleaned storyDependencies');
    });
    
    db.run('DELETE FROM bugs', (err) => {
      if (err) console.error('Error deleting bugs:', err);
      else console.log('Cleaned bugs');
    });
    
    db.run('DELETE FROM stories', (err) => {
      if (err) console.error('Error deleting stories:', err);
      else console.log('Cleaned stories');
    });
    
    db.run('DELETE FROM iterations', (err) => {
      if (err) console.error('Error deleting iterations:', err);
      else console.log('Cleaned iterations');
    });
    
    db.run('DELETE FROM epics', (err) => {
      if (err) console.error('Error deleting epics:', err);
      else console.log('Cleaned epics');
    });
    
    db.run('DELETE FROM pis', (err) => {
      if (err) console.error('Error deleting pis:', err);
      else console.log('Cleaned pis');
    });
    
    db.run('DELETE FROM leaves', (err) => {
      if (err) console.error('Error deleting leaves:', err);
      else console.log('Cleaned leaves');
    });
    
    db.run('DELETE FROM holidays', (err) => {
      if (err) console.error('Error deleting holidays:', err);
      else console.log('Cleaned holidays');
    });
    
    db.run('DELETE FROM employees', (err) => {
      if (err) console.error('Error deleting employees:', err);
      else console.log('Cleaned employees');
    });
    
    // Reset config to defaults
    db.run(`DELETE FROM config`, (err) => {
      if (err) {
        console.error('Error resetting config:', err);
      } else {
        db.run(`INSERT INTO config (key, value) VALUES 
          ('weekendDays', '[0,6]'),
          ('iterationLengthDays', '14'),
          ('defaultDailyCapacity', '8')`, (err) => {
          if (err) console.error('Error resetting config defaults:', err);
          else console.log('Reset config to defaults');
          console.log('\nDatabase cleanup completed!');
          process.exit(0);
        });
      }
    });
  });
}

// Initialize database first, then cleanup
initDatabase();
setTimeout(cleanupDatabase, 1000);

