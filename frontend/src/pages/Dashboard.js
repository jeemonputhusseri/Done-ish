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
import { insightsAPI, todosAPI, pisAPI, iterationsAPI, storiesAPI, analyticsAPI } from '../services/api';
import { format, isPast, isToday, parseISO, differenceInCalendarDays } from 'date-fns';
import LinearProgress from '@mui/material/LinearProgress';

function Dashboard() {
  const [insights, setInsights] = useState({ goingGood: [], goingBad: [], suggestions: [] });
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPI, setCurrentPI] = useState(null);
  const [piProgress, setPiProgress] = useState(null);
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
      const [insightsRes, todosRes, pisRes] = await Promise.all([
        insightsAPI.getAll(),
        todosAPI.getAll(),
        pisAPI.getAll(),
      ]);
      setInsights(insightsRes.data);
      setTodos(todosRes.data);
      
      // Find active PI or most recent one
      const activePI = pisRes.data.find(pi => pi.status === 'active') || 
                       pisRes.data.sort((a, b) => new Date(b.startDate) - new Date(a.startDate))[0];
      
      if (activePI) {
        setCurrentPI(activePI);
        await fetchPIProgress(activePI);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchPIProgress = async (pi) => {
    try {
      const [iterationsRes, storiesRes, velocityRes] = await Promise.all([
        iterationsAPI.getAll(pi.id),
        storiesAPI.getAll(),
        analyticsAPI.getVelocity({ piId: pi.id }),
      ]);
      
      const iterations = iterationsRes.data;
      const allStories = storiesRes.data;
      
      // Filter stories for this PI
      const piStories = allStories.filter(story => {
        if (!story.iterationId) return false;
        return iterations.some(iter => iter.id === story.iterationId);
      });
      
      const totalStories = piStories.length;
      const completedStories = piStories.filter(s => s.status === 'completed').length;
      const totalStoryPoints = piStories.reduce((sum, s) => sum + (s.storyPoints || 0), 0);
      const completedStoryPoints = piStories
        .filter(s => s.status === 'completed')
        .reduce((sum, s) => sum + (s.storyPoints || 0), 0);
      const totalHours = piStories.reduce((sum, s) => sum + (s.estimatedHours || 0), 0);
      const completedHours = piStories
        .filter(s => s.status === 'completed')
        .reduce((sum, s) => sum + (s.estimatedHours || 0), 0);
      
      // Calculate time progress
      const now = new Date();
      const startDate = parseISO(pi.startDate);
      const endDate = parseISO(pi.endDate);
      const totalDays = differenceInCalendarDays(endDate, startDate) + 1;
      const elapsedDays = differenceInCalendarDays(now, startDate) + 1;
      const timeProgress = Math.min(Math.max((elapsedDays / totalDays) * 100, 0), 100);
      
      // Find current iteration
      const currentIteration = iterations.find(iter => {
        const iterStart = parseISO(iter.startDate);
        const iterEnd = parseISO(iter.endDate);
        return now >= iterStart && now <= iterEnd;
      });
      
      // Calculate overall progress (weighted average of stories, time, and velocity)
      const storyProgress = totalStories > 0 ? (completedStories / totalStories) * 100 : 0;
      const overallProgress = (storyProgress * 0.6 + timeProgress * 0.4);
      
      setPiProgress({
        totalStories,
        completedStories,
        totalStoryPoints,
        completedStoryPoints,
        totalHours,
        completedHours,
        timeProgress,
        storyProgress,
        overallProgress,
        currentIteration,
        iterations: iterations.length,
        velocity: velocityRes.data,
      });
    } catch (error) {
      console.error('Error fetching PI progress:', error);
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
      <Box sx={{ mb: 4 }}>
        <Typography 
          variant="h4" 
          sx={{ 
            fontWeight: 700,
            mb: 1,
            background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
          }}
        >
          Dashboard
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Overview of your PI planning status and insights
        </Typography>
      </Box>

      {/* Current PI Progress */}
      {currentPI && piProgress && (
        <Card 
          sx={{ 
            mb: 4,
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.05) 0%, rgba(139, 92, 246, 0.02) 100%)',
            border: '1px solid',
            borderColor: 'primary.light',
            position: 'relative',
            overflow: 'hidden',
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
            },
          }}
        >
          <CardContent sx={{ p: 3 }}>
            <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={3} flexWrap="wrap" gap={2}>
              <Box>
                <Typography variant="h5" fontWeight={700} color="text.primary" gutterBottom>
                  {currentPI.name}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {format(parseISO(currentPI.startDate), 'MMM dd, yyyy')} - {format(parseISO(currentPI.endDate), 'MMM dd, yyyy')}
                </Typography>
                {piProgress.currentIteration && (
                  <Chip 
                    label={`Current: ITR${piProgress.currentIteration.iterationNumber}`}
                    color="primary"
                    size="small"
                    sx={{ mt: 1 }}
                  />
                )}
              </Box>
              <Box textAlign="right">
                <Typography variant="h4" fontWeight={700} color="primary.main">
                  {piProgress.overallProgress.toFixed(1)}%
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Overall Progress
                </Typography>
              </Box>
            </Box>

            <Box sx={{ mb: 3 }}>
              <LinearProgress
                variant="determinate"
                value={piProgress.overallProgress}
                sx={{
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: 'grey.200',
                  '& .MuiLinearProgress-bar': {
                    borderRadius: 6,
                    background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
                  },
                }}
              />
            </Box>

            <Grid container spacing={3}>
              <Grid item xs={12} sm={6} md={3}>
                <Box>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Stories
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color="text.primary">
                    {piProgress.completedStories} / {piProgress.totalStories}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {piProgress.storyProgress.toFixed(1)}% completed
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Story Points
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color="text.primary">
                    {piProgress.completedStoryPoints} / {piProgress.totalStoryPoints}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {piProgress.totalStoryPoints > 0 
                      ? ((piProgress.completedStoryPoints / piProgress.totalStoryPoints) * 100).toFixed(1) 
                      : 0}% completed
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Hours
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color="text.primary">
                    {piProgress.completedHours.toFixed(0)}h / {piProgress.totalHours.toFixed(0)}h
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {piProgress.totalHours > 0 
                      ? ((piProgress.completedHours / piProgress.totalHours) * 100).toFixed(1) 
                      : 0}% completed
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Time Progress
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color="text.primary">
                    {piProgress.timeProgress.toFixed(1)}%
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {piProgress.iterations} iterations
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      <Grid container spacing={3}>
        {/* Left Half - Insights */}
        <Grid item xs={12} md={6}>
          <Grid container spacing={3} direction="column">
            {/* What's Going Good */}
            <Grid item xs={12}>
          <Card 
            sx={{ 
              height: '100%',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(5, 150, 105, 0.05) 100%)',
              border: '1px solid',
              borderColor: 'success.light',
              position: 'relative',
              overflow: 'hidden',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
              },
            }}
          >
            <CardContent sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" mb={3}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    backgroundColor: 'success.main',
                    color: 'white',
                    mr: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CheckCircleIcon sx={{ fontSize: 24 }} />
                </Box>
                <Typography variant="h5" fontWeight={700} color="text.primary">
                  What's Going Good
                </Typography>
              </Box>
              {insights.goingGood.length > 0 ? (
                <List sx={{ '& .MuiListItem-root': { px: 0, py: 1.5 } }}>
                  {insights.goingGood.map((item, index) => (
                    <ListItem 
                      key={index} 
                      sx={{ 
                        px: 0,
                        borderRadius: 2,
                        mb: 1,
                        transition: 'all 0.2s ease',
                        '&:hover': {
                          backgroundColor: 'rgba(16, 185, 129, 0.05)',
                          transform: 'translateX(4px)',
                        },
                      }}
                    >
                      <Box display="flex" alignItems="flex-start" width="100%">
                        <Box sx={{ mt: 0.5 }}>
                          {getIcon(item.type)}
                        </Box>
                        <Box sx={{ ml: 2, flex: 1 }}>
                          <Typography variant="subtitle2" fontWeight={600} color="text.primary" gutterBottom>
                            {item.title}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                            {item.message}
                          </Typography>
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                  No positive insights available at the moment.
                </Typography>
              )}
            </CardContent>
          </Card>
            </Grid>

            {/* What's Going Bad / Risky */}
            <Grid item xs={12}>
          <Card 
            sx={{ 
              height: '100%',
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(220, 38, 38, 0.05) 100%)',
              border: '1px solid',
              borderColor: 'error.light',
              position: 'relative',
              overflow: 'hidden',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: 'linear-gradient(90deg, #ef4444 0%, #f87171 100%)',
              },
            }}
          >
            <CardContent sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" mb={3}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    backgroundColor: 'error.main',
                    color: 'white',
                    mr: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <WarningIcon sx={{ fontSize: 24 }} />
                </Box>
                <Typography variant="h5" fontWeight={700} color="text.primary">
                  Risks & Issues
                </Typography>
              </Box>
              {insights.goingBad.length > 0 ? (
                <List sx={{ '& .MuiListItem-root': { px: 0, py: 1.5 } }}>
                  {insights.goingBad.map((item, index) => (
                    <ListItem 
                      key={index} 
                      sx={{ 
                        px: 0,
                        borderRadius: 2,
                        mb: 1,
                        transition: 'all 0.2s ease',
                        '&:hover': {
                          backgroundColor: 'rgba(239, 68, 68, 0.05)',
                          transform: 'translateX(4px)',
                        },
                      }}
                    >
                      <Box display="flex" alignItems="flex-start" width="100%">
                        <Box sx={{ mt: 0.5 }}>
                          {getIcon(item.type)}
                        </Box>
                        <Box sx={{ ml: 2, flex: 1 }}>
                          <Typography variant="subtitle2" fontWeight={600} color="text.primary" gutterBottom>
                            {item.title}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6, mb: item.details ? 1.5 : 0 }}>
                            {item.message}
                          </Typography>
                          {item.details && item.details.length > 0 && (
                            <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                              {item.details.map((detail, idx) => (
                                <Chip
                                  key={idx}
                                  label={`${detail.employee}: ${detail.iteration.replace('Iteration', 'ITR')} (${detail.utilization}%)`}
                                  size="small"
                                  sx={{ 
                                    bgcolor: 'error.light',
                                    color: 'error.dark',
                                    fontWeight: 500,
                                    fontSize: '0.75rem',
                                  }}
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
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                  No risks or issues detected. Keep up the great work! 🎉
                </Typography>
              )}
            </CardContent>
          </Card>
            </Grid>

            {/* AI-Powered Suggestions */}
            <Grid item xs={12}>
          <Card 
            sx={{ 
              height: '100%',
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(139, 92, 246, 0.05) 100%)',
              border: '1px solid',
              borderColor: 'primary.light',
              position: 'relative',
              overflow: 'hidden',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
              },
            }}
          >
            <CardContent sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" mb={3}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                    color: 'white',
                    mr: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <LightbulbIcon sx={{ fontSize: 24 }} />
                </Box>
                <Typography variant="h5" fontWeight={700} color="text.primary">
                  AI-Powered Insights
                </Typography>
              </Box>
              {insights.suggestions.length > 0 ? (
                <List sx={{ '& .MuiListItem-root': { px: 0, py: 1.5 } }}>
                  {insights.suggestions.map((item, index) => (
                    <ListItem 
                      key={index} 
                      sx={{ 
                        px: 0,
                        borderRadius: 2,
                        mb: 1,
                        transition: 'all 0.2s ease',
                        '&:hover': {
                          backgroundColor: 'rgba(99, 102, 241, 0.05)',
                          transform: 'translateX(4px)',
                        },
                      }}
                    >
                      <Box display="flex" alignItems="flex-start" width="100%">
                        <Box sx={{ mt: 0.5 }}>
                          {getIcon(item.type)}
                        </Box>
                        <Box sx={{ ml: 2, flex: 1 }}>
                          <Chip
                            label={item.type === 'advice' ? 'Advice' : item.type === 'question' ? 'Question' : 'Info'}
                            size="small"
                            sx={{ 
                              mb: 1,
                              bgcolor: 'primary.main',
                              color: 'white',
                              fontWeight: 500,
                              fontSize: '0.7rem',
                            }}
                          />
                          <Typography variant="subtitle2" fontWeight={600} color="text.primary" gutterBottom>
                            {item.title}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                            {item.message}
                          </Typography>
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                  No suggestions at this time. Your planning looks good! ✨
                </Typography>
              )}
            </CardContent>
          </Card>
            </Grid>
          </Grid>
        </Grid>

        {/* Right Half - Todo Notes */}
        <Grid item xs={12} md={6}>
          <Card 
            sx={{ 
              height: '100%',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <CardContent sx={{ p: 3 }}>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
                <Typography variant="h5" fontWeight={700} color="text.primary">
                  Todo Notes
                </Typography>
                <Button
                  size="medium"
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setTodoDialogOpen(true)}
                  sx={{
                    borderRadius: 2,
                    textTransform: 'none',
                    fontWeight: 600,
                  }}
                >
                  Add Todo
                </Button>
              </Box>
              {todos.length > 0 ? (
                <List sx={{ '& .MuiListItem-root': { px: 0 } }}>
                  {todos.map((todo) => {
                    const dateStatus = getDateStatus(todo.targetDate);
                    return (
                      <ListItem
                        key={todo.id}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 2,
                          mb: 1.5,
                          p: 2,
                          bgcolor: todo.completed ? 'action.disabledBackground' : 'background.paper',
                          transition: 'all 0.2s ease',
                          '&:hover': {
                            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
                            transform: 'translateY(-2px)',
                            borderColor: 'primary.light',
                          },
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
