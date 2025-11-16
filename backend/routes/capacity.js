const express = require('express');
const router = express.Router();
const { getCapacityForIteration, calculateEmployeeCapacity } = require('../utils/capacityCalculator');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet } = require('../utils/dbHelpers');

// Get capacity for employee in iteration
router.get('/iteration/:iterationId/employee/:employeeId', asyncHandler(async (req, res) => {
  const capacity = await getCapacityForIteration(req.params.employeeId, req.params.iterationId);
  res.json(capacity);
}));

// Get all employees capacity for an iteration
router.get('/iteration/:iterationId', asyncHandler(async (req, res) => {
  const db = getDb();
  const { iterationId } = req.params;
  
  // Get iteration dates
  const iteration = await promisifyDbGet(db, "SELECT * FROM iterations WHERE id = ?", [iterationId]);
  
  if (!iteration) {
    throw new AppError('Iteration not found', 404, 'NOT_FOUND');
  }
  
  // Get all employees
  const employees = await promisifyDbAll(db, "SELECT * FROM employees");
  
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
}));

// Calculate capacity for date range
router.post('/calculate', asyncHandler(async (req, res) => {
  const { employeeId, startDate, endDate } = req.body;
  
  if (!employeeId || !startDate || !endDate) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  const capacity = await calculateEmployeeCapacity(employeeId, startDate, endDate);
  res.json(capacity);
}));

module.exports = router;

