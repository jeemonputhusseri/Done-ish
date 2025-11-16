const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all epics
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(db, "SELECT * FROM epics ORDER BY priority, name");
  res.json(rows);
}));

// Get epic by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT * FROM epics WHERE id = ?", [req.params.id]);
  
  if (!row) {
    throw new AppError('Epic not found', 404, 'NOT_FOUND');
  }
  
  res.json(row);
}));

// Create epic
router.post('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, description, priority, startDate, endDate, status, keywords } = req.body;
  
  if (!name) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  
  await promisifyDbRun(
    db,
    "INSERT INTO epics (id, name, description, priority, startDate, endDate, status, keywords) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [id, name, description || null, priority || 3, startDate || null, endDate || null, status || 'planned', keywords || null]
  );
  
  const row = await promisifyDbGet(db, "SELECT * FROM epics WHERE id = ?", [id]);
  res.status(201).json(row);
}));

// Update epic
router.put('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, description, priority, startDate, endDate, status, keywords } = req.body;
  
  const result = await promisifyDbRun(
    db,
    `UPDATE epics 
     SET name = ?, description = ?, priority = ?, startDate = ?, endDate = ?, status = ?, keywords = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, description, priority, startDate, endDate, status, keywords !== undefined ? keywords : null, req.params.id]
  );
  
  if (result.changes === 0) {
    throw new AppError('Epic not found', 404, 'NOT_FOUND');
  }
  
  const row = await promisifyDbGet(db, "SELECT * FROM epics WHERE id = ?", [req.params.id]);
  res.json(row);
}));

// Delete epic
router.delete('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = await promisifyDbRun(db, "DELETE FROM epics WHERE id = ?", [req.params.id]);
  
  if (result.changes === 0) {
    throw new AppError('Epic not found', 404, 'NOT_FOUND');
  }
  
  res.json({ message: 'Epic deleted successfully' });
}));

// Add epic dependency (epic depends on another epic)
router.post('/:id/dependencies', asyncHandler(async (req, res) => {
  const db = getDb();
  const { dependsOnEpicId } = req.body;
  
  if (!dependsOnEpicId) {
    throw new AppError('Missing dependsOnEpicId', 400, 'VALIDATION_ERROR');
  }
  
  // Prevent circular dependencies
  if (req.params.id === dependsOnEpicId) {
    throw new AppError('Cannot depend on itself', 400, 'VALIDATION_ERROR');
  }
  
  // Check for circular dependency chain
  const rows = await promisifyDbAll(
    db,
    `WITH RECURSIVE dep_chain AS (
      SELECT dependsOnEpicId FROM epicDependencies WHERE epicId = ?
      UNION ALL
      SELECT ed.dependsOnEpicId FROM epicDependencies ed
      INNER JOIN dep_chain dc ON ed.epicId = dc.dependsOnEpicId
    )
    SELECT 1 FROM dep_chain WHERE dependsOnEpicId = ?`,
    [dependsOnEpicId, req.params.id]
  );
  
  if (rows && rows.length > 0) {
    throw new AppError('Circular dependency detected', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  
  try {
    await promisifyDbRun(
      db,
      "INSERT INTO epicDependencies (id, epicId, dependsOnEpicId) VALUES (?, ?, ?)",
      [id, req.params.id, dependsOnEpicId]
    );
    res.status(201).json({ message: 'Epic dependency added' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      throw new AppError('Dependency already exists', 400, 'VALIDATION_ERROR');
    }
    throw err;
  }
}));

// Get epic dependencies (epics this epic depends on)
router.get('/:id/dependencies', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(
    db,
    `SELECT e.* FROM epics e 
     INNER JOIN epicDependencies ed ON e.id = ed.dependsOnEpicId 
     WHERE ed.epicId = ?`,
    [req.params.id]
  );
  res.json(rows || []);
}));

// Remove epic dependency
router.delete('/:id/dependencies/:dependencyId', asyncHandler(async (req, res) => {
  const db = getDb();
  const { dependencyId } = req.params;
  
  await promisifyDbRun(
    db,
    "DELETE FROM epicDependencies WHERE epicId = ? AND dependsOnEpicId = ?",
    [req.params.id, dependencyId]
  );
  
  res.json({ message: 'Dependency removed' });
}));

module.exports = router;

