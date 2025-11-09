const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { parseISO, isAfter } = require('date-fns');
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
  
  // Validate dates
  try {
    const start = parseISO(startDate);
    const end = parseISO(endDate);
    
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
      return;
    }
    
    if (!isAfter(end, start)) {
      res.status(400).json({ error: 'End date must be after start date' });
      return;
    }
  } catch (error) {
    res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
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
  
  // Validate dates if provided
  if (startDate && endDate) {
    try {
      const start = parseISO(startDate);
      const end = parseISO(endDate);
      
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
        return;
      }
      
      if (!isAfter(end, start)) {
        res.status(400).json({ error: 'End date must be after start date' });
        return;
      }
      
      // Check if iterations would be outside new date range
      db.all("SELECT * FROM iterations WHERE piId = ?", [req.params.id], (err, iterations) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        
        for (const iter of iterations || []) {
          const iterStart = parseISO(iter.startDate);
          const iterEnd = parseISO(iter.endDate);
          
          if (iterStart < start || iterEnd > end) {
            res.status(400).json({ 
              error: `Cannot update PI dates: Iteration ${iter.iterationNumber} (${iter.startDate} to ${iter.endDate}) would be outside the new PI date range (${startDate} to ${endDate})` 
            });
            return;
          }
        }
        
        // Proceed with update
        updatePI();
      });
      return;
    } catch (error) {
      res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
      return;
    }
  }
  
  function updatePI() {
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
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.json(row);
      });
    }
  );
  }
  
  updatePI();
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

