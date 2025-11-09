const express = require('express');
const router = express.Router();
const { getCapacityForIteration, calculateEmployeeCapacity } = require('../utils/capacityCalculator');
const { getDb } = require('../database/init');

// Get capacity for employee in iteration
router.get('/iteration/:iterationId/employee/:employeeId', async (req, res) => {
  try {
    const capacity = await getCapacityForIteration(req.params.employeeId, req.params.iterationId);
    res.json(capacity);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all employees capacity for an iteration
router.get('/iteration/:iterationId', async (req, res) => {
  try {
    const db = getDb();
    const { iterationId } = req.params;
    
    // Get iteration dates
    db.get("SELECT * FROM iterations WHERE id = ?", [iterationId], async (err, iteration) => {
      if (err || !iteration) {
        res.status(404).json({ error: 'Iteration not found' });
        return;
      }
      
      // Get all employees
      db.all("SELECT * FROM employees", async (err, employees) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        
        const capacities = await Promise.all(
          employees.map(async (employee) => {
            try {
              const capacity = await getCapacityForIteration(employee.id, iterationId);
              return {
                employee: {
                  id: employee.id,
                  name: employee.name,
                  email: employee.email,
                  role: employee.role
                },
                ...capacity
              };
            } catch (error) {
              return {
                employee: {
                  id: employee.id,
                  name: employee.name,
                  email: employee.email,
                  role: employee.role
                },
                error: error.message
              };
            }
          })
        );
        
        res.json(capacities);
      });
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Calculate capacity for date range
router.post('/calculate', async (req, res) => {
  try {
    const { employeeId, startDate, endDate } = req.body;
    
    if (!employeeId || !startDate || !endDate) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    
    const capacity = await calculateEmployeeCapacity(employeeId, startDate, endDate);
    res.json(capacity);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

