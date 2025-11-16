const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all holidays
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(db, "SELECT * FROM holidays ORDER BY date");
  res.json(rows);
}));

// Get holiday by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT * FROM holidays WHERE id = ?", [req.params.id]);
  
  if (!row) {
    throw new AppError('Holiday not found', 404, 'NOT_FOUND');
  }
  
  res.json(row);
}));

// Create holiday
router.post('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, date, recurring } = req.body;
  
  if (!name || !date) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  
  await promisifyDbRun(
    db,
    "INSERT INTO holidays (id, name, date, recurring) VALUES (?, ?, ?, ?)",
    [id, name, date, recurring ? 1 : 0]
  );
  
  const row = await promisifyDbGet(db, "SELECT * FROM holidays WHERE id = ?", [id]);
  res.status(201).json(row);
}));

// Update holiday
router.put('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, date, recurring } = req.body;
  
  const result = await promisifyDbRun(
    db,
    `UPDATE holidays 
     SET name = ?, date = ?, recurring = ?
     WHERE id = ?`,
    [name, date, recurring ? 1 : 0, req.params.id]
  );
  
  if (result.changes === 0) {
    throw new AppError('Holiday not found', 404, 'NOT_FOUND');
  }
  
  const row = await promisifyDbGet(db, "SELECT * FROM holidays WHERE id = ?", [req.params.id]);
  res.json(row);
}));

// Delete holiday
router.delete('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = await promisifyDbRun(db, "DELETE FROM holidays WHERE id = ?", [req.params.id]);
  
  if (result.changes === 0) {
    throw new AppError('Holiday not found', 404, 'NOT_FOUND');
  }
  
  res.json({ message: 'Holiday deleted successfully' });
}));

module.exports = router;

