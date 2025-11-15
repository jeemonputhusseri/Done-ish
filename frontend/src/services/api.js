import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Employees
export const employeesAPI = {
  getAll: () => api.get('/employees'),
  getById: (id) => api.get(`/employees/${id}`),
  create: (data) => api.post('/employees', data),
  update: (id, data) => api.put(`/employees/${id}`, data),
  delete: (id) => api.delete(`/employees/${id}`),
};

// PIs
export const pisAPI = {
  getAll: () => api.get('/pis'),
  getById: (id) => api.get(`/pis/${id}`),
  create: (data) => api.post('/pis', data),
  update: (id, data) => api.put(`/pis/${id}`, data),
  delete: (id) => api.delete(`/pis/${id}`),
};

// Iterations
export const iterationsAPI = {
  getAll: (piId) => api.get('/iterations', { params: { piId } }),
  getById: (id) => api.get(`/iterations/${id}`),
  create: (data) => api.post('/iterations', data),
  generate: (piId, data) => api.post(`/iterations/generate/${piId}`, data),
  update: (id, data) => api.put(`/iterations/${id}`, data),
  delete: (id) => api.delete(`/iterations/${id}`),
};

// Epics
export const epicsAPI = {
  getAll: () => api.get('/epics'),
  getById: (id) => api.get(`/epics/${id}`),
  create: (data) => api.post('/epics', data),
  update: (id, data) => api.put(`/epics/${id}`, data),
  delete: (id) => api.delete(`/epics/${id}`),
  addDependency: (id, dependsOnEpicId) => api.post(`/epics/${id}/dependencies`, { dependsOnEpicId }),
  getDependencies: (id) => api.get(`/epics/${id}/dependencies`),
  removeDependency: (id, dependencyId) => api.delete(`/epics/${id}/dependencies/${dependencyId}`),
};

// Stories
export const storiesAPI = {
  getAll: (params) => api.get('/stories', { params }),
  getById: (id) => api.get(`/stories/${id}`),
  create: (data) => api.post('/stories', data),
  update: (id, data) => api.put(`/stories/${id}`, data),
  delete: (id) => api.delete(`/stories/${id}`),
  addDependency: (id, dependsOnStoryId) => api.post(`/stories/${id}/dependencies`, { dependsOnStoryId }),
  addEpicDependency: (id, dependsOnEpicId) => api.post(`/stories/${id}/epic-dependencies`, { dependsOnEpicId }),
  getDependencies: (id) => api.get(`/stories/${id}/dependencies`),
  removeDependency: (id, dependencyId, type = 'story') => api.delete(`/stories/${id}/dependencies/${dependencyId}`, { params: { type } }),
  toggleLock: (id, locked) => api.put(`/stories/${id}`, { assigneeLocked: locked }),
  detectOverlaps: (piId, iterationId) => api.get('/stories/overlaps/detect', { params: { piId, iterationId } }),
  bulkUpdate: (storyIds, updates, userId) => api.post('/stories/bulk-update', { storyIds, updates, userId }),
  getNotes: (id) => api.get(`/stories/${id}/notes`),
  addNote: (id, note, authorId) => api.post(`/stories/${id}/notes`, { note, authorId }),
  deleteNote: (id, noteId) => api.delete(`/stories/${id}/notes/${noteId}`),
  getActivity: (id) => api.get(`/stories/${id}/activity`),
};

// Auto Assign
export const autoAssignAPI = {
  assignStories: (piId = null, iterationId = null, ignoreLocked = true, replanAll = false) => {
    const payload = { ignoreLocked, replanAll };
    if (piId) {
      payload.piId = piId;
    } else if (iterationId) {
      payload.iterationId = iterationId;
    }
    return api.post('/auto-assign/stories', payload);
  },
  assignStory: (storyId, assigneeId = null, iterationId = null) => {
    const payload = {};
    if (assigneeId) {
      payload.assigneeId = assigneeId;
    }
    if (iterationId) {
      payload.iterationId = iterationId;
    }
    return api.post(`/auto-assign/story/${storyId}`, payload);
  },
  replan: (employeeId, piId) => {
    return api.post(`/auto-assign/replan/${employeeId}`, { piId });
  },
  clearAssignments: (piId = null) => {
    const payload = {};
    if (piId) {
      payload.piId = piId;
    }
    return api.post('/auto-assign/clear-assignments', payload);
  },
};

// Bugs
export const bugsAPI = {
  getAll: (params) => api.get('/bugs', { params }),
  getById: (id) => api.get(`/bugs/${id}`),
  create: (data) => api.post('/bugs', data),
  update: (id, data) => api.put(`/bugs/${id}`, data),
  delete: (id) => api.delete(`/bugs/${id}`),
};

// Leaves
export const leavesAPI = {
  getAll: (params) => api.get('/leaves', { params }),
  getById: (id) => api.get(`/leaves/${id}`),
  create: (data) => api.post('/leaves', data),
  update: (id, data) => api.put(`/leaves/${id}`, data),
  delete: (id) => api.delete(`/leaves/${id}`),
};

// Holidays
export const holidaysAPI = {
  getAll: () => api.get('/holidays'),
  getById: (id) => api.get(`/holidays/${id}`),
  create: (data) => api.post('/holidays', data),
  update: (id, data) => api.put(`/holidays/${id}`, data),
  delete: (id) => api.delete(`/holidays/${id}`),
};

// Capacity
export const capacityAPI = {
  getForIteration: (iterationId, employeeId) => 
    api.get(`/capacity/iteration/${iterationId}/employee/${employeeId}`),
  getAllForIteration: (iterationId) => 
    api.get(`/capacity/iteration/${iterationId}`),
  calculate: (data) => api.post('/capacity/calculate', data),
};

// Analytics
export const analyticsAPI = {
  getPICapacity: (piId) => api.get(`/analytics/pi/${piId}/capacity`),
  getVelocity: (params) => api.get('/analytics/velocity', { params }),
  getHeatmap: (piId) => api.get('/analytics/heatmap', { params: { piId } }),
};

// Config
export const configAPI = {
  getAll: () => api.get('/config'),
  get: (key) => api.get(`/config/${key}`),
  update: (key, value) => api.put(`/config/${key}`, { value }),
};

// Todos
export const todosAPI = {
  getAll: (params) => api.get('/todos', { params }),
  getById: (id) => api.get(`/todos/${id}`),
  create: (data) => api.post('/todos', data),
  update: (id, data) => api.put(`/todos/${id}`, data),
  delete: (id) => api.delete(`/todos/${id}`),
};

// Insights
export const insightsAPI = {
  getAll: () => api.get('/insights'),
};

// News
export const newsAPI = {
  getAll: (params) => api.get('/news', { params }),
  getBriefing: () => api.get('/news/briefing'),
};

// Database
export const databaseAPI = {
  getTables: () => api.get('/database/tables'),
  getTableSchema: (tableName) => api.get(`/database/tables/${tableName}/schema`),
  getTableData: (tableName, limit = 100, offset = 0) => 
    api.get(`/database/tables/${tableName}/data`, { params: { limit, offset } }),
  executeQuery: (query) => api.post('/database/query', { query }),
};

export default api;

