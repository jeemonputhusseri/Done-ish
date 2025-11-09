const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all bugs
router.get('/', (req, res) => {
  const db = getDb();
  const { iterationId, assigneeId, status, severity } = req.query;
  
  let query = "SELECT * FROM bugs WHERE 1=1";
  const params = [];
  
  if (iterationId) {
    query += " AND iterationId = ?";
    params.push(iterationId);
  }
  if (assigneeId) {
    query += " AND assigneeId = ?";
    params.push(assigneeId);
  }
  if (status) {
    query += " AND status = ?";
    params.push(status);
  }
  if (severity) {
    query += " AND severity = ?";
    params.push(severity);
  }
  
  query += " ORDER BY severity, createdAt DESC";
  
  db.all(query, params, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get bug by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM bugs WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Bug not found' });
      return;
    }
    res.json(row);
  });
});

// Create bug
router.post('/', (req, res) => {
  const db = getDb();
  const { description, severity, status, iterationId, assigneeId, taskType, estimatedHours } = req.body;
  
  if (!description) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    `INSERT INTO bugs (id, description, severity, status, iterationId, assigneeId, taskType, estimatedHours) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, description, severity || 'medium', status || 'open', iterationId || null, assigneeId || null, 
     taskType || 'maintenance', estimatedHours || null],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM bugs WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update bug
router.put('/:id', (req, res) => {
  const db = getDb();
  const { description, severity, status, iterationId, assigneeId, taskType, estimatedHours } = req.body;
  
  db.run(
    `UPDATE bugs 
     SET description = ?, severity = ?, status = ?, iterationId = ?, assigneeId = ?, 
         taskType = ?, estimatedHours = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [description, severity, status, iterationId, assigneeId, taskType, estimatedHours, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Bug not found' });
        return;
      }
      db.get("SELECT * FROM bugs WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete bug
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM bugs WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Bug not found' });
      return;
    }
    res.json({ message: 'Bug deleted successfully' });
  });
});

module.exports = router;

