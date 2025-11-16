const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { parseISO, isAfter } = require('date-fns');
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all PIs
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(db, "SELECT * FROM pis ORDER BY startDate DESC");
  res.json(rows);
}));

// Get PI by ID
router.get('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT * FROM pis WHERE id = ?", [req.params.id]);
  
  if (!row) {
    throw new AppError('PI not found', 404, 'NOT_FOUND');
  }
  
  res.json(row);
}));

// Create PI
router.post('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, startDate, endDate, objectives, status } = req.body;
  
  if (!name || !startDate || !endDate) {
    throw new AppError('Missing required fields', 400, 'VALIDATION_ERROR');
  }
  
  // Validate dates
  try {
    const start = parseISO(startDate);
    const end = parseISO(endDate);
    
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new AppError('Invalid date format. Use YYYY-MM-DD', 400, 'VALIDATION_ERROR');
    }
    
    if (!isAfter(end, start)) {
      throw new AppError('End date must be after start date', 400, 'VALIDATION_ERROR');
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Invalid date format. Use YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  }
  
  const id = uuidv4();
  
  await promisifyDbRun(
    db,
    "INSERT INTO pis (id, name, startDate, endDate, objectives, status) VALUES (?, ?, ?, ?, ?, ?)",
    [id, name, startDate, endDate, objectives || null, status || 'planned']
  );
  
  const row = await promisifyDbGet(db, "SELECT * FROM pis WHERE id = ?", [id]);
  res.status(201).json(row);
}));

// Update PI
router.put('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const { name, startDate, endDate, objectives, status } = req.body;
  
  // Validate dates if provided
  if (startDate && endDate) {
    try {
      const start = parseISO(startDate);
      const end = parseISO(endDate);
      
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new AppError('Invalid date format. Use YYYY-MM-DD', 400, 'VALIDATION_ERROR');
      }
      
      if (!isAfter(end, start)) {
        throw new AppError('End date must be after start date', 400, 'VALIDATION_ERROR');
      }
      
      // Check if iterations would be outside new date range
      const iterations = await promisifyDbAll(db, "SELECT * FROM iterations WHERE piId = ?", [req.params.id]);
      
      for (const iter of iterations) {
        const iterStart = parseISO(iter.startDate);
        const iterEnd = parseISO(iter.endDate);
        
        if (iterStart < start || iterEnd > end) {
          throw new AppError(
            `Cannot update PI dates: Iteration ${iter.iterationNumber} (${iter.startDate} to ${iter.endDate}) would be outside the new PI date range (${startDate} to ${endDate})`,
            400,
            'VALIDATION_ERROR'
          );
        }
      }
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Invalid date format. Use YYYY-MM-DD', 400, 'VALIDATION_ERROR');
    }
  }
  
  const result = await promisifyDbRun(
    db,
    `UPDATE pis 
     SET name = ?, startDate = ?, endDate = ?, objectives = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, startDate, endDate, objectives, status, req.params.id]
  );
  
  if (result.changes === 0) {
    throw new AppError('PI not found', 404, 'NOT_FOUND');
  }
  
  const row = await promisifyDbGet(db, "SELECT * FROM pis WHERE id = ?", [req.params.id]);
  res.json(row);
}));

// Delete PI
router.delete('/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = await promisifyDbRun(db, "DELETE FROM pis WHERE id = ?", [req.params.id]);
  
  if (result.changes === 0) {
    throw new AppError('PI not found', 404, 'NOT_FOUND');
  }
  
  res.json({ message: 'PI deleted successfully' });
}));

module.exports = router;

