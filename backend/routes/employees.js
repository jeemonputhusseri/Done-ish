const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all employees
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(db, "SELECT * FROM employees ORDER BY name");
  res.json(rows);
}));

// Get employee by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT * FROM employees WHERE id = ?", [req.params.id]);
  
  if (!row) {
    throw new AppError('Employee not found', 404, 'NOT_FOUND');
  }
  
  res.json(row);
}));

// Create employee
router.post('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, email, role, startDate, endDate, dailyCapacity } = req.body;
  
  if (!name || !email || !role || !startDate) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  const capacity = dailyCapacity || 8;
  
  await promisifyDbRun(
    db,
    "INSERT INTO employees (id, name, email, role, startDate, endDate, dailyCapacity) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, name, email, role, startDate, endDate || null, capacity]
  );
  
  const row = await promisifyDbGet(db, "SELECT * FROM employees WHERE id = ?", [id]);
  res.status(201).json(row);
}));

// Update employee
router.put('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, email, role, startDate, endDate, dailyCapacity } = req.body;
  
  const result = await promisifyDbRun(
    db,
    `UPDATE employees 
     SET name = ?, email = ?, role = ?, startDate = ?, endDate = ?, dailyCapacity = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, email, role, startDate, endDate || null, dailyCapacity, req.params.id]
  );
  
  if (result.changes === 0) {
    throw new AppError('Employee not found', 404, 'NOT_FOUND');
  }
  
  const row = await promisifyDbGet(db, "SELECT * FROM employees WHERE id = ?", [req.params.id]);
  res.json(row);
}));

// Delete employee
router.delete('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = await promisifyDbRun(db, "DELETE FROM employees WHERE id = ?", [req.params.id]);
  
  if (result.changes === 0) {
    throw new AppError('Employee not found', 404, 'NOT_FOUND');
  }
  
  res.json({ message: 'Employee deleted successfully' });
}));

module.exports = router;

