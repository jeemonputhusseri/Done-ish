const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all epics
router.get('/', (req, res) => {
  const db = getDb();
  db.all("SELECT * FROM epics ORDER BY priority, name", (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get epic by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM epics WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Epic not found' });
      return;
    }
    res.json(row);
  });
});

// Create epic
router.post('/', (req, res) => {
  const db = getDb();
  const { name, description, priority, startDate, endDate, status, keywords } = req.body;
  
  if (!name) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO epics (id, name, description, priority, startDate, endDate, status, keywords) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [id, name, description || null, priority || 3, startDate || null, endDate || null, status || 'planned', keywords || null],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM epics WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update epic
router.put('/:id', (req, res) => {
  const db = getDb();
  const { name, description, priority, startDate, endDate, status, keywords } = req.body;
  
  db.run(
    `UPDATE epics 
     SET name = ?, description = ?, priority = ?, startDate = ?, endDate = ?, status = ?, keywords = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, description, priority, startDate, endDate, status, keywords !== undefined ? keywords : null, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Epic not found' });
        return;
      }
      db.get("SELECT * FROM epics WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete epic
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM epics WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Epic not found' });
      return;
    }
    res.json({ message: 'Epic deleted successfully' });
  });
});

// Add epic dependency (epic depends on another epic)
router.post('/:id/dependencies', (req, res) => {
  const db = getDb();
  const { dependsOnEpicId } = req.body;
  
  if (!dependsOnEpicId) {
    res.status(400).json({ error: 'Missing dependsOnEpicId' });
    return;
  }
  
  // Prevent circular dependencies
  if (req.params.id === dependsOnEpicId) {
    res.status(400).json({ error: 'Cannot depend on itself' });
    return;
  }
  
  // Check for circular dependency chain
  db.all(
    `WITH RECURSIVE dep_chain AS (
      SELECT dependsOnEpicId FROM epicDependencies WHERE epicId = ?
      UNION ALL
      SELECT ed.dependsOnEpicId FROM epicDependencies ed
      INNER JOIN dep_chain dc ON ed.epicId = dc.dependsOnEpicId
    )
    SELECT 1 FROM dep_chain WHERE dependsOnEpicId = ?`,
    [dependsOnEpicId, req.params.id],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      if (rows && rows.length > 0) {
        res.status(400).json({ error: 'Circular dependency detected' });
        return;
      }
      
      const id = uuidv4();
      
      db.run(
        "INSERT INTO epicDependencies (id, epicId, dependsOnEpicId) VALUES (?, ?, ?)",
        [id, req.params.id, dependsOnEpicId],
        function(err2) {
          if (err2) {
            if (err2.message.includes('UNIQUE')) {
              res.status(400).json({ error: 'Dependency already exists' });
            } else {
              res.status(500).json({ error: err2.message });
            }
            return;
          }
          res.status(201).json({ message: 'Epic dependency added' });
        }
      );
    }
  );
});

// Get epic dependencies (epics this epic depends on)
router.get('/:id/dependencies', (req, res) => {
  const db = getDb();
  db.all(
    `SELECT e.* FROM epics e 
     INNER JOIN epicDependencies ed ON e.id = ed.dependsOnEpicId 
     WHERE ed.epicId = ?`,
    [req.params.id],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows || []);
    }
  );
});

// Remove epic dependency
router.delete('/:id/dependencies/:dependencyId', (req, res) => {
  const db = getDb();
  const { dependencyId } = req.params;
  
  db.run(
    "DELETE FROM epicDependencies WHERE epicId = ? AND dependsOnEpicId = ?",
    [req.params.id, dependencyId],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ message: 'Dependency removed' });
    }
  );
});

module.exports = router;

