const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const { getCapacityForIteration } = require('../utils/capacityCalculator');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet } = require('../utils/dbHelpers');

// Get team capacity overview for PI
router.get('/pi/:piId/capacity', asyncHandler(async (req, res) => {
  const db = getDb();
  const { piId } = req.params;
  
  // Get all iterations in PI
  const iterations = await promisifyDbAll(db, "SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId]);
  
  // Get all employees
  const employees = await promisifyDbAll(db, "SELECT * FROM employees");
        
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
}));

// Get velocity data
router.get('/velocity', asyncHandler(async (req, res) => {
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
  
  const rows = await promisifyDbAll(db, query, params);
  res.json(rows);
}));

// Get resource allocation heatmap
router.get('/heatmap', asyncHandler(async (req, res) => {
  const db = getDb();
  const { piId } = req.query;
  
  if (!piId) {
    throw new AppError('piId is required', 400, 'VALIDATION_ERROR');
  }
  
  // Get all iterations
  const iterations = await promisifyDbAll(db, "SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [piId]);
  
  // Get all employees
  const employees = await promisifyDbAll(db, "SELECT * FROM employees");
  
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
}));

module.exports = router;

