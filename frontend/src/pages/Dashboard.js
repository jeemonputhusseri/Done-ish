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
  Collapse,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorIcon from '@mui/icons-material/Error';
import InfoIcon from '@mui/icons-material/Info';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import EventIcon from '@mui/icons-material/Event';
import PersonIcon from '@mui/icons-material/Person';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import { insightsAPI, todosAPI, pisAPI, iterationsAPI, storiesAPI, analyticsAPI, leavesAPI, holidaysAPI, employeesAPI } from '../services/api';
import { format, isPast, isToday, parseISO, differenceInCalendarDays, addDays, differenceInDays, startOfDay, isAfter, isBefore } from 'date-fns';
import LinearProgress from '@mui/material/LinearProgress';

function Dashboard() {
  const [insights, setInsights] = useState({ goingGood: [], goingBad: [], suggestions: [] });
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPI, setCurrentPI] = useState(null);
  const [piProgress, setPiProgress] = useState(null);
  const [upcomingLeaves, setUpcomingLeaves] = useState([]);
  const [upcomingHolidays, setUpcomingHolidays] = useState([]);
  const [goingGoodExpanded, setGoingGoodExpanded] = useState(false);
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
      const today = startOfDay(new Date());
      const twoWeeks = addDays(today, 14);
      
      const [insightsRes, todosRes, pisRes, leavesRes, holidaysRes, employeesRes] = await Promise.all([
        insightsAPI.getAll(),
        todosAPI.getAll(),
        pisAPI.getAll(),
        leavesAPI.getAll(),
        holidaysAPI.getAll(),
        employeesAPI.getAll(),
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

      // Fetch and filter upcoming leaves
      const leaves = leavesRes.data || [];
      const employees = employeesRes.data || [];
      const upcomingLeavesList = leaves
        .filter(leave => {
          const startDate = parseISO(leave.startDate);
          const endDate = parseISO(leave.endDate);
          const startsInNext2Weeks = isAfter(startDate, today) && isBefore(startDate, twoWeeks);
          const isCurrentlyOngoing = isBefore(startDate, today) && isAfter(endDate, today);
          return startsInNext2Weeks || isCurrentlyOngoing;
        })
        .map(leave => {
          const employee = employees.find(e => e.id === leave.employeeId);
          return {
            ...leave,
            employeeName: employee?.name || 'Unknown',
            daysUntil: differenceInDays(parseISO(leave.startDate), today),
          };
        })
        .sort((a, b) => parseISO(a.startDate) - parseISO(b.startDate))
        .slice(0, 5);
      setUpcomingLeaves(upcomingLeavesList);

      // Fetch and filter upcoming holidays
      const holidays = holidaysRes.data || [];
      const upcomingHolidaysList = holidays
        .filter(holiday => {
          const holidayDate = parseISO(holiday.date);
          return isAfter(holidayDate, today) && isBefore(holidayDate, twoWeeks);
        })
        .map(holiday => ({
          ...holiday,
          daysUntil: differenceInDays(parseISO(holiday.date), today),
        }))
        .sort((a, b) => parseISO(a.date) - parseISO(b.date))
        .slice(0, 5);
      setUpcomingHolidays(upcomingHolidaysList);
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

      <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', md: 'row' } }}>
        {/* Left Side - PI Progress & Todo Notes (70%) */}
        <Box sx={{ flex: { xs: '1', md: '0 0 70%' } }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Current PI Progress */}
            {currentPI && piProgress && (
              <Card 
                sx={{ 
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

            {/* Todo Notes */}
          <Card 
            sx={{ 
              height: '100%',
              background: 'linear-gradient(135deg, #fffef0 0%, #fff9e6 100%)',
              border: '1px solid',
              borderColor: 'rgba(0, 0, 0, 0.1)',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
              position: 'relative',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                width: '4px',
                height: '100%',
                background: 'linear-gradient(180deg, #fbbf24 0%, #f59e0b 100%)',
              },
            }}
          >
            <CardContent sx={{ p: 2 }}>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6" fontWeight={600} color="text.primary">
                  Todo Notes
                </Typography>
                <IconButton
                  size="small"
                  onClick={() => setTodoDialogOpen(true)}
                  sx={{
                    bgcolor: 'rgba(251, 191, 36, 0.2)',
                    '&:hover': {
                      bgcolor: 'rgba(251, 191, 36, 0.3)',
                    },
                  }}
                >
                  <AddIcon fontSize="small" />
                </IconButton>
              </Box>
              {todos.length > 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {todos.map((todo, index) => {
                    const dateStatus = getDateStatus(todo.targetDate);
                    return (
                      <Box
                        key={todo.id}
                        sx={{
                          position: 'relative',
                          p: 1.5,
                          bgcolor: todo.completed ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.7)',
                          border: '1px solid',
                          borderColor: todo.completed ? 'rgba(0, 0, 0, 0.1)' : 'rgba(251, 191, 36, 0.3)',
                          borderRadius: 1,
                          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                          transition: 'all 0.2s ease',
                          transform: todo.completed ? 'scale(0.98)' : 'scale(1)',
                          '&:hover': {
                            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)',
                            transform: todo.completed ? 'scale(0.99)' : 'scale(1.01)',
                            borderColor: 'rgba(251, 191, 36, 0.5)',
                          },
                        }}
                      >
                        <Box display="flex" alignItems="flex-start" gap={1}>
                          <Checkbox
                            checked={todo.completed === 1}
                            onChange={() => handleToggleTodo(todo)}
                            size="small"
                            sx={{ 
                              p: 0.5,
                              '& .MuiSvgIcon-root': { fontSize: 18 },
                            }}
                          />
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Box display="flex" alignItems="center" gap={1} flexWrap="wrap" mb={0.5}>
                              <Typography
                                variant="body2"
                                sx={{
                                  textDecoration: todo.completed ? 'line-through' : 'none',
                                  opacity: todo.completed ? 0.5 : 1,
                                  fontWeight: todo.completed ? 400 : 500,
                                  fontSize: '0.875rem',
                                }}
                              >
                                {todo.title || todo.text}
                              </Typography>
                              {todo.targetDate && (
                                <Chip
                                  label={format(parseISO(todo.targetDate), 'MMM dd')}
                                  size="small"
                                  sx={{
                                    height: 20,
                                    fontSize: '0.7rem',
                                    bgcolor: dateStatus === 'overdue'
                                      ? 'rgba(239, 68, 68, 0.15)'
                                      : dateStatus === 'today'
                                      ? 'rgba(245, 158, 11, 0.15)'
                                      : 'rgba(0, 0, 0, 0.05)',
                                    color: dateStatus === 'overdue'
                                      ? '#dc2626'
                                      : dateStatus === 'today'
                                      ? '#d97706'
                                      : 'text.secondary',
                                    border: '1px solid',
                                    borderColor: dateStatus === 'overdue'
                                      ? 'rgba(239, 68, 68, 0.3)'
                                      : dateStatus === 'today'
                                      ? 'rgba(245, 158, 11, 0.3)'
                                      : 'rgba(0, 0, 0, 0.1)',
                                  }}
                                />
                              )}
                            </Box>
                            {todo.description && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  opacity: todo.completed ? 0.4 : 0.7,
                                  lineHeight: 1.4,
                                }}
                              >
                                {todo.description}
                              </Typography>
                            )}
                          </Box>
                          <IconButton
                            size="small"
                            onClick={() => handleDeleteTodo(todo.id)}
                            sx={{
                              p: 0.5,
                              opacity: 0.6,
                              '&:hover': {
                                opacity: 1,
                                bgcolor: 'rgba(239, 68, 68, 0.1)',
                              },
                            }}
                          >
                            <DeleteIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic', textAlign: 'center', py: 2 }}>
                  No todos yet. Click + to add one!
                </Typography>
              )}
            </CardContent>
          </Card>
          </Box>
        </Box>

        {/* Right Side - Upcoming Leaves/Holidays & Insights (30%) */}
        <Box sx={{ flex: { xs: '1', md: '0 0 30%' } }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Upcoming Leaves */}
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={1} mb={2}>
                  <CalendarTodayIcon color="primary" />
                  <Typography variant="h6" fontWeight={600}>
                    Upcoming Leaves
                  </Typography>
                </Box>
                {upcomingLeaves.length > 0 ? (
                  <List>
                    {upcomingLeaves.map((leave, index) => (
                      <React.Fragment key={leave.id}>
                        <ListItem>
                          <ListItemAvatar>
                            <Avatar sx={{ bgcolor: 'primary.main' }}>
                              <PersonIcon />
                            </Avatar>
                          </ListItemAvatar>
                          <ListItemText
                            primary={
                              <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                                <Typography variant="subtitle2" fontWeight={600}>
                                  {leave.employeeName}
                                </Typography>
                                <Chip 
                                  label={leave.type} 
                                  size="small" 
                                  color={leave.type === 'vacation' ? 'primary' : 'default'}
                                />
                              </Box>
                            }
                            secondary={
                              <Box>
                                <Typography variant="body2" color="text.secondary">
                                  {format(parseISO(leave.startDate), 'MMM dd')} - {format(parseISO(leave.endDate), 'MMM dd')}
                                </Typography>
                                {leave.daysUntil >= 0 && (
                                  <Typography variant="caption" color="text.secondary">
                                    {leave.daysUntil === 0 ? 'Starting today' : `${leave.daysUntil} day${leave.daysUntil > 1 ? 's' : ''} from now`}
                                  </Typography>
                                )}
                              </Box>
                            }
                          />
                        </ListItem>
                        {index < upcomingLeaves.length - 1 && <Divider variant="inset" component="li" />}
                      </React.Fragment>
                    ))}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No upcoming leaves
                  </Typography>
                )}
              </CardContent>
            </Card>

            {/* Upcoming Holidays */}
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={1} mb={2}>
                  <EventIcon color="secondary" />
                  <Typography variant="h6" fontWeight={600}>
                    Upcoming Holidays
                  </Typography>
                </Box>
                {upcomingHolidays.length > 0 ? (
                  <List>
                    {upcomingHolidays.map((holiday, index) => (
                      <React.Fragment key={holiday.id}>
                        <ListItem>
                          <ListItemAvatar>
                            <Avatar sx={{ bgcolor: 'secondary.main' }}>
                              <EventIcon />
                            </Avatar>
                          </ListItemAvatar>
                          <ListItemText
                            primary={
                              <Typography variant="subtitle2" fontWeight={600}>
                                {holiday.name}
                              </Typography>
                            }
                            secondary={
                              <Box>
                                <Typography variant="body2" color="text.secondary">
                                  {format(parseISO(holiday.date), 'MMM dd, yyyy')}
                                </Typography>
                                {holiday.daysUntil >= 0 && (
                                  <Typography variant="caption" color="text.secondary">
                                    {holiday.daysUntil === 0 ? 'Today' : `${holiday.daysUntil} day${holiday.daysUntil > 1 ? 's' : ''} from now`}
                                  </Typography>
                                )}
                              </Box>
                            }
                          />
                        </ListItem>
                        {index < upcomingHolidays.length - 1 && <Divider variant="inset" component="li" />}
                      </React.Fragment>
                    ))}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No upcoming holidays
                  </Typography>
                )}
              </CardContent>
            </Card>

            {/* Insights */}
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
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={goingGoodExpanded ? 3 : 0}>
                <Box display="flex" alignItems="center">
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
                <IconButton
                  size="small"
                  onClick={() => setGoingGoodExpanded(!goingGoodExpanded)}
                  sx={{ ml: 2 }}
                >
                  {goingGoodExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              </Box>
              <Collapse in={goingGoodExpanded}>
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
              </Collapse>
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
          </Box>
        </Box>
      </Box>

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
