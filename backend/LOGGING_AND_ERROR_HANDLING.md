# Logging and Error Handling Migration Guide

## Overview
The codebase has been updated to use Winston for logging and a centralized error handling middleware. This document outlines the changes and how to update remaining route files.

## Changes Made

### 1. Logger Setup (`backend/utils/logger.js`)
- Winston logger configured with file and console transports
- Logs written to `backend/logs/` directory
- Different log levels: error, warn, info, debug, verbose
- Production mode suppresses console output

### 2. Error Handler Middleware (`backend/middleware/errorHandler.js`)
- `AppError` class for custom errors
- `errorHandler` middleware for consistent error responses
- `asyncHandler` wrapper for async route handlers
- `notFoundHandler` for 404 errors

### 3. Server Setup (`backend/server.js`)
- Error handler middleware added (must be last)
- 404 handler added (before error handler)

## How to Update Route Files

### Step 1: Add Imports
```javascript
const logger = require('../utils/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
```

### Step 2: Replace console.log/error/warn
```javascript
// Before
console.log('Message');
console.error('Error:', err);
console.warn('Warning');

// After
logger.info('Message');
logger.error('Error:', err);
logger.warn('Warning');
```

### Step 3: Use asyncHandler for Async Routes
```javascript
// Before
router.get('/:id', async (req, res) => {
  try {
    // ... code
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// After
router.get('/:id', asyncHandler(async (req, res) => {
  // ... code (no try-catch needed, errors automatically handled)
}));
```

### Step 4: Use AppError for Custom Errors
```javascript
// Before
if (!item) {
  res.status(404).json({ error: 'Item not found' });
  return;
}

// After
if (!item) {
  throw new AppError('Item not found', 404, 'NOT_FOUND');
}
```

### Step 5: Standardize Error Responses
The error handler automatically formats errors as:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Error message",
    "details": null
  }
}
```

## Files Updated
- ✅ `backend/server.js`
- ✅ `backend/database/init.js`
- ✅ `backend/routes/stories.js` (partially - console statements replaced)

## Files Still Needing Updates
- `backend/routes/employees.js`
- `backend/routes/pis.js`
- `backend/routes/iterations.js`
- `backend/routes/epics.js`
- `backend/routes/bugs.js`
- `backend/routes/leaves.js`
- `backend/routes/holidays.js`
- `backend/routes/capacity.js`
- `backend/routes/analytics.js`
- `backend/routes/config.js`
- `backend/routes/todos.js`
- `backend/routes/insights.js`
- `backend/routes/autoAssign.js`
- `backend/routes/news.js`
- `backend/routes/database.js`

## Quick Find/Replace Pattern

To quickly update remaining files, use these find/replace patterns:

1. Add logger import at top:
   - Find: `const { getDb } = require('../database/init');`
   - Replace: `const { getDb } = require('../database/init');\nconst logger = require('../utils/logger');`

2. Replace console statements:
   - Find: `console.log(`
   - Replace: `logger.info(`
   - Find: `console.error(`
   - Replace: `logger.error(`
   - Find: `console.warn(`
   - Replace: `logger.warn(`

## Testing
After updating routes, test that:
1. Errors return consistent format
2. Logs are written to `backend/logs/` directory
3. Console output still works in development
4. No console statements remain in production code

