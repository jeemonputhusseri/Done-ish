const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all PIs
router.get('/', (req, res) => {
  const db = getDb();
  db.all("SELECT * FROM pis ORDER BY startDate DESC", (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get PI by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM pis WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'PI not found' });
      return;
    }
    res.json(row);
  });
});

// Create PI
router.post('/', (req, res) => {
  const db = getDb();
  const { name, startDate, endDate, objectives, status } = req.body;
  
  if (!name || !startDate || !endDate) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO pis (id, name, startDate, endDate, objectives, status) VALUES (?, ?, ?, ?, ?, ?)",
    [id, name, startDate, endDate, objectives || null, status || 'planned'],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM pis WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update PI
router.put('/:id', (req, res) => {
  const db = getDb();
  const { name, startDate, endDate, objectives, status } = req.body;
  
  db.run(
    `UPDATE pis 
     SET name = ?, startDate = ?, endDate = ?, objectives = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, startDate, endDate, objectives, status, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'PI not found' });
        return;
      }
      db.get("SELECT * FROM pis WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete PI
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM pis WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'PI not found' });
      return;
    }
    res.json({ message: 'PI deleted successfully' });
  });
});

module.exports = router;

