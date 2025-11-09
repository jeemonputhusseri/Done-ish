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
  const { name, description, priority, startDate, endDate, status } = req.body;
  
  if (!name) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO epics (id, name, description, priority, startDate, endDate, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, name, description || null, priority || 3, startDate || null, endDate || null, status || 'planned'],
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
  const { name, description, priority, startDate, endDate, status } = req.body;
  
  db.run(
    `UPDATE epics 
     SET name = ?, description = ?, priority = ?, startDate = ?, endDate = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, description, priority, startDate, endDate, status, req.params.id],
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

module.exports = router;

