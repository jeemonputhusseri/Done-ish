const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all bugs
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { iterationId, assigneeId, status, severity } = req.query;
  
  let query = "SELECT * FROM bugs WHERE 1=1";
  const params = [];
  
  if (iterationId) {
    query += " AND iterationId = ?";
    params.push(iterationId);
  }
  if (assigneeId) {
    query += " AND assigneeId = ?";
    params.push(assigneeId);
  }
  if (status) {
    query += " AND status = ?";
    params.push(status);
  }
  if (severity) {
    query += " AND severity = ?";
    params.push(severity);
  }
  
  query += " ORDER BY severity, createdAt DESC";
  
  const rows = await promisifyDbAll(db, query, params);
  res.json(rows);
}));

// Get bug by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT * FROM bugs WHERE id = ?", [req.params.id]);
  
  if (!row) {
    throw new AppError('Bug not found', 404, 'NOT_FOUND');
  }
  
  res.json(row);
}));

// Create bug
router.post('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { description, severity, status, iterationId, assigneeId, taskType, estimatedHours } = req.body;
  
  if (!description) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  
  await promisifyDbRun(
    db,
    `INSERT INTO bugs (id, description, severity, status, iterationId, assigneeId, taskType, estimatedHours) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, description, severity || 'medium', status || 'open', iterationId || null, assigneeId || null, 
     taskType || 'maintenance', estimatedHours || null]
  );
  
  const row = await promisifyDbGet(db, "SELECT * FROM bugs WHERE id = ?", [id]);
  res.status(201).json(row);
}));

// Update bug
router.put('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const { description, severity, status, iterationId, assigneeId, taskType, estimatedHours } = req.body;
  
  const result = await promisifyDbRun(
    db,
    `UPDATE bugs 
     SET description = ?, severity = ?, status = ?, iterationId = ?, assigneeId = ?, 
         taskType = ?, estimatedHours = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [description, severity, status, iterationId, assigneeId, taskType, estimatedHours, req.params.id]
  );
  
  if (result.changes === 0) {
    throw new AppError('Bug not found', 404, 'NOT_FOUND');
  }
  
  const row = await promisifyDbGet(db, "SELECT * FROM bugs WHERE id = ?", [req.params.id]);
  res.json(row);
}));

// Delete bug
router.delete('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = await promisifyDbRun(db, "DELETE FROM bugs WHERE id = ?", [req.params.id]);
  
  if (result.changes === 0) {
    throw new AppError('Bug not found', 404, 'NOT_FOUND');
  }
  
  res.json({ message: 'Bug deleted successfully' });
}));

module.exports = router;

