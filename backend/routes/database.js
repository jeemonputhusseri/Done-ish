const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const logger = require('../utils/logger');

// Get all table names
router.get('/tables', (req, res) => {
  const db = getDb();
  
  db.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name", (err, rows) => {
    if (err) {
      logger.error('Error fetching tables:', err);
      return res.status(500).json({ error: 'Failed to fetch tables' });
    }
    
    res.json(rows.map(row => row.name));
  });
});

// Get table schema
router.get('/tables/:tableName/schema', (req, res) => {
  const db = getDb();
  const { tableName } = req.params;
  
  // Validate table name to prevent SQL injection
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) {
    return res.status(400).json({ error: 'Invalid table name' });
  }
  
  db.all(`PRAGMA table_info(${tableName})`, (err, rows) => {
    if (err) {
      logger.error('Error fetching table schema:', err);
      return res.status(500).json({ error: 'Failed to fetch table schema' });
    }
    
    res.json(rows);
  });
});

// Get table data
router.get('/tables/:tableName/data', (req, res) => {
  const db = getDb();
  const { tableName } = req.params;
  const { limit = 100, offset = 0 } = req.query;
  
  // Validate table name to prevent SQL injection
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) {
    return res.status(400).json({ error: 'Invalid table name' });
  }
  
  // Get total count
  db.get(`SELECT COUNT(*) as count FROM ${tableName}`, (err, countRow) => {
    if (err) {
      logger.error('Error counting rows:', err);
      return res.status(500).json({ error: 'Failed to count rows' });
    }
    
    // Get data with limit and offset
    db.all(
      `SELECT * FROM ${tableName} LIMIT ? OFFSET ?`,
      [parseInt(limit), parseInt(offset)],
      (err, rows) => {
        if (err) {
          logger.error('Error fetching table data:', err);
          return res.status(500).json({ error: 'Failed to fetch table data' });
        }
        
        res.json({
          data: rows,
          total: countRow.count,
          limit: parseInt(limit),
          offset: parseInt(offset)
        });
      }
    );
  });
});

// Execute custom query (read-only for safety)
router.post('/query', (req, res) => {
  const db = getDb();
  const { query } = req.body;
  
  if (!query || typeof query !== 'string') {
    return res.status(400).json({ error: 'Query is required' });
  }
  
  // Only allow SELECT queries for safety
  const trimmedQuery = query.trim().toUpperCase();
  if (!trimmedQuery.startsWith('SELECT')) {
    return res.status(400).json({ error: 'Only SELECT queries are allowed' });
  }
  
  db.all(query, (err, rows) => {
    if (err) {
      logger.error('Error executing query:', err);
      return res.status(500).json({ error: err.message });
    }
    
    res.json(rows);
  });
});

module.exports = router;

