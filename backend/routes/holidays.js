const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all holidays
router.get('/', (req, res) => {
  const db = getDb();
  db.all("SELECT * FROM holidays ORDER BY date", (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get holiday by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM holidays WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Holiday not found' });
      return;
    }
    res.json(row);
  });
});

// Create holiday
router.post('/', (req, res) => {
  const db = getDb();
  const { name, date, recurring } = req.body;
  
  if (!name || !date) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO holidays (id, name, date, recurring) VALUES (?, ?, ?, ?)",
    [id, name, date, recurring ? 1 : 0],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM holidays WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update holiday
router.put('/:id', (req, res) => {
  const db = getDb();
  const { name, date, recurring } = req.body;
  
  db.run(
    `UPDATE holidays 
     SET name = ?, date = ?, recurring = ?
     WHERE id = ?`,
    [name, date, recurring ? 1 : 0, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Holiday not found' });
        return;
      }
      db.get("SELECT * FROM holidays WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete holiday
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM holidays WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Holiday not found' });
      return;
    }
    res.json({ message: 'Holiday deleted successfully' });
  });
});

module.exports = router;

