const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');

// Get all employees
router.get('/', (req, res) => {
  const db = getDb();
  db.all("SELECT * FROM employees ORDER BY name", (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get employee by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM employees WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    res.json(row);
  });
});

// Create employee
router.post('/', (req, res) => {
  const db = getDb();
  const { name, email, role, startDate, endDate, dailyCapacity } = req.body;
  
  if (!name || !email || !role || !startDate) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const id = uuidv4();
  const capacity = dailyCapacity || 8;
  
  db.run(
    "INSERT INTO employees (id, name, email, role, startDate, endDate, dailyCapacity) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, name, email, role, startDate, endDate || null, capacity],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM employees WHERE id = ?", [id], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

// Update employee
router.put('/:id', (req, res) => {
  const db = getDb();
  const { name, email, role, startDate, endDate, dailyCapacity } = req.body;
  
  db.run(
    `UPDATE employees 
     SET name = ?, email = ?, role = ?, startDate = ?, endDate = ?, dailyCapacity = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, email, role, startDate, endDate || null, dailyCapacity, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }
      db.get("SELECT * FROM employees WHERE id = ?", [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

// Delete employee
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM employees WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }
    res.json({ message: 'Employee deleted successfully' });
  });
});

module.exports = router;

