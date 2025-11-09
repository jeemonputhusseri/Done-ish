const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');

// Get all configuration
router.get('/', (req, res) => {
  const db = getDb();
  db.all("SELECT * FROM config", (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    const config = {};
    rows.forEach(row => {
      try {
        config[row.key] = JSON.parse(row.value);
      } catch (e) {
        config[row.key] = row.value;
      }
    });
    res.json(config);
  });
});

// Get specific config value
router.get('/:key', (req, res) => {
  const db = getDb();
  db.get("SELECT value FROM config WHERE key = ?", [req.params.key], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (!row) {
      res.status(404).json({ error: 'Config not found' });
      return;
    }
    try {
      res.json({ key: req.params.key, value: JSON.parse(row.value) });
    } catch (e) {
      res.json({ key: req.params.key, value: row.value });
    }
  });
});

// Update configuration
router.put('/:key', (req, res) => {
  const db = getDb();
  const { value } = req.body;
  
  if (value === undefined) {
    res.status(400).json({ error: 'Missing value' });
    return;
  }
  
  const valueStr = typeof value === 'string' ? value : JSON.stringify(value);
  
  db.run(
    "INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)",
    [req.params.key, valueStr],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json({ key: req.params.key, value });
    }
  );
});

module.exports = router;

