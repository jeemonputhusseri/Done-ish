const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all leaves
router.get('/', (req, res) => {
  const db = getDb();
  const { employeeId, startDate, endDate } = req.query;
  
  let query = "SELECT * FROM leaves WHERE 1=1";
  const params = [];
  
  if (employeeId) {
    query += " AND employeeId = ?";
    params.push(employeeId);
  }
  if (startDate) {
    query += " AND startDate <= ?";
    params.push(endDate || startDate);
  }
  if (endDate) {
    query += " AND endDate >= ?";
    params.push(startDate || endDate);
  }
  
  query += " ORDER BY startDate";
  
  db.all(query, params, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get leave by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM leaves WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Leave not found' });
      return;
    }
    res.json(row);
  });
});

// Create leave
router.post('/', (req, res) => {
  const db = getDb();
  const { employeeId, startDate, endDate, type } = req.body;
  
  if (!employeeId || !startDate || !endDate || !type) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO leaves (id, employeeId, startDate, endDate, type) VALUES (?, ?, ?, ?, ?)",
    [id, employeeId, startDate, endDate, type],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM leaves WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update leave
router.put('/:id', (req, res) => {
  const db = getDb();
  const { employeeId, startDate, endDate, type } = req.body;
  
  db.run(
    `UPDATE leaves 
     SET employeeId = ?, startDate = ?, endDate = ?, type = ?
     WHERE id = ?`,
    [employeeId, startDate, endDate, type, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Leave not found' });
        return;
      }
      db.get("SELECT * FROM leaves WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete leave
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM leaves WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Leave not found' });
      return;
    }
    res.json({ message: 'Leave deleted successfully' });
  });
});

module.exports = router;

