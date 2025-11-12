import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  CircularProgress,
  Alert,
  Chip,
  Collapse,
  Card,
  CardContent,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import CloseIcon from '@mui/icons-material/Close';
import { epicsAPI, storiesAPI, iterationsAPI, pisAPI } from '../services/api';
import { format, getISOWeek, parseISO, eachDayOfInterval, differenceInCalendarDays } from 'date-fns';

// Epic status colors
const epicStatusColors = {
  planned: 'default',
  active: 'primary',
  completed: 'success',
  onHold: 'warning',
};

// Story status colors
const storyStatusColors = {
  backlog: 'default',
  planned: 'warning',
  inProgress: 'primary',
  completed: 'success',
};

const priorityLabels = {
  1: 'Critical',
  2: 'High',
  3: 'Medium',
  4: 'Low',
  5: 'Very Low',
};

function EpicsPage() {
  const [epics, setEpics] = useState([]);
  const [stories, setStories] = useState([]);
  const [iterations, setIterations] = useState([]);
  const [pis, setPis] = useState([]);
  const [expandedEpics, setExpandedEpics] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);
  const [dependencies, setDependencies] = useState([]);
  const [loadingDependencies, setLoadingDependencies] = useState(false);
  const [addDependencyOpen, setAddDependencyOpen] = useState(false);
  const [dependencyTarget, setDependencyTarget] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    priority: 3,
    startDate: '',
    endDate: '',
    status: 'planned',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [epicsRes, storiesRes, pisRes] = await Promise.all([
        epicsAPI.getAll(),
        storiesAPI.getAll(),
        pisAPI.getAll(),
      ]);
      setEpics(epicsRes.data);
      setStories(storiesRes.data);
      setPis(pisRes.data);
      
      // Fetch all iterations
      const allIterations = [];
      for (const pi of pisRes.data) {
        const iterRes = await iterationsAPI.getAll(pi.id);
        allIterations.push(...iterRes.data);
      }
      setIterations(allIterations);
    } catch (error) {
      setError('Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  const toggleEpic = (epicId) => {
    const newExpanded = new Set(expandedEpics);
    if (newExpanded.has(epicId)) {
      newExpanded.delete(epicId);
    } else {
      newExpanded.add(epicId);
    }
    setExpandedEpics(newExpanded);
  };

  const getEpicStories = (epicId) => {
    return stories.filter(story => story.epicId === epicId);
  };

  // Calculate epic status based on story statuses
  const calculateEpicStatus = (epicId) => {
    const epicStories = getEpicStories(epicId);
    if (epicStories.length === 0) {
      return 'planned'; // Default for epics with no stories
    }

    const statusCounts = epicStories.reduce((acc, story) => {
      acc[story.status] = (acc[story.status] || 0) + 1;
      return acc;
    }, {});

    // If all stories are completed, epic is completed
    if (statusCounts.completed === epicStories.length) {
      return 'completed';
    }

    // If any story is in progress, epic is active
    if (statusCounts.inProgress > 0) {
      return 'active';
    }

    // If any story is planned, epic is active (work has started)
    if (statusCounts.planned > 0) {
      return 'active';
    }

    // If all stories are in backlog, epic is planned
    if (statusCounts.backlog === epicStories.length) {
      return 'planned';
    }

    // Default to active if mixed statuses
    return 'active';
  };

  // Get the effective status for display (calculated based on stories)
  const getEpicDisplayStatus = (epic) => {
    // Always calculate based on stories for accurate reflection
    return calculateEpicStatus(epic.id);
  };

  // Check if manual status differs from calculated
  const hasManualStatusOverride = (epic) => {
    const calculated = calculateEpicStatus(epic.id);
    return epic.status && epic.status !== calculated;
  };

  // Get status color helper
  const getStoryStatusColor = (status) => {
    return storyStatusColors[status] || 'default';
  };

  const handleOpen = async (epic = null) => {
    if (epic) {
      setEditing(epic);
      setFormData({
        name: epic.name,
        description: epic.description || '',
        priority: epic.priority,
        startDate: epic.startDate || '',
        endDate: epic.endDate || '',
        status: epic.status,
      });
      // Load dependencies
      await loadDependencies(epic.id);
    } else {
      setEditing(null);
      setFormData({
        name: '',
        description: '',
        priority: 3,
        startDate: '',
        endDate: '',
        status: 'planned',
      });
      setDependencies([]);
    }
    setOpen(true);
  };

  const loadDependencies = async (epicId) => {
    try {
      setLoadingDependencies(true);
      const response = await epicsAPI.getDependencies(epicId);
      setDependencies(response.data || []);
    } catch (error) {
      console.error('Failed to load dependencies:', error);
      setDependencies([]);
    } finally {
      setLoadingDependencies(false);
    }
  };

  const handleAddDependency = async () => {
    if (!editing || !dependencyTarget) return;
    
    try {
      await epicsAPI.addDependency(editing.id, dependencyTarget);
      await loadDependencies(editing.id);
      setAddDependencyOpen(false);
      setDependencyTarget('');
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to add dependency');
    }
  };

  const handleRemoveDependency = async (dependencyId) => {
    if (!editing) return;
    
    try {
      await epicsAPI.removeDependency(editing.id, dependencyId);
      await loadDependencies(editing.id);
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to remove dependency');
    }
  };

  const handleClose = () => {
    setOpen(false);
    setEditing(null);
    setError(null);
  };

  const handleSubmit = async () => {
    try {
      setError(null);
      if (editing) {
        await epicsAPI.update(editing.id, formData);
      } else {
        await epicsAPI.create(formData);
      }
      handleClose();
      fetchData();
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to save epic');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this epic?')) {
      try {
        await epicsAPI.delete(id);
        fetchData();
      } catch (error) {
        setError('Failed to delete epic');
      }
    }
  };

  // Helper function to calculate year week number
  const getYearWeekNumber = (startDate, endDate) => {
    if (!startDate) return '-';
    try {
      const start = parseISO(startDate);
      const startWeek = getISOWeek(start);
      
      if (!endDate) {
        return `Week.${startWeek}`;
      }
      
      const end = parseISO(endDate);
      const endWeek = getISOWeek(end);
      
      if (startWeek === endWeek) {
        return `Week.${startWeek}`;
      }
      
      return `Week.${startWeek} - Week.${endWeek}`;
    } catch (error) {
      return '-';
    }
  };

  // Helper function to get epic dates (from epic or calculated from stories)
  const getEpicDates = (epic) => {
    const epicStories = getEpicStories(epic.id);
    
    // If epic has explicit dates, use them
    if (epic.startDate && epic.endDate) {
      return { startDate: epic.startDate, endDate: epic.endDate };
    }
    
    // Otherwise, calculate from stories
    if (epicStories.length === 0) {
      return { startDate: null, endDate: null };
    }
    
    const storiesWithDates = epicStories.filter(s => s.startDate && s.endDate);
    if (storiesWithDates.length === 0) {
      return { startDate: null, endDate: null };
    }
    
    // Find earliest start date and latest end date
    let earliestStart = null;
    let latestEnd = null;
    
    for (const story of storiesWithDates) {
      try {
        const storyStart = parseISO(story.startDate);
        const storyEnd = parseISO(story.endDate);
        
        if (!earliestStart || storyStart < earliestStart) {
          earliestStart = storyStart;
        }
        if (!latestEnd || storyEnd > latestEnd) {
          latestEnd = storyEnd;
        }
      } catch (error) {
        // Skip invalid dates
      }
    }
    
    return {
      startDate: earliestStart ? format(earliestStart, 'yyyy-MM-dd') : null,
      endDate: latestEnd ? format(latestEnd, 'yyyy-MM-dd') : null,
    };
  };

  // Helper function to find iterations that overlap with epic dates
  const getEpicIterations = (epic) => {
    const dates = getEpicDates(epic);
    if (!dates.startDate || !dates.endDate) return [];
    
    try {
      const epicStart = parseISO(dates.startDate);
      const epicEnd = parseISO(dates.endDate);
      
      return iterations.filter(iter => {
        const iterStart = parseISO(iter.startDate);
        const iterEnd = parseISO(iter.endDate);
        
        // Check if iteration overlaps with epic
        return (iterStart <= epicEnd && iterEnd >= epicStart);
      });
    } catch (error) {
      return [];
    }
  };

  // Helper function to calculate iteration week number (based on working days)
  const getEpicIterationWeekNumber = (epicStartDate, epicEndDate, iteration) => {
    if (!epicStartDate || !iteration) return null;
    try {
      const epicStart = parseISO(epicStartDate);
      const iterationStart = parseISO(iteration.startDate);
      
      // Calculate working days from iteration start to epic start
      let startWorkingDays = 0;
      const startDays = eachDayOfInterval({ start: iterationStart, end: epicStart });
      
      for (const day of startDays) {
        const dayOfWeek = day.getDay();
        // Skip weekends (0 = Sunday, 6 = Saturday)
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          startWorkingDays++;
        }
      }
      
      // Calculate start week number (1-indexed, 5 working days per week)
      const startWeekNumber = Math.ceil(startWorkingDays / 5);
      
      // If no end date or same as start date, return single week
      if (!epicEndDate || epicStartDate === epicEndDate) {
        return startWeekNumber;
      }
      
      // Calculate end week number
      const epicEnd = parseISO(epicEndDate);
      let endWorkingDays = 0;
      const endDays = eachDayOfInterval({ start: iterationStart, end: epicEnd });
      
      for (const day of endDays) {
        const dayOfWeek = day.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          endWorkingDays++;
        }
      }
      
      const endWeekNumber = Math.ceil(endWorkingDays / 5);
      
      if (startWeekNumber === endWeekNumber) {
        return startWeekNumber;
      }
      
      return { start: startWeekNumber, end: endWeekNumber };
    } catch (error) {
      return null;
    }
  };

  // Helper function to format iteration with week numbers
  const formatEpicIteration = (epic) => {
    const dates = getEpicDates(epic);
    const epicIterations = getEpicIterations(epic);
    
    if (epicIterations.length === 0) {
      return '-';
    }
    
    if (epicIterations.length === 1) {
      const iter = epicIterations[0];
      const weekInfo = getEpicIterationWeekNumber(dates.startDate, dates.endDate, iter);
      
      if (weekInfo) {
        if (typeof weekInfo === 'number') {
          return `ITR${iter.iterationNumber}.${weekInfo}`;
        } else {
          return `ITR${iter.iterationNumber}.${weekInfo.start}-${weekInfo.end}`;
        }
      }
      return `ITR${iter.iterationNumber}`;
    }
    
    // Multiple iterations
    const sortedIters = epicIterations.sort((a, b) => 
      new Date(a.startDate) - new Date(b.startDate)
    );
    
    const firstIter = sortedIters[0];
    const lastIter = sortedIters[sortedIters.length - 1];
    
    // Calculate week for first iteration
    const firstWeekInfo = getEpicIterationWeekNumber(dates.startDate, dates.endDate, firstIter);
    
    // Calculate week for last iteration (use end date)
    const lastWeekInfo = getEpicIterationWeekNumber(dates.endDate, dates.endDate, lastIter);
    
    let startText = `ITR${firstIter.iterationNumber}`;
    if (firstWeekInfo) {
      if (typeof firstWeekInfo === 'number') {
        startText = `ITR${firstIter.iterationNumber}.${firstWeekInfo}`;
      } else {
        startText = `ITR${firstIter.iterationNumber}.${firstWeekInfo.start}`;
      }
    }
    
    let endText = `ITR${lastIter.iterationNumber}`;
    if (lastWeekInfo) {
      if (typeof lastWeekInfo === 'number') {
        endText = `ITR${lastIter.iterationNumber}.${lastWeekInfo}`;
      } else {
        endText = `ITR${lastIter.iterationNumber}.${lastWeekInfo.start}`;
      }
    }
    
    if (firstIter.id === lastIter.id) {
      if (firstWeekInfo && typeof firstWeekInfo === 'object') {
        return `ITR${firstIter.iterationNumber}.${firstWeekInfo.start}-${firstWeekInfo.end}`;
      }
      return startText;
    }
    
    return `${startText} - ${endText}`;
  };

  // Helper function to calculate days
  const getDays = (startDate, endDate) => {
    if (!startDate || !endDate) return '-';
    try {
      const start = parseISO(startDate);
      const end = parseISO(endDate);
      const days = differenceInCalendarDays(end, start) + 1;
      return `${days} days`;
    } catch (error) {
      return '-';
    }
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
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Epics</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleOpen()}>
          Add Epic
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Priority</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Iteration</TableCell>
              <TableCell>Year Week</TableCell>
              <TableCell>Days</TableCell>
              <TableCell>Start Date</TableCell>
              <TableCell>End Date</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {epics.map((epic) => (
              <React.Fragment key={epic.id}>
                <TableRow>
                  <TableCell>
                  <Box display="flex" alignItems="center" gap={1}>
                    <IconButton size="small" onClick={() => toggleEpic(epic.id)}>
                      {expandedEpics.has(epic.id) ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    </IconButton>
                    <Typography component="span" sx={{ fontWeight: 600 }}>
                      {epic.name}
                    </Typography>
                  </Box>
                </TableCell>
                <TableCell>{epic.description || '-'}</TableCell>
                <TableCell>
                  <Chip label={`P${epic.priority}`} size="small" color="primary" variant="outlined" />
                </TableCell>
                <TableCell>
                  <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                    <Chip 
                      label={getEpicDisplayStatus(epic)} 
                      color={epicStatusColors[getEpicDisplayStatus(epic)]} 
                      size="small" 
                      title="Status calculated from story statuses"
                    />
                    {hasManualStatusOverride(epic) && (
                      <Chip 
                        label={`Manual: ${epic.status}`} 
                        color={epicStatusColors[epic.status] || 'default'} 
                        size="small" 
                        variant="outlined"
                        title="Manually set status (differs from calculated)"
                      />
                    )}
                    {/* Show story status summary */}
                    {(() => {
                      const epicStories = getEpicStories(epic.id);
                      if (epicStories.length > 0) {
                        const completed = epicStories.filter(s => s.status === 'completed').length;
                        const inProgress = epicStories.filter(s => s.status === 'inProgress').length;
                        const planned = epicStories.filter(s => s.status === 'planned').length;
                        const backlog = epicStories.filter(s => s.status === 'backlog').length;
                        return (
                          <Chip 
                            label={`${completed}/${epicStories.length} done`}
                            size="small"
                            variant="outlined"
                            color={completed === epicStories.length ? 'success' : 'default'}
                            title={`Stories: ${completed} completed, ${inProgress} in progress, ${planned} planned, ${backlog} backlog`}
                          />
                        );
                      }
                      return null;
                    })()}
                  </Box>
                </TableCell>
                <TableCell>{formatEpicIteration(epic)}</TableCell>
                <TableCell>{(() => {
                  const dates = getEpicDates(epic);
                  return getYearWeekNumber(dates.startDate, dates.endDate);
                })()}</TableCell>
                <TableCell>{(() => {
                  const dates = getEpicDates(epic);
                  return getDays(dates.startDate, dates.endDate);
                })()}</TableCell>
                <TableCell>{(() => {
                  const dates = getEpicDates(epic);
                  return dates.startDate ? format(new Date(dates.startDate), 'MMM dd, yyyy') : '-';
                })()}</TableCell>
                <TableCell>{(() => {
                  const dates = getEpicDates(epic);
                  return dates.endDate ? format(new Date(dates.endDate), 'MMM dd, yyyy') : '-';
                })()}</TableCell>
                <TableCell align="right">
                  <IconButton size="small" onClick={() => handleOpen(epic)}>
                    <EditIcon />
                  </IconButton>
                  <IconButton size="small" onClick={() => handleDelete(epic.id)}>
                    <DeleteIcon />
                  </IconButton>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={10}>
                  <Collapse in={expandedEpics.has(epic.id)} timeout="auto" unmountOnExit>
                    <Box sx={{ margin: 2 }}>
                      <Typography variant="h6" gutterBottom>
                        Stories ({getEpicStories(epic.id).length})
                      </Typography>
                      {getEpicStories(epic.id).length > 0 ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          {getEpicStories(epic.id).map((story) => (
                            <Card key={story.id} variant="outlined">
                              <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                                <Box display="flex" justifyContent="space-between" alignItems="flex-start">
                                  <Box>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                                      {story.name}
                                    </Typography>
                                    {story.description && (
                                      <Typography variant="body2" color="textSecondary">
                                        {story.description}
                                      </Typography>
                                    )}
                                    <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                                      {story.storyPoints && (
                                        <Chip label={`${story.storyPoints} SP`} size="small" />
                                      )}
                                      {story.estimatedHours && (
                                        <Chip label={`${story.estimatedHours}h`} size="small" variant="outlined" />
                                      )}
                                      <Chip label={`P${story.priority}`} size="small" color="primary" variant="outlined" />
                                      <Chip 
                                        label={story.status} 
                                        size="small" 
                                        color={getStoryStatusColor(story.status)} 
                                      />
                                    </Box>
                                  </Box>
                                </Box>
                              </CardContent>
                            </Card>
                          ))}
                        </Box>
                      ) : (
                        <Typography variant="body2" color="textSecondary">
                          No stories assigned to this epic yet.
                        </Typography>
                      )}
                    </Box>
                  </Collapse>
                </TableCell>
              </TableRow>
            </React.Fragment>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit Epic' : 'Add Epic'}</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="Name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              margin="normal"
              required
            />
            <TextField
              fullWidth
              label="Description"
              multiline
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              margin="normal"
            />
            <TextField
              fullWidth
              label="Priority"
              type="number"
              value={formData.priority}
              onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
              margin="normal"
              inputProps={{ min: 1 }}
              required
              helperText="Enter priority as an integer (lower number = higher priority)"
            />
            <TextField
              fullWidth
              select
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              margin="normal"
            >
              <MenuItem value="planned">Planned</MenuItem>
              <MenuItem value="active">Active</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="onHold">On Hold</MenuItem>
            </TextField>
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={formData.startDate}
              onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={formData.endDate}
              onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
            />
            
            {editing && (
              <Box sx={{ mt: 3, p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                  <Typography variant="h6">Dependencies</Typography>
                  <Button
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => setAddDependencyOpen(true)}
                  >
                    Add Dependency
                  </Button>
                </Box>
                
                {loadingDependencies ? (
                  <CircularProgress size={24} />
                ) : (
                  <Box>
                    {dependencies && dependencies.length > 0 ? (
                      <Box display="flex" flexWrap="wrap" gap={1}>
                        {dependencies.map((dep) => (
                          <Chip
                            key={dep.id}
                            label={dep.name}
                            onDelete={() => handleRemoveDependency(dep.id)}
                            deleteIcon={<CloseIcon />}
                            color="primary"
                            variant="outlined"
                            size="small"
                          />
                        ))}
                      </Box>
                    ) : (
                      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                        No dependencies. This epic will be planned only after its dependencies are completed.
                      </Typography>
                    )}
                  </Box>
                )}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancel</Button>
          <Button onClick={handleSubmit} variant="contained">
            {editing ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Dependency Dialog */}
      <Dialog open={addDependencyOpen} onClose={() => setAddDependencyOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Epic Dependency</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <FormControl fullWidth margin="normal">
              <InputLabel>Depends On Epic</InputLabel>
              <Select
                value={dependencyTarget}
                onChange={(e) => setDependencyTarget(e.target.value)}
                label="Depends On Epic"
              >
                {epics
                  .filter(e => e.id !== editing?.id)
                  .map(epic => (
                    <MenuItem key={epic.id} value={epic.id}>
                      {epic.name}
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>
            
            <Alert severity="info" sx={{ mt: 2 }}>
              This epic will only be planned after all stories in the selected epic are completed.
            </Alert>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddDependencyOpen(false)}>Cancel</Button>
          <Button onClick={handleAddDependency} variant="contained" disabled={!dependencyTarget}>
            Add
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default EpicsPage;

