const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all todos
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(db, "SELECT * FROM todos ORDER BY targetDate ASC, createdAt ASC");
  
  // Map to ensure consistent format (handle both old and new schema)
  const formattedRows = rows.map(row => ({
    ...row,
    title: row.title || row.text || '',
  }));
  res.json(formattedRows);
}));

// Get todo by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT * FROM todos WHERE id = ?", [req.params.id]);
  
  if (!row) {
    throw new AppError('Todo not found', 404, 'NOT_FOUND');
  }
  
  res.json(row);
}));

// Create todo
router.post('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { title, description, targetDate, priority } = req.body;
  
  if (!title) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  
  await promisifyDbRun(
    db,
    "INSERT INTO todos (id, title, description, targetDate, priority, completed) VALUES (?, ?, ?, ?, ?, 0)",
    [id, title, description || null, targetDate || null, priority || 3]
  );
  
  const row = await promisifyDbGet(db, "SELECT * FROM todos WHERE id = ?", [id]);
  res.status(201).json(row);
}));

// Update todo
router.put('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const { title, description, completed, targetDate, priority } = req.body;
  
  const result = await promisifyDbRun(
    db,
    `UPDATE todos 
     SET title = ?, description = ?, completed = ?, targetDate = ?, priority = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [title, description || null, completed ? 1 : 0, targetDate || null, priority || 3, req.params.id]
  );
  
  if (result.changes === 0) {
    throw new AppError('Todo not found', 404, 'NOT_FOUND');
  }
  
  const row = await promisifyDbGet(db, "SELECT * FROM todos WHERE id = ?", [req.params.id]);
  res.json(row);
}));

// Delete todo
router.delete('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = await promisifyDbRun(db, "DELETE FROM todos WHERE id = ?", [req.params.id]);
  
  if (result.changes === 0) {
    throw new AppError('Todo not found', 404, 'NOT_FOUND');
  }
  
  res.json({ message: 'Todo deleted successfully' });
}));

module.exports = router;
