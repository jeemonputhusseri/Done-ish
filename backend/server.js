const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { initDatabase } = require('./database/init');
const logger = require('./utils/logger');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const employeeRoutes = require('./routes/employees');
const piRoutes = require('./routes/pis');
const iterationRoutes = require('./routes/iterations');
const epicRoutes = require('./routes/epics');
const storyRoutes = require('./routes/stories');
const bugRoutes = require('./routes/bugs');
const leaveRoutes = require('./routes/leaves');
const holidayRoutes = require('./routes/holidays');
const capacityRoutes = require('./routes/capacity');
const analyticsRoutes = require('./routes/analytics');
const configRoutes = require('./routes/config');
const todosRoutes = require('./routes/todos');
const insightsRoutes = require('./routes/insights');
const autoAssignRoutes = require('./routes/autoAssign');
const newsRoutes = require('./routes/news');
const databaseRoutes = require('./routes/database');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Initialize database
initDatabase();

// Routes
app.use('/api/employees', employeeRoutes);
app.use('/api/pis', piRoutes);
app.use('/api/iterations', iterationRoutes);
app.use('/api/epics', epicRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/bugs', bugRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/holidays', holidayRoutes);
app.use('/api/capacity', capacityRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/config', configRoutes);
app.use('/api/todos', todosRoutes);
app.use('/api/insights', insightsRoutes);
app.use('/api/auto-assign', autoAssignRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/database', databaseRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'PI Planning API is running' });
});

// 404 handler (must be before error handler)
app.use(notFoundHandler);

// Error handling middleware (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
});

