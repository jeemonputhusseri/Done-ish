const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const { getCapacityForIteration } = require('../utils/capacityCalculator');

// Get team capacity overview for PI
router.get('/pi/:piId/capacity', async (req, res) => {
  try {
    const db = getDb();
    const { piId } = req.params;
    
    // Get all iterations in PI
    db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId], async (err, iterations) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      // Get all employees
      db.all("SELECT * FROM employees", async (err, employees) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        
        const overview = await Promise.all(
          iterations.map(async (iteration) => {
            const iterationData = {
              iteration: {
                id: iteration.id,
                iterationNumber: iteration.iterationNumber,
                startDate: iteration.startDate,
                endDate: iteration.endDate
              },
              employees: []
            };
            
            for (const employee of employees) {
              try {
                const capacity = await getCapacityForIteration(employee.id, iteration.id);
                iterationData.employees.push({
                  employeeId: employee.id,
                  employeeName: employee.name,
                  ...capacity
                });
              } catch (error) {
                // Skip if error calculating
              }
            }
            
            return iterationData;
          })
        );
        
        res.json(overview);
      });
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get velocity data
router.get('/velocity', async (req, res) => {
  try {
    const db = getDb();
    const { employeeId, piId } = req.query;
    
    let query = `
      SELECT 
        i.iterationNumber,
        i.startDate,
        i.endDate,
        COUNT(DISTINCT s.id) as completedStories,
        SUM(s.storyPoints) as completedStoryPoints,
        SUM(s.estimatedHours) as completedHours
      FROM iterations i
      LEFT JOIN stories s ON s.iterationId = i.id AND s.status = 'completed'
      WHERE 1=1
    `;
    const params = [];
    
    if (piId) {
      query += " AND i.piId = ?";
      params.push(piId);
    }
    
    if (employeeId) {
      query += " AND s.assigneeId = ?";
      params.push(employeeId);
    }
    
    query += " GROUP BY i.id ORDER BY i.iterationNumber";
    
    db.all(query, params, (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get resource allocation heatmap
router.get('/heatmap', async (req, res) => {
  try {
    const db = getDb();
    const { piId } = req.query;
    
    if (!piId) {
      res.status(400).json({ error: 'piId is required' });
      return;
    }
    
    // Get all iterations
    db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId], async (err, iterations) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      
      // Get all employees
      db.all("SELECT * FROM employees", async (err, employees) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        
        const heatmap = [];
        
        for (const iteration of iterations) {
          for (const employee of employees) {
            try {
              const capacity = await getCapacityForIteration(employee.id, iteration.id);
              heatmap.push({
                iterationNumber: iteration.iterationNumber,
                iterationId: iteration.id,
                employeeId: employee.id,
                employeeName: employee.name,
                utilization: capacity.utilizationPercentage,
                availableHours: capacity.availableHours,
                allocatedHours: capacity.allocatedHours
              });
            } catch (error) {
              // Skip if error
            }
          }
        }
        
        res.json(heatmap);
      });
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

