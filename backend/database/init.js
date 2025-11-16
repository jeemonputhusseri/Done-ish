const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

const dbPath = path.join(__dirname, 'pi_planning.db');

let db = null;

function getDb() {
  if (!db) {
    db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        logger.error('Error opening database:', err);
      } else {
        logger.info('Connected to SQLite database');
        // Enable foreign key constraints
        db.run('PRAGMA foreign_keys = ON', (err) => {
          if (err) {
            logger.error('Error enabling foreign keys:', err);
          } else {
            logger.info('Foreign key constraints enabled');
          }
        });
      }
    });
  }
  return db;
}

function initDatabase() {
  const database = getDb();
  
  database.serialize(() => {
    // Employees table
    database.run(`CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL,
      startDate TEXT NOT NULL,
      endDate TEXT,
      dailyCapacity REAL DEFAULT 8,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    // Configuration table
    database.run(`CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`);

    // Insert default configuration
    database.run(`INSERT OR IGNORE INTO config (key, value) VALUES 
      ('weekendDays', '[0,6]'),
      ('iterationLengthDays', '14'),
      ('defaultDailyCapacity', '8')`);

    // Holidays table
    database.run(`CREATE TABLE IF NOT EXISTS holidays (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      date TEXT NOT NULL,
      recurring INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    // Leaves table
    database.run(`CREATE TABLE IF NOT EXISTS leaves (
      id TEXT PRIMARY KEY,
      employeeId TEXT NOT NULL,
      startDate TEXT NOT NULL,
      endDate TEXT NOT NULL,
      type TEXT NOT NULL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employeeId) REFERENCES employees(id) ON DELETE CASCADE
    )`);

    // PIs table
    database.run(`CREATE TABLE IF NOT EXISTS pis (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      startDate TEXT NOT NULL,
      endDate TEXT NOT NULL,
      objectives TEXT,
      status TEXT DEFAULT 'planned',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    // Iterations table
    database.run(`CREATE TABLE IF NOT EXISTS iterations (
      id TEXT PRIMARY KEY,
      piId TEXT NOT NULL,
      iterationNumber INTEGER NOT NULL,
      startDate TEXT NOT NULL,
      endDate TEXT NOT NULL,
      goal TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (piId) REFERENCES pis(id) ON DELETE CASCADE
    )`, (err) => {
      if (err) logger.error('Error creating iterations table:', err);
    });

    // Epics table
    database.run(`CREATE TABLE IF NOT EXISTS epics (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      priority INTEGER DEFAULT 3,
      startDate TEXT,
      endDate TEXT,
      status TEXT DEFAULT 'planned',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    // Stories table
    database.run(`CREATE TABLE IF NOT EXISTS stories (
      id TEXT PRIMARY KEY,
      epicId TEXT,
      name TEXT NOT NULL,
      description TEXT,
      storyPoints INTEGER,
      priority INTEGER DEFAULT 3,
      status TEXT DEFAULT 'backlog',
      assigneeId TEXT,
      iterationId TEXT,
      taskType TEXT DEFAULT 'development',
      estimatedHours REAL,
      assigneeLocked INTEGER DEFAULT 0,
      startDate TEXT,
      endDate TEXT,
      startDay INTEGER,
      endDay INTEGER,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (epicId) REFERENCES epics(id) ON DELETE SET NULL,
      FOREIGN KEY (assigneeId) REFERENCES employees(id) ON DELETE SET NULL,
      FOREIGN KEY (iterationId) REFERENCES iterations(id) ON DELETE SET NULL
    )`, (err) => {
      if (err) {
        logger.error('Error creating stories table:', err);
      } else {
        // Add missing columns if they don't exist (migration)
        database.all("PRAGMA table_info(stories)", (infoErr, columns) => {
          if (!infoErr) {
            const columnNames = columns.map(col => col.name);
            
            if (!columnNames.includes('assigneeLocked')) {
              database.run(`ALTER TABLE stories ADD COLUMN assigneeLocked INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding assigneeLocked column:', alterErr);
                } else {
                  logger.info('Successfully added assigneeLocked column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('startDate')) {
              database.run(`ALTER TABLE stories ADD COLUMN startDate TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding startDate column:', alterErr);
                } else {
                  logger.info('Successfully added startDate column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('endDate')) {
              database.run(`ALTER TABLE stories ADD COLUMN endDate TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding endDate column:', alterErr);
                } else {
                  logger.info('Successfully added endDate column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('startDay')) {
              database.run(`ALTER TABLE stories ADD COLUMN startDay INTEGER`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding startDay column:', alterErr);
                } else {
                  logger.info('Successfully added startDay column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('endDay')) {
              database.run(`ALTER TABLE stories ADD COLUMN endDay INTEGER`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding endDay column:', alterErr);
                } else {
                  logger.info('Successfully added endDay column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('spansIterations')) {
              database.run(`ALTER TABLE stories ADD COLUMN spansIterations INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding spansIterations column:', alterErr);
                } else {
                  logger.info('Successfully added spansIterations column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('endIterationNumber')) {
              database.run(`ALTER TABLE stories ADD COLUMN endIterationNumber INTEGER`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding endIterationNumber column:', alterErr);
                } else {
                  logger.info('Successfully added endIterationNumber column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('plannedStartDate')) {
              database.run(`ALTER TABLE stories ADD COLUMN plannedStartDate TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding plannedStartDate column:', alterErr);
                } else {
                  logger.info('Successfully added plannedStartDate column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('iterationLocked')) {
              database.run(`ALTER TABLE stories ADD COLUMN iterationLocked INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding iterationLocked column:', alterErr);
                } else {
                  logger.info('Successfully added iterationLocked column to stories table');
                }
              });
            }
            
            // Task readiness fields
            if (!columnNames.includes('figmaReady')) {
              database.run(`ALTER TABLE stories ADD COLUMN figmaReady INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding figmaReady column:', alterErr);
                } else {
                  logger.info('Successfully added figmaReady column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('groomingComplete')) {
              database.run(`ALTER TABLE stories ADD COLUMN groomingComplete INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding groomingComplete column:', alterErr);
                } else {
                  logger.info('Successfully added groomingComplete column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('solutioningComplete')) {
              database.run(`ALTER TABLE stories ADD COLUMN solutioningComplete INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding solutioningComplete column:', alterErr);
                } else {
                  logger.info('Successfully added solutioningComplete column to stories table');
                }
              });
            }
            
            // Translation tracking
            if (!columnNames.includes('needsTranslation')) {
              database.run(`ALTER TABLE stories ADD COLUMN needsTranslation INTEGER DEFAULT 0`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding needsTranslation column:', alterErr);
                } else {
                  logger.info('Successfully added needsTranslation column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('translationRequestDate')) {
              database.run(`ALTER TABLE stories ADD COLUMN translationRequestDate TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding translationRequestDate column:', alterErr);
                } else {
                  logger.info('Successfully added translationRequestDate column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('translationExpectedDate')) {
              database.run(`ALTER TABLE stories ADD COLUMN translationExpectedDate TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding translationExpectedDate column:', alterErr);
                } else {
                  logger.info('Successfully added translationExpectedDate column to stories table');
                }
              });
            }
            
            if (!columnNames.includes('translationReceivedDate')) {
              database.run(`ALTER TABLE stories ADD COLUMN translationReceivedDate TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding translationReceivedDate column:', alterErr);
                } else {
                  logger.info('Successfully added translationReceivedDate column to stories table');
                }
              });
            }
            if (!columnNames.includes('keywords')) {
              database.run(`ALTER TABLE stories ADD COLUMN keywords TEXT`, (alterErr) => {
                if (alterErr) {
                  logger.error('Error adding keywords column:', alterErr);
                } else {
                  logger.info('Successfully added keywords column to stories table');
                }
              });
            }
          }
        });
      }
    });

    // Add keywords column to epics if it doesn't exist
    database.all("PRAGMA table_info(epics)", (infoErr, columns) => {
      if (!infoErr) {
        const columnNames = columns.map(col => col.name);
        if (!columnNames.includes('keywords')) {
          database.run(`ALTER TABLE epics ADD COLUMN keywords TEXT`, (alterErr) => {
            if (alterErr) {
              logger.error('Error adding keywords column to epics:', alterErr);
            } else {
              logger.info('Successfully added keywords column to epics table');
            }
          });
        }
      }
    });

    // Bugs table
    database.run(`CREATE TABLE IF NOT EXISTS bugs (
      id TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      severity TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'open',
      iterationId TEXT,
      assigneeId TEXT,
      taskType TEXT DEFAULT 'maintenance',
      estimatedHours REAL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (iterationId) REFERENCES iterations(id) ON DELETE SET NULL,
      FOREIGN KEY (assigneeId) REFERENCES employees(id) ON DELETE SET NULL
    )`);

    // Story dependencies table (story depends on another story)
    database.run(`CREATE TABLE IF NOT EXISTS storyDependencies (
      id TEXT PRIMARY KEY,
      storyId TEXT NOT NULL,
      dependsOnStoryId TEXT NOT NULL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (storyId) REFERENCES stories(id) ON DELETE CASCADE,
      FOREIGN KEY (dependsOnStoryId) REFERENCES stories(id) ON DELETE CASCADE,
      UNIQUE(storyId, dependsOnStoryId)
    )`);

    // Epic dependencies table (epic depends on another epic)
    database.run(`CREATE TABLE IF NOT EXISTS epicDependencies (
      id TEXT PRIMARY KEY,
      epicId TEXT NOT NULL,
      dependsOnEpicId TEXT NOT NULL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (epicId) REFERENCES epics(id) ON DELETE CASCADE,
      FOREIGN KEY (dependsOnEpicId) REFERENCES epics(id) ON DELETE CASCADE,
      UNIQUE(epicId, dependsOnEpicId)
    )`);

    // Story-to-epic dependencies (story depends on epic completion)
    database.run(`CREATE TABLE IF NOT EXISTS storyEpicDependencies (
      id TEXT PRIMARY KEY,
      storyId TEXT NOT NULL,
      dependsOnEpicId TEXT NOT NULL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (storyId) REFERENCES stories(id) ON DELETE CASCADE,
      FOREIGN KEY (dependsOnEpicId) REFERENCES epics(id) ON DELETE CASCADE,
      UNIQUE(storyId, dependsOnEpicId)
    )`);

    // Capacity snapshots for historical tracking
    database.run(`CREATE TABLE IF NOT EXISTS capacitySnapshots (
      id TEXT PRIMARY KEY,
      employeeId TEXT NOT NULL,
      iterationId TEXT NOT NULL,
      allocatedHours REAL DEFAULT 0,
      availableHours REAL NOT NULL,
      snapshotDate TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employeeId) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (iterationId) REFERENCES iterations(id) ON DELETE CASCADE
    )`);

    // Todos/Notes table
    database.run(`CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      completed INTEGER DEFAULT 0,
      targetDate TEXT,
      priority INTEGER DEFAULT 3,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    // Story notes/comments table
    database.run(`CREATE TABLE IF NOT EXISTS storyNotes (
      id TEXT PRIMARY KEY,
      storyId TEXT NOT NULL,
      note TEXT NOT NULL,
      authorId TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (storyId) REFERENCES stories(id) ON DELETE CASCADE,
      FOREIGN KEY (authorId) REFERENCES employees(id) ON DELETE SET NULL
    )`);

    // Story activity history table
    database.run(`CREATE TABLE IF NOT EXISTS storyActivityHistory (
      id TEXT PRIMARY KEY,
      storyId TEXT NOT NULL,
      action TEXT NOT NULL,
      fieldName TEXT,
      oldValue TEXT,
      newValue TEXT,
      userId TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (storyId) REFERENCES stories(id) ON DELETE CASCADE,
      FOREIGN KEY (userId) REFERENCES employees(id) ON DELETE SET NULL
    )`);

    logger.info('Database initialized successfully');
  });
}

module.exports = { getDb, initDatabase };

