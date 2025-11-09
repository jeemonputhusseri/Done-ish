const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all todos
router.get('/', (req, res) => {
  const db = getDb();
  db.all("SELECT * FROM todos ORDER BY targetDate ASC, createdAt ASC", (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    // Map to ensure consistent format (handle both old and new schema)
    const formattedRows = rows.map(row => ({
      ...row,
      title: row.title || row.text || '',
    }));
    res.json(formattedRows);
  });
});

// Get todo by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM todos WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Todo not found' });
      return;
    }
    res.json(row);
  });
});

// Create todo
router.post('/', (req, res) => {
  const db = getDb();
  const { title, description, targetDate, priority } = req.body;
  
  if (!title) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  
  db.run(
    "INSERT INTO todos (id, title, description, targetDate, priority, completed) VALUES (?, ?, ?, ?, ?, 0)",
    [id, title, description || null, targetDate || null, priority || 3],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM todos WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update todo
router.put('/:id', (req, res) => {
  const db = getDb();
  const { title, description, completed, targetDate, priority } = req.body;
  
  db.run(
    `UPDATE todos 
     SET title = ?, description = ?, completed = ?, targetDate = ?, priority = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [title, description || null, completed ? 1 : 0, targetDate || null, priority || 3, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Todo not found' });
        return;
      }
      db.get("SELECT * FROM todos WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete todo
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM todos WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Todo not found' });
      return;
    }
    res.json({ message: 'Todo deleted successfully' });
  });
});

module.exports = router;
