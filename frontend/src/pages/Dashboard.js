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
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import { insightsAPI, todosAPI, pisAPI, iterationsAPI, storiesAPI, analyticsAPI, leavesAPI, holidaysAPI, employeesAPI } from '../services/api';
import { format, isPast, isToday, parseISO, differenceInCalendarDays, addDays, differenceInDays, startOfDay, isAfter, isBefore, getISOWeek, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, isWithinInterval } from 'date-fns';
import LinearProgress from '@mui/material/LinearProgress';

function Dashboard() {
  const [insights, setInsights] = useState({ goingGood: [], goingBad: [], suggestions: [] });
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPI, setCurrentPI] = useState(null);
  const [piProgress, setPiProgress] = useState(null);
  const [upcomingLeaves, setUpcomingLeaves] = useState([]);
  const [upcomingHolidays, setUpcomingHolidays] = useState([]);
  const [goingGoodExpanded, setGoingGoodExpanded] = useState(true);
  const [todoDialogOpen, setTodoDialogOpen] = useState(false);
  const [todoFormData, setTodoFormData] = useState({
    title: '',
    targetDate: '',
  });
  const [currentDateTime, setCurrentDateTime] = useState(new Date());
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [iterations, setIterations] = useState([]);
  const [allLeaves, setAllLeaves] = useState([]);
  const [allHolidays, setAllHolidays] = useState([]);
  const [employees, setEmployees] = useState([]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    // Update date and time every second
    const timer = setInterval(() => {
      setCurrentDateTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const today = startOfDay(new Date());
      const twoWeeks = addDays(today, 14);
      
      const [insightsRes, todosRes, pisRes, leavesRes, holidaysRes, employeesRes, iterationsRes] = await Promise.all([
        insightsAPI.getAll(),
        todosAPI.getAll(),
        pisAPI.getAll(),
        leavesAPI.getAll(),
        holidaysAPI.getAll(),
        employeesAPI.getAll(),
        iterationsAPI.getAll(),
      ]);
      setInsights(insightsRes.data);
      setTodos(todosRes.data);
      setIterations(iterationsRes.data || []);
      setAllLeaves(leavesRes.data || []);
      setAllHolidays(holidaysRes.data || []);
      setEmployees(employeesRes.data || []);
      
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

  // Calendar helper functions
  const getWeekNumber = (date) => {
    return getISOWeek(date);
  };

  const getCalendarDays = () => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
    const weeks = [];
    
    for (let i = 0; i < days.length; i += 7) {
      const week = days.slice(i, i + 7);
      const weekNumber = getWeekNumber(week[0]);
      weeks.push({ days: week, weekNumber });
    }
    
    return weeks;
  };

  const getDateEvents = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const events = {
      holidays: [],
      leaves: [],
      iterationStarts: [],
      iterationEnds: [],
      releaseWeeks: [],
    };

    // Check holidays
    allHolidays.forEach(holiday => {
      if (format(parseISO(holiday.date), 'yyyy-MM-dd') === dateStr) {
        events.holidays.push(holiday);
      }
    });

    // Check leaves
    allLeaves.forEach(leave => {
      const leaveStart = parseISO(leave.startDate);
      const leaveEnd = parseISO(leave.endDate);
      if (isWithinInterval(date, { start: leaveStart, end: leaveEnd })) {
        const employee = employees.find(e => e.id === leave.employeeId);
        events.leaves.push({ ...leave, employeeName: employee?.name || 'Unknown' });
      }
    });

    // Check iterations
    iterations.forEach(iteration => {
      const iterStart = parseISO(iteration.startDate);
      const iterEnd = parseISO(iteration.endDate);
      if (isSameDay(date, iterStart)) {
        events.iterationStarts.push(iteration);
      }
      if (isSameDay(date, iterEnd)) {
        events.iterationEnds.push(iteration);
      }
    });

    return events;
  };

  // Get iteration for a date
  const getIterationForDate = (date) => {
    return iterations.find(iteration => {
      const iterStart = parseISO(iteration.startDate);
      const iterEnd = parseISO(iteration.endDate);
      return isWithinInterval(date, { start: iterStart, end: iterEnd });
    });
  };

  // Generate a color for each iteration based on its number
  const getIterationColor = (iteration) => {
    if (!iteration) return null;
    // Create a consistent color palette for iterations
    const colors = [
      '#2563eb', // Blue
      '#10b981', // Green
      '#f59e0b', // Orange
      '#8b5cf6', // Purple
      '#ef4444', // Red
      '#06b6d4', // Cyan
      '#ec4899', // Pink
      '#84cc16', // Lime
      '#f97316', // Orange-red
      '#6366f1', // Indigo
    ];
    // Use iteration number to consistently assign colors
    const index = (iteration.iterationNumber - 1) % colors.length;
    return colors[index];
  };

  const getDateColor = (date) => {
    const events = getDateEvents(date);
    if (events.holidays.length > 0) return '#f59e0b'; // Orange for holidays
    if (events.leaves.length > 0) return '#8b5cf6'; // Purple for leaves
    return null;
  };

  const getSelectedDateDetails = () => {
    return getDateEvents(selectedDate);
  };

  const handlePreviousMonth = () => {
    setCalendarMonth(subMonths(calendarMonth, 1));
  };

  const handleNextMonth = () => {
    setCalendarMonth(addMonths(calendarMonth, 1));
  };

  const handleToday = () => {
    const today = new Date();
    setCalendarMonth(today);
    setSelectedDate(today);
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
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
        <Box>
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
        <Card
          sx={{
            p: 0,
            background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
            border: '1px solid',
            borderColor: 'rgba(15, 23, 42, 0.08)',
            borderRadius: 4,
            boxShadow: '0 8px 32px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)',
            minWidth: { xs: '100%', sm: '280px' },
            position: 'relative',
            overflow: 'hidden',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            '&:hover': {
              boxShadow: '0 12px 40px rgba(15, 23, 42, 0.12), 0 4px 12px rgba(15, 23, 42, 0.06)',
              transform: 'translateY(-2px)',
            },
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background: 'linear-gradient(90deg, #2563eb 0%, #6366f1 50%, #8b5cf6 100%)',
            },
          }}
        >
          <Box sx={{ p: 2.5 }}>
            {/* Time Display */}
            <Box 
              sx={{ 
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
              }}
            >
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: 2.5,
                  background: 'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                  minWidth: 40,
                  minHeight: 40,
                }}
              >
                <AccessTimeIcon sx={{ fontSize: 20 }} />
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                  variant="h4"
                  sx={{
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #2563eb 0%, #6366f1 50%, #8b5cf6 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                    fontFamily: '"Roboto Mono", "SF Mono", "Monaco", "Courier New", monospace',
                    letterSpacing: '0.05em',
                    fontSize: { xs: '1.75rem', sm: '2rem' },
                    lineHeight: 1.1,
                    mb: 0.25,
                  }}
                >
                  {format(currentDateTime, 'hh:mm')}
                </Typography>
                <Typography
                  variant="overline"
                  sx={{
                    fontWeight: 700,
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                    letterSpacing: '0.2em',
                    fontSize: '0.65rem',
                    display: 'block',
                    lineHeight: 1,
                  }}
                >
                  {format(currentDateTime, 'a')}
                </Typography>
              </Box>
            </Box>
          </Box>
        </Card>
      </Box>

      <Box sx={{ display: 'flex', gap: 3, flexDirection: { xs: 'column', md: 'row' } }}>
        {/* Left Side - PI Progress & Insights (70%) */}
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

            {/* Risks & Issues */}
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

            {/* AI-Powered Insights */}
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
                  No suggestions available at the moment.
                </Typography>
              )}
            </CardContent>
          </Card>
          </Box>
        </Box>

        {/* Right Side - Calendar, Upcoming Leaves/Holidays, Todo Notes, What's Going Good (30%) */}
        <Box sx={{ flex: { xs: '1', md: '0 0 30%' } }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Calendar with Week Numbers and Events */}
            <Card
              sx={{
                background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
                border: '1px solid',
                borderColor: 'rgba(15, 23, 42, 0.08)',
                borderRadius: 4,
                boxShadow: '0 8px 32px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)',
                overflow: 'hidden',
                position: 'relative',
                '&:hover': {
                  transform: 'none',
                  boxShadow: '0 8px 32px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)',
                  borderColor: 'rgba(15, 23, 42, 0.08)',
                  '&::before': {
                    opacity: 1,
                  },
                },
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '4px',
                  background: 'linear-gradient(90deg, #2563eb 0%, #6366f1 50%, #8b5cf6 100%)',
                  opacity: 1,
                },
              }}
            >
              <Box sx={{ p: 2 }}>
                {/* Calendar Header */}
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Box
                      sx={{
                        p: 1,
                        borderRadius: 2,
                        background: 'linear-gradient(135deg, #2563eb 0%, #6366f1 100%)',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)',
                      }}
                    >
                      <CalendarTodayIcon sx={{ fontSize: 18 }} />
                    </Box>
                    <Box>
                      <Typography
                        variant="h6"
                        sx={{
                          fontWeight: 700,
                          color: 'text.primary',
                          lineHeight: 1.2,
                          fontSize: '1rem',
                        }}
                      >
                        {format(calendarMonth, 'MMM yyyy')}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          fontSize: '0.65rem',
                          fontWeight: 600,
                        }}
                      >
                        {format(currentDateTime, 'dd')} {format(currentDateTime, 'EEEE')}
                      </Typography>
                    </Box>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <IconButton
                      size="small"
                      onClick={handlePreviousMonth}
                      sx={{
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        p: 0.5,
                        '&:hover': {
                          backgroundColor: 'rgba(37, 99, 235, 0.08)',
                          borderColor: 'primary.main',
                        },
                      }}
                    >
                      <ChevronLeftIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                    <Button
                      size="small"
                      onClick={handleToday}
                      sx={{
                        px: 1.5,
                        py: 0.5,
                        borderRadius: 1.5,
                        textTransform: 'none',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        border: '1px solid',
                        borderColor: 'divider',
                        color: 'text.primary',
                        minWidth: 'auto',
                        '&:hover': {
                          backgroundColor: 'rgba(37, 99, 235, 0.08)',
                          borderColor: 'primary.main',
                        },
                      }}
                    >
                      Today
                    </Button>
                    <IconButton
                      size="small"
                      onClick={handleNextMonth}
                      sx={{
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        p: 0.5,
                        '&:hover': {
                          backgroundColor: 'rgba(37, 99, 235, 0.08)',
                          borderColor: 'primary.main',
                        },
                      }}
                    >
                      <ChevronRightIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Box>
                </Box>

                {/* Calendar Grid */}
                <Box>
                  {/* Day Headers */}
                  <Box sx={{ display: 'grid', gridTemplateColumns: '40px repeat(7, 1fr)', gap: 0.5, mb: 0.5 }}>
                    <Box></Box>
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, idx) => (
                      <Typography
                        key={idx}
                        variant="caption"
                        sx={{
                          textAlign: 'center',
                          fontWeight: 700,
                          color: 'text.secondary',
                          fontSize: '0.65rem',
                          py: 0.5,
                        }}
                      >
                        {day}
                      </Typography>
                    ))}
                  </Box>

                  {/* Calendar Weeks */}
                  {getCalendarDays().map((week, weekIndex) => (
                    <Box
                      key={weekIndex}
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: '40px repeat(7, 1fr)',
                        gap: 0.5,
                        mb: 0.5,
                      }}
                    >
                      {/* Week Number */}
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          py: 0.5,
                          borderRadius: 1,
                          backgroundColor: 'rgba(37, 99, 235, 0.08)',
                          border: '1px solid',
                          borderColor: 'rgba(37, 99, 235, 0.15)',
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 800,
                            color: 'primary.dark',
                            fontSize: '0.75rem',
                            fontFamily: 'monospace',
                            letterSpacing: '0.02em',
                          }}
                        >
                          W{week.weekNumber}
                        </Typography>
                      </Box>

                      {/* Days */}
                      {week.days.map((day, dayIndex) => {
                        const isCurrentMonth = isSameMonth(day, calendarMonth);
                        const isTodayDate = isToday(day);
                        const isPastDate = isPast(day) && !isTodayDate;
                        const isSelected = isSameDay(day, selectedDate);
                        const dayOfWeek = day.getDay();
                        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6; // Sunday = 0, Saturday = 6
                        const events = getDateEvents(day);
                        const dateColor = getDateColor(day);
                        const iteration = getIterationForDate(day);
                        const iterationColor = iteration ? getIterationColor(iteration) : null;
                        const hasEvents = events.holidays.length > 0 || events.leaves.length > 0 || 
                                         events.iterationStarts.length > 0 || events.iterationEnds.length > 0;
                        
                        const tooltipContent = (
                          <Box sx={{ p: 0.5 }}>
                            <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                              {format(day, 'EEEE, MMMM dd, yyyy')}
                            </Typography>
                            {events.holidays.length > 0 && (
                              <Box>
                                <Typography variant="caption" sx={{ fontWeight: 600, color: '#f59e0b' }}>
                                  Holidays:
                                </Typography>
                                {events.holidays.map((h, i) => (
                                  <Typography key={i} variant="caption" sx={{ display: 'block', ml: 1 }}>
                                    • {h.name}
                                  </Typography>
                                ))}
                              </Box>
                            )}
                            {events.iterationStarts.length > 0 && (
                              <Box>
                                <Typography variant="caption" sx={{ fontWeight: 600, color: '#10b981' }}>
                                  Iteration Start:
                                </Typography>
                                {events.iterationStarts.map((iter, i) => (
                                  <Typography key={i} variant="caption" sx={{ display: 'block', ml: 1 }}>
                                    • ITR{iter.iterationNumber}
                                  </Typography>
                                ))}
                              </Box>
                            )}
                            {events.iterationEnds.length > 0 && (
                              <Box>
                                <Typography variant="caption" sx={{ fontWeight: 600, color: '#ef4444' }}>
                                  Iteration End:
                                </Typography>
                                {events.iterationEnds.map((iter, i) => (
                                  <Typography key={i} variant="caption" sx={{ display: 'block', ml: 1 }}>
                                    • ITR{iter.iterationNumber}
                                  </Typography>
                                ))}
                              </Box>
                            )}
                            {events.leaves.length > 0 && (
                              <Box>
                                <Typography variant="caption" sx={{ fontWeight: 600, color: '#8b5cf6' }}>
                                  Leaves:
                                </Typography>
                                {events.leaves.map((leave, i) => (
                                  <Typography key={i} variant="caption" sx={{ display: 'block', ml: 1 }}>
                                    • {leave.employeeName} ({leave.type})
                                  </Typography>
                                ))}
                              </Box>
                            )}
                          </Box>
                        );
                        
                        return (
                          <Tooltip key={dayIndex} title={hasEvents ? tooltipContent : format(day, 'EEEE, MMMM dd, yyyy')} arrow>
                            <Box
                              onClick={() => setSelectedDate(day)}
                              sx={{
                                aspectRatio: '1',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: 1.5,
                                border: '1.5px solid',
                                borderColor: isTodayDate
                                  ? 'primary.dark'
                                  : isSelected 
                                  ? 'primary.main' 
                                  : dateColor || 'rgba(15, 23, 42, 0.08)',
                                ...(iterationColor && !isWeekend && {
                                  borderBottom: `3px solid ${iterationColor}`,
                                }),
                                backgroundColor: isTodayDate
                                  ? 'primary.dark'
                                  : isSelected
                                  ? 'rgba(37, 99, 235, 0.1)'
                                  : dateColor
                                  ? `${dateColor}15`
                                  : isWeekend && !isPastDate
                                  ? 'rgba(15, 23, 42, 0.05)'
                                  : isPastDate
                                  ? 'rgba(15, 23, 42, 0.02)'
                                  : 'transparent',
                                transition: 'all 0.2s ease',
                                cursor: 'pointer',
                                position: 'relative',
                              }}
                            >
                              <Typography
                                variant="caption"
                                sx={{
                                  fontWeight: isSelected ? 800 : isCurrentMonth ? 600 : 400,
                                  color: isTodayDate
                                    ? '#ffffff'
                                    : isSelected
                                    ? 'primary.main'
                                    : isWeekend && isCurrentMonth
                                    ? 'rgba(15, 23, 42, 0.5)'
                                    : isCurrentMonth
                                    ? 'text.primary'
                                    : 'text.disabled',
                                  fontSize: isTodayDate ? '1.05rem' : '0.7rem',
                                }}
                              >
                                {format(day, 'd')}
                              </Typography>
                              {hasEvents && (
                                <Box
                                  sx={{
                                    position: 'absolute',
                                    bottom: 2,
                                    display: 'flex',
                                    gap: 0.25,
                                  }}
                                >
                                  {events.holidays.length > 0 && (
                                    <Box
                                      sx={{
                                        width: 3,
                                        height: 3,
                                        borderRadius: '50%',
                                        backgroundColor: '#f59e0b',
                                      }}
                                    />
                                  )}
                                  {events.iterationEnds.length > 0 && (
                                    <Box
                                      sx={{
                                        width: 3,
                                        height: 3,
                                        borderRadius: '50%',
                                        backgroundColor: '#ef4444',
                                      }}
                                    />
                                  )}
                                  {events.leaves.length > 0 && (
                                    <Box
                                      sx={{
                                        width: 3,
                                        height: 3,
                                        borderRadius: '50%',
                                        backgroundColor: '#8b5cf6',
                                      }}
                                    />
                                  )}
                                </Box>
                              )}
                            </Box>
                          </Tooltip>
                        );
                      })}
                    </Box>
                  ))}
                </Box>
              </Box>
            </Card>

            {/* Selected Date Details */}
            {(() => {
              const details = getSelectedDateDetails();
              const hasDetails = details.holidays.length > 0 || details.leaves.length > 0 || 
                                details.iterationStarts.length > 0 || details.iterationEnds.length > 0;
              
              if (!hasDetails) return null;
              
              return (
                <Card
                  sx={{
                    background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
                    border: '1px solid',
                    borderColor: 'rgba(15, 23, 42, 0.08)',
                    borderRadius: 4,
                    boxShadow: '0 8px 32px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <Box sx={{ p: 2 }}>
                    <Typography
                      variant="subtitle1"
                      sx={{
                        fontWeight: 700,
                        color: 'text.primary',
                        mb: 1.5,
                        fontSize: '0.875rem',
                      }}
                    >
                      {format(selectedDate, 'MMM dd, yyyy')}
                    </Typography>
                    
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                      {details.holidays.length > 0 && (
                        <Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                            <EventIcon sx={{ color: '#f59e0b', fontSize: 16 }} />
                            <Typography variant="caption" sx={{ fontWeight: 700, color: '#f59e0b', fontSize: '0.7rem' }}>
                              Holidays
                            </Typography>
                          </Box>
                          {details.holidays.map((holiday, i) => (
                            <Chip
                              key={i}
                              label={holiday.name}
                              size="small"
                              sx={{
                                mr: 0.5,
                                mb: 0.5,
                                backgroundColor: '#fef3c7',
                                color: '#92400e',
                                fontWeight: 600,
                                fontSize: '0.65rem',
                                height: '20px',
                              }}
                            />
                          ))}
                        </Box>
                      )}
                      
                      {details.iterationStarts.length > 0 && (
                        <Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                            <PlayArrowIcon sx={{ color: '#10b981', fontSize: 16 }} />
                            <Typography variant="caption" sx={{ fontWeight: 700, color: '#10b981', fontSize: '0.7rem' }}>
                              Iteration Starts
                            </Typography>
                          </Box>
                          {details.iterationStarts.map((iter, i) => (
                            <Chip
                              key={i}
                              icon={<PlayArrowIcon sx={{ fontSize: 12 }} />}
                              label={`ITR${iter.iterationNumber}`}
                              size="small"
                              sx={{
                                mr: 0.5,
                                mb: 0.5,
                                backgroundColor: '#d1fae5',
                                color: '#065f46',
                                fontWeight: 600,
                                fontSize: '0.65rem',
                                height: '20px',
                              }}
                            />
                          ))}
                        </Box>
                      )}
                      
                      {details.iterationEnds.length > 0 && (
                        <Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                            <StopIcon sx={{ color: '#ef4444', fontSize: 16 }} />
                            <Typography variant="caption" sx={{ fontWeight: 700, color: '#ef4444', fontSize: '0.7rem' }}>
                              Iteration Ends
                            </Typography>
                          </Box>
                          {details.iterationEnds.map((iter, i) => (
                            <Chip
                              key={i}
                              icon={<StopIcon sx={{ fontSize: 12 }} />}
                              label={`ITR${iter.iterationNumber}`}
                              size="small"
                              sx={{
                                mr: 0.5,
                                mb: 0.5,
                                backgroundColor: '#fee2e2',
                                color: '#991b1b',
                                fontWeight: 600,
                                fontSize: '0.65rem',
                                height: '20px',
                              }}
                            />
                          ))}
                        </Box>
                      )}
                      
                      {details.leaves.length > 0 && (
                        <Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                            <PersonIcon sx={{ color: '#8b5cf6', fontSize: 16 }} />
                            <Typography variant="caption" sx={{ fontWeight: 700, color: '#8b5cf6', fontSize: '0.7rem' }}>
                              Leaves
                            </Typography>
                          </Box>
                          {details.leaves.map((leave, i) => (
                            <Chip
                              key={i}
                              icon={<PersonIcon sx={{ fontSize: 12 }} />}
                              label={`${leave.employeeName}`}
                              size="small"
                              sx={{
                                mr: 0.5,
                                mb: 0.5,
                                backgroundColor: '#ede9fe',
                                color: '#5b21b6',
                                fontWeight: 600,
                                fontSize: '0.65rem',
                                height: '20px',
                              }}
                            />
                          ))}
                        </Box>
                      )}
                    </Box>
                  </Box>
                </Card>
              );
            })()}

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

            {/* What's Going Good */}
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
