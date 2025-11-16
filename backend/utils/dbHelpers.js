/**
 * Helper functions for database operations with Promise support
 */

/**
 * Promisify database query operations
 */
function promisifyDbOperation(operation, ...args) {
  return new Promise((resolve, reject) => {
    operation(...args, (err, result) => {
      if (err) {
        reject(err);
      } else {
        resolve(result);
      }
    });
  });
}

/**
 * Promisify db.run (for INSERT, UPDATE, DELETE)
 * Returns the context object with changes property
 */
function promisifyDbRun(db, query, params) {
  return new Promise((resolve, reject) => {
    db.run(query, params, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this); // 'this' contains lastID and changes
      }
    });
  });
}

/**
 * Promisify db.get (for single row)
 */
function promisifyDbGet(db, query, params) {
  return new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

/**
 * Promisify db.all (for multiple rows)
 */
function promisifyDbAll(db, query, params) {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });
}

module.exports = {
  promisifyDbRun,
  promisifyDbGet,
  promisifyDbAll,
};

