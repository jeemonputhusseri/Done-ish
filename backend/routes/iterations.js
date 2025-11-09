const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { format, parseISO, addDays, isAfter, isBefore } = require('date-fns');

// Get all iterations
router.get('/', (req, res) => {
  const db = getDb();
  const piId = req.query.piId;
  
  let query = "SELECT * FROM iterations";
  let params = [];
  
  if (piId) {
    query += " WHERE piId = ?";
    params.push(piId);
  }
  
  query += " ORDER BY iterationNumber";
  
  db.all(query, params, (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

// Get iteration by ID
router.get('/:id', (req, res) => {
  const db = getDb();
  db.get("SELECT * FROM iterations WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Iteration not found' });
      return;
    }
    res.json(row);
  });
});

// Create iteration
router.post('/', (req, res) => {
  const db = getDb();
  const { piId, iterationNumber, startDate, endDate, goal } = req.body;
  
  if (!piId || !iterationNumber || !startDate || !endDate) {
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
    
    // Validate iteration is within PI date range
    db.get("SELECT * FROM pis WHERE id = ?", [piId], (err, pi) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (!pi) {
        res.status(404).json({ error: 'PI not found' });
        return;
      }
      
      const piStart = parseISO(pi.startDate);
      const piEnd = parseISO(pi.endDate);
      
      if (isBefore(start, piStart) || isAfter(end, piEnd)) {
        res.status(400).json({ 
          error: `Iteration dates (${startDate} to ${endDate}) must be within PI date range (${pi.startDate} to ${pi.endDate})` 
        });
        return;
      }
      
      // Check for duplicate iteration number
      db.get("SELECT * FROM iterations WHERE piId = ? AND iterationNumber = ?", [piId, iterationNumber], (err, existing) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        if (existing) {
          res.status(400).json({ error: `Iteration ${iterationNumber} already exists for this PI` });
          return;
        }
        
        createIteration();
      });
    });
    return;
  } catch (error) {
    res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    return;
  }
  
  function createIteration() {
    const id = uuidv4();
  
  db.run(
    "INSERT INTO iterations (id, piId, iterationNumber, startDate, endDate, goal) VALUES (?, ?, ?, ?, ?, ?)",
    [id, piId, iterationNumber, startDate, endDate, goal || null],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      db.get("SELECT * FROM iterations WHERE id = ?", [id], (err, row) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.status(201).json(row);
      });
    }
  );
  }
});

// Auto-generate iterations for a PI
router.post('/generate/:piId', (req, res) => {
  const db = getDb();
  const { piId } = req.params;
  const { numberOfIterations = 5 } = req.body;
  
  db.get("SELECT * FROM pis WHERE id = ?", [piId], (err, pi) => {
    if (err || !pi) {
      res.status(404).json({ error: 'PI not found' });
      return;
    }
    
    const piStart = parseISO(pi.startDate);
    const piEnd = parseISO(pi.endDate);
    const iterations = [];
    
    // Calculate total days in PI
    const totalDays = Math.ceil((piEnd - piStart) / (1000 * 60 * 60 * 24)) + 1;
    const daysPerIteration = Math.floor(totalDays / numberOfIterations);
    const remainderDays = totalDays % numberOfIterations;
    
    let currentStart = piStart;
    
    for (let i = 1; i <= numberOfIterations; i++) {
      // Add extra day to first 'remainderDays' iterations to distribute evenly
      const iterationDays = daysPerIteration + (i <= remainderDays ? 1 : 0);
      const currentEnd = addDays(currentStart, iterationDays - 1);
      
      // Ensure last iteration ends exactly on PI end date
      const actualEnd = i === numberOfIterations ? piEnd : currentEnd;
      
      iterations.push({
        id: uuidv4(),
        piId,
        iterationNumber: i,
        startDate: format(currentStart, 'yyyy-MM-dd'),
        endDate: format(actualEnd, 'yyyy-MM-dd'),
        goal: null
      });
      
      currentStart = addDays(actualEnd, 1);
    }
    
    // Insert all iterations
    const stmt = db.prepare("INSERT INTO iterations (id, piId, iterationNumber, startDate, endDate, goal) VALUES (?, ?, ?, ?, ?, ?)");
    iterations.forEach(iter => {
      stmt.run([iter.id, iter.piId, iter.iterationNumber, iter.startDate, iter.endDate, iter.goal]);
    });
    stmt.finalize((err) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ message: `Generated ${iterations.length} iterations`, iterations });
    });
  });
});

// Update iteration
router.put('/:id', (req, res) => {
  const db = getDb();
  const { iterationNumber, startDate, endDate, goal } = req.body;
  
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
      
      // Get iteration to check PI
      db.get("SELECT * FROM iterations WHERE id = ?", [req.params.id], (err, iteration) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        if (!iteration) {
          res.status(404).json({ error: 'Iteration not found' });
          return;
        }
        
        // Validate iteration is within PI date range
        db.get("SELECT * FROM pis WHERE id = ?", [iteration.piId], (err, pi) => {
          if (err) {
            res.status(500).json({ error: err.message });
            return;
          }
          if (!pi) {
            res.status(404).json({ error: 'PI not found' });
            return;
          }
          
          const piStart = parseISO(pi.startDate);
          const piEnd = parseISO(pi.endDate);
          
          if (isBefore(start, piStart) || isAfter(end, piEnd)) {
            res.status(400).json({ 
              error: `Iteration dates (${startDate} to ${endDate}) must be within PI date range (${pi.startDate} to ${pi.endDate})` 
            });
            return;
          }
          
          // Check for duplicate iteration number if changed
          if (iterationNumber && iterationNumber !== iteration.iterationNumber) {
            db.get("SELECT * FROM iterations WHERE piId = ? AND iterationNumber = ? AND id != ?", 
              [iteration.piId, iterationNumber, req.params.id], (err, existing) => {
              if (err) {
                res.status(500).json({ error: err.message });
                return;
              }
              if (existing) {
                res.status(400).json({ error: `Iteration ${iterationNumber} already exists for this PI` });
                return;
              }
              
              updateIteration();
            });
            return;
          }
          
          updateIteration();
        });
      });
      return;
    } catch (error) {
      res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
      return;
    }
  }
  
  function updateIteration() {
    db.run(
    `UPDATE iterations 
     SET iterationNumber = ?, startDate = ?, endDate = ?, goal = ?
     WHERE id = ?`,
    [iterationNumber, startDate, endDate, goal, req.params.id],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: 'Iteration not found' });
        return;
      }
      db.get("SELECT * FROM iterations WHERE id = ?", [req.params.id], (err, row) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.json(row);
      });
    }
  );
  }
  
  if (startDate && endDate) {
    // Validation already done above, updateIteration will be called
  } else {
    updateIteration();
  }
});

// Delete iteration
router.delete('/:id', (req, res) => {
  const db = getDb();
  db.run("DELETE FROM iterations WHERE id = ?", [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      res.status(404).json({ error: 'Iteration not found' });
      return;
    }
    res.json({ message: 'Iteration deleted successfully' });
  });
});

module.exports = router;

