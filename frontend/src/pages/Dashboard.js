import React, { useEffect, useState } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  Alert,
  Chip,
  IconButton,
  TextField,
  Button,
  Checkbox,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  InputAdornment,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorIcon from '@mui/icons-material/Error';
import InfoIcon from '@mui/icons-material/Info';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import { insightsAPI, todosAPI } from '../services/api';
import { format, isPast, isToday, parseISO } from 'date-fns';

function Dashboard() {
  const [insights, setInsights] = useState({ goingGood: [], goingBad: [], suggestions: [] });
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [todoDialogOpen, setTodoDialogOpen] = useState(false);
  const [todoFormData, setTodoFormData] = useState({
    title: '',
    targetDate: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [insightsRes, todosRes] = await Promise.all([
        insightsAPI.getAll(),
        todosAPI.getAll(),
      ]);
      setInsights(insightsRes.data);
      setTodos(todosRes.data);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTodo = async (todo) => {
    try {
      await todosAPI.update(todo.id, {
        ...todo,
        completed: !todo.completed,
      });
      fetchData();
    } catch (error) {
      console.error('Error updating todo:', error);
    }
  };

  const handleDeleteTodo = async (id) => {
    try {
      await todosAPI.delete(id);
      fetchData();
    } catch (error) {
      console.error('Error deleting todo:', error);
    }
  };

  const handleCreateTodo = async () => {
    try {
      await todosAPI.create(todoFormData);
      setTodoDialogOpen(false);
      setTodoFormData({ title: '', targetDate: '' });
      fetchData();
    } catch (error) {
      console.error('Error creating todo:', error);
    }
  };

  const getIcon = (type) => {
    switch (type) {
      case 'success':
        return <CheckCircleIcon color="success" />;
      case 'warning':
        return <WarningIcon color="warning" />;
      case 'error':
        return <ErrorIcon color="error" />;
      case 'info':
      case 'advice':
      case 'question':
        return <InfoIcon color="info" />;
      default:
        return <InfoIcon />;
    }
  };

  const getDateStatus = (dateString) => {
    if (!dateString) return null;
    const date = parseISO(dateString);
    if (isPast(date) && !isToday(date)) return 'overdue';
    if (isToday(date)) return 'today';
    return 'upcoming';
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Dashboard
      </Typography>

      <Grid container spacing={3} sx={{ mt: 2 }}>
        {/* What's Going Good */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%', bgcolor: 'success.light', color: 'success.contrastText' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <CheckCircleIcon sx={{ mr: 1, fontSize: 28 }} />
                <Typography variant="h5" fontWeight="bold">
                  What's Going Good
                </Typography>
              </Box>
              {insights.goingGood.length > 0 ? (
                <List>
                  {insights.goingGood.map((item, index) => (
                    <ListItem key={index} sx={{ px: 0 }}>
                      <Box display="flex" alignItems="flex-start" width="100%">
                        {getIcon(item.type)}
                        <Box sx={{ ml: 1, flex: 1 }}>
                          <Typography variant="subtitle2" fontWeight="bold">
                            {item.title}
                          </Typography>
                          <Typography variant="body2" sx={{ opacity: 0.9 }}>
                            {item.message}
                          </Typography>
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" sx={{ opacity: 0.8 }}>
                  No positive insights available at the moment.
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* What's Going Bad / Risky */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%', bgcolor: 'error.light', color: 'error.contrastText' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <WarningIcon sx={{ mr: 1, fontSize: 28 }} />
                <Typography variant="h5" fontWeight="bold">
                  Risks & Issues
                </Typography>
              </Box>
              {insights.goingBad.length > 0 ? (
                <List>
                  {insights.goingBad.map((item, index) => (
                    <ListItem key={index} sx={{ px: 0 }}>
                      <Box display="flex" alignItems="flex-start" width="100%">
                        {getIcon(item.type)}
                        <Box sx={{ ml: 1, flex: 1 }}>
                          <Typography variant="subtitle2" fontWeight="bold">
                            {item.title}
                          </Typography>
                          <Typography variant="body2" sx={{ opacity: 0.9 }}>
                            {item.message}
                          </Typography>
                          {item.details && item.details.length > 0 && (
                            <Box sx={{ mt: 1 }}>
                              {item.details.map((detail, idx) => (
                                <Chip
                                  key={idx}
                                  label={`${detail.employee}: ${detail.iteration.replace('Iteration', 'ITR')} (${detail.utilization}%)`}
                                  size="small"
                                  sx={{ mr: 0.5, mb: 0.5, bgcolor: 'rgba(255,255,255,0.2)' }}
                                />
                              ))}
                            </Box>
                          )}
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" sx={{ opacity: 0.8 }}>
                  No risks or issues detected. Keep up the great work!
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* AI-Powered Suggestions */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%', bgcolor: 'primary.light', color: 'primary.contrastText' }}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <LightbulbIcon sx={{ mr: 1, fontSize: 28 }} />
                <Typography variant="h5" fontWeight="bold">
                  AI-Powered Insights
                </Typography>
              </Box>
              {insights.suggestions.length > 0 ? (
                <List>
                  {insights.suggestions.map((item, index) => (
                    <ListItem key={index} sx={{ px: 0 }}>
                      <Box display="flex" alignItems="flex-start" width="100%">
                        {getIcon(item.type)}
                        <Box sx={{ ml: 1, flex: 1 }}>
                          <Chip
                            label={item.type === 'advice' ? 'Advice' : item.type === 'question' ? 'Question' : 'Info'}
                            size="small"
                            sx={{ mb: 0.5, bgcolor: 'rgba(255,255,255,0.2)' }}
                          />
                          <Typography variant="subtitle2" fontWeight="bold" sx={{ mt: 0.5 }}>
                            {item.title}
                          </Typography>
                          <Typography variant="body2" sx={{ opacity: 0.9 }}>
                            {item.message}
                          </Typography>
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" sx={{ opacity: 0.8 }}>
                  No suggestions at this time. Your planning looks good!
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Todo List */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h5" fontWeight="bold">
                  Todo Notes
                </Typography>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setTodoDialogOpen(true)}
                >
                  Add Todo
                </Button>
              </Box>
              {todos.length > 0 ? (
                <List>
                  {todos.map((todo) => {
                    const dateStatus = getDateStatus(todo.targetDate);
                    return (
                      <ListItem
                        key={todo.id}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          mb: 1,
                          bgcolor: todo.completed ? 'action.disabledBackground' : 'background.paper',
                        }}
                      >
                        <Checkbox
                          checked={todo.completed === 1}
                          onChange={() => handleToggleTodo(todo)}
                        />
                        <ListItemText
                          primary={
                            <Box display="flex" alignItems="center" gap={1}>
                              <Typography
                                variant="body1"
                                sx={{
                                  textDecoration: todo.completed ? 'line-through' : 'none',
                                  opacity: todo.completed ? 0.6 : 1,
                                }}
                              >
                                {todo.title || todo.text}
                              </Typography>
                              {todo.targetDate && (
                                <Chip
                                  label={format(parseISO(todo.targetDate), 'MMM dd')}
                                  size="small"
                                  color={
                                    dateStatus === 'overdue'
                                      ? 'error'
                                      : dateStatus === 'today'
                                      ? 'warning'
                                      : 'default'
                                  }
                                  variant="outlined"
                                />
                              )}
                            </Box>
                          }
                          secondary={todo.description}
                        />
                        <IconButton
                          size="small"
                          onClick={() => handleDeleteTodo(todo.id)}
                          sx={{ ml: 1 }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </ListItem>
                    );
                  })}
                </List>
              ) : (
                <Typography variant="body2" color="textSecondary">
                  No todos yet. Add one to get started!
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Todo Dialog */}
      <Dialog open={todoDialogOpen} onClose={() => setTodoDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Todo Note</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="Todo Title"
              value={todoFormData.title}
              onChange={(e) => setTodoFormData({ ...todoFormData, title: e.target.value })}
              margin="normal"
              required
            />
            <TextField
              fullWidth
              label="Target Date"
              type="date"
              value={todoFormData.targetDate}
              onChange={(e) => setTodoFormData({ ...todoFormData, targetDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTodoDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleCreateTodo}
            variant="contained"
            disabled={!todoFormData.title}
          >
            Add
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default Dashboard;
