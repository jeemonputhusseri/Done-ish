const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { promisifyDbAll, promisifyDbGet, promisifyDbRun } = require('../utils/dbHelpers');

// Get all configuration
router.get('/', asyncHandler(async (req, res) => {
  const db = getDb();
  const rows = await promisifyDbAll(db, "SELECT * FROM config");
  
  const config = {};
  rows.forEach(row => {
    try {
      config[row.key] = JSON.parse(row.value);
    } catch (e) {
      config[row.key] = row.value;
    }
  });
  res.json(config);
}));

// Get specific config value
router.get('/:key', asyncHandler(async (req, res) => {
  const db = getDb();
  const row = await promisifyDbGet(db, "SELECT value FROM config WHERE key = ?", [req.params.key]);
  
  if (!row) {
    throw new AppError('Config not found', 404, 'NOT_FOUND');
  }
  
  try {
    res.json({ key: req.params.key, value: JSON.parse(row.value) });
  } catch (e) {
    res.json({ key: req.params.key, value: row.value });
  }
}));

// Update configuration
router.put('/:key', asyncHandler(async (req, res) => {
  const db = getDb();
  const { value } = req.body;
  
  if (value === undefined) {
    throw new AppError('Missing value', 400, 'VALIDATION_ERROR');
  }
  
  const valueStr = typeof value === 'string' ? value : JSON.stringify(value);
  
  await promisifyDbRun(
    db,
    "INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)",
    [req.params.key, valueStr]
  );
  
  res.json({ key: req.params.key, value });
}));

module.exports = router;

