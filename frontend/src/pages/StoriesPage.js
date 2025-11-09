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
  TableSortLabel,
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
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ClearAllIcon from '@mui/icons-material/ClearAll';
import LinkIcon from '@mui/icons-material/Link';
import CloseIcon from '@mui/icons-material/Close';
import DownloadIcon from '@mui/icons-material/Download';
import * as XLSX from 'xlsx';
import { getISOWeek, parseISO, eachDayOfInterval } from 'date-fns';
import { storiesAPI, epicsAPI, employeesAPI, iterationsAPI, pisAPI, autoAssignAPI } from '../services/api';

function StoriesPage() {
  const [stories, setStories] = useState([]);
  const [epics, setEpics] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [iterations, setIterations] = useState([]);
  const [pis, setPis] = useState([]);
  const [selectedPI, setSelectedPI] = useState('');
  const [selectedIteration, setSelectedIteration] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [autoPlanningStoryId, setAutoPlanningStoryId] = useState(null);
  const [dependencies, setDependencies] = useState({ stories: [], epics: [] });
  const [loadingDependencies, setLoadingDependencies] = useState(false);
  const [addDependencyOpen, setAddDependencyOpen] = useState(false);
  const [dependencyType, setDependencyType] = useState('story'); // 'story' or 'epic'
  const [dependencyTarget, setDependencyTarget] = useState('');
  const [sortBy, setSortBy] = useState(null);
  const [sortOrder, setSortOrder] = useState('asc');
  const [formData, setFormData] = useState({
    epicId: '',
    name: '',
    description: '',
    storyPoints: '',
    priority: 3,
    status: 'backlog',
    assigneeId: '',
    iterationId: '',
    taskType: 'development',
    estimatedHours: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [storiesRes, epicsRes, employeesRes] = await Promise.all([
        storiesAPI.getAll(),
        epicsAPI.getAll(),
        employeesAPI.getAll(),
      ]);
      setStories(storiesRes.data);
      setEpics(epicsRes.data);
      setEmployees(employeesRes.data);
      
      // Fetch all iterations and PIs
      const allIterations = [];
      const pisRes = await pisAPI.getAll();
      setPis(pisRes.data);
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

  const handleOpen = async (story = null) => {
    if (story) {
      setEditing(story);
      setFormData({
        epicId: story.epicId || '',
        name: story.name,
        description: story.description || '',
        storyPoints: story.storyPoints || '',
        priority: story.priority,
        status: story.status,
        assigneeId: story.assigneeId || '',
        iterationId: story.iterationId || '',
        taskType: story.taskType,
        estimatedHours: story.estimatedHours || '',
        assigneeLocked: story.assigneeLocked || false,
      });
      // Load dependencies
      await loadDependencies(story.id);
    } else {
      setEditing(null);
      setFormData({
        epicId: '',
        name: '',
        description: '',
        storyPoints: '',
        priority: 3,
        status: 'backlog',
        assigneeId: '',
        iterationId: '',
        taskType: 'development',
        estimatedHours: '',
      });
      setDependencies({ stories: [], epics: [] });
    }
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    setEditing(null);
    setError(null);
  };

  const handleSubmit = async () => {
    try {
      setError(null);
      const data = {
        ...formData,
        epicId: formData.epicId || null,
        storyPoints: formData.storyPoints ? parseInt(formData.storyPoints) : null,
        priority: parseInt(formData.priority),
        assigneeId: formData.assigneeId || null,
        iterationId: formData.iterationId || null,
        estimatedHours: formData.estimatedHours ? parseFloat(formData.estimatedHours) : null,
        assigneeLocked: formData.assigneeLocked || false,
      };
      
      if (editing) {
        await storiesAPI.update(editing.id, { ...data, assigneeLocked: editing.assigneeLocked || false });
      } else {
        await storiesAPI.create(data);
      }
      handleClose();
      fetchData();
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to save story');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this story?')) {
      try {
        await storiesAPI.delete(id);
        fetchData();
      } catch (error) {
        setError('Failed to delete story');
      }
    }
  };

  const handleToggleLock = async (story) => {
    try {
      const newLockedState = !story.assigneeLocked;
      await storiesAPI.update(story.id, {
        ...story,
        assigneeLocked: newLockedState,
      });
      fetchData();
    } catch (error) {
      setError('Failed to toggle lock');
    }
  };

  const loadDependencies = async (storyId) => {
    try {
      setLoadingDependencies(true);
      const response = await storiesAPI.getDependencies(storyId);
      setDependencies(response.data || { stories: [], epics: [] });
    } catch (error) {
      console.error('Failed to load dependencies:', error);
      setDependencies({ stories: [], epics: [] });
    } finally {
      setLoadingDependencies(false);
    }
  };

  const handleAddDependency = async () => {
    if (!editing || !dependencyTarget) return;
    
    try {
      if (dependencyType === 'story') {
        await storiesAPI.addDependency(editing.id, dependencyTarget);
      } else {
        await storiesAPI.addEpicDependency(editing.id, dependencyTarget);
      }
      await loadDependencies(editing.id);
      setAddDependencyOpen(false);
      setDependencyTarget('');
      setDependencyType('story');
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to add dependency');
    }
  };

  const handleRemoveDependency = async (dependencyId, type) => {
    if (!editing) return;
    
    try {
      await storiesAPI.removeDependency(editing.id, dependencyId, type);
      await loadDependencies(editing.id);
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to remove dependency');
    }
  };

  const handleAutoPlan = async (story) => {
    if (story.status === 'backlog' || story.status === 'completed') {
      setError('Cannot auto-plan story in backlog or completed status');
      return;
    }

    if (story.assigneeLocked) {
      setError('Cannot auto-plan story with locked assignee');
      return;
    }

    setAutoPlanningStoryId(story.id);
    setError(null);
    setSuccessMessage(null);

    try {
      // Pass the story's current assigneeId and iterationId as constraints
      // The API will respect these if they exist
      const response = await autoAssignAPI.assignStory(
        story.id,
        story.assigneeId || null,
        story.iterationId || null
      );

      if (response.data.assigned) {
        setSuccessMessage(`Story "${story.name}" assigned successfully! ${response.data.assignment.dayInfo}`);
        fetchData();
      } else {
        setError(response.data.message || 'Could not assign story');
      }
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.response?.data?.message || 'Failed to auto-plan story';
      setError(errorMessage);
    } finally {
      setAutoPlanningStoryId(null);
    }
  };

  const handleAutoAssign = async () => {
    try {
      setError(null);
      setSuccessMessage(null);
      
      if (!selectedPI && !selectedIteration) {
        setError('Please select a PI or Iteration for auto-assignment');
        return;
      }
      
      const response = await autoAssignAPI.assignStories(selectedPI || null, selectedIteration || null);
      
      if (response.data.assignments.length > 0) {
        const assignmentsList = response.data.assignments.map(a => 
          `${a.storyName} → ${a.employeeName} (${a.dayInfo || 'N/A'})`
        ).join('\n');
        setSuccessMessage(
          `Successfully assigned ${response.data.assignments.length} stories:\n${assignmentsList}\n\n` +
          `${response.data.unassigned || 0} stories could not be assigned.`
        );
      } else {
        // Show detailed error if nothing was assigned
        const unassignedReasons = response.data.unassignedStories?.map(s => `${s.storyName}: ${s.reason}`).join(', ') || 'Unknown reason';
        
        setError(
          `No stories could be assigned. ${response.data.unassigned || 0} stories were considered.\n\n` +
          `Unassigned reasons: ${unassignedReasons}\n\n` +
          `Please check:\n` +
          `- Stories have estimated hours or story points\n` +
          `- Employees have available capacity\n` +
          `- Employee start dates are valid`
        );
      }
      
      fetchData();
      if (response.data.assignments.length > 0) {
        setTimeout(() => setSuccessMessage(null), 8000);
      }
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to auto-assign stories');
    }
  };

  const handleClearAssignments = async () => {
    if (!window.confirm(`Are you sure you want to clear all assignments${selectedPI ? ' for this PI' : ''}? This cannot be undone.`)) {
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);
      
      const response = await autoAssignAPI.clearAssignments(selectedPI || null);
      
      setSuccessMessage(response.data.message);
      fetchData();
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to clear assignments');
    }
  };

  // Helper function to calculate year week number
  const getYearWeekNumber = (startDate, endDate) => {
    if (!startDate) return '-';
    try {
      const start = parseISO(startDate);
      const startWeek = getISOWeek(start);
      
      if (!endDate || startDate === endDate) {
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

  // Helper function to calculate iteration week number (returns just the week number or range)
  const getIterationWeekNumber = (story, iteration) => {
    if (!story.startDate || !iteration) return null;
    try {
      const storyStartDate = parseISO(story.startDate);
      const iterationStartDate = parseISO(iteration.startDate);
      
      // Calculate working days from iteration start (inclusive) to story start (inclusive)
      let startWorkingDays = 0;
      const startDays = eachDayOfInterval({ start: iterationStartDate, end: storyStartDate });
      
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
      if (!story.endDate || story.startDate === story.endDate) {
        return startWeekNumber;
      }
      
      // Calculate end week number
      const storyEndDate = parseISO(story.endDate);
      let endWorkingDays = 0;
      const endDays = eachDayOfInterval({ start: iterationStartDate, end: storyEndDate });
      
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

  // Helper function to format iteration with week number
  const formatIterationWithWeek = (story, iteration) => {
    if (!iteration) return '-';
    
    if (story.spansIterations && story.endIterationNumber && iteration) {
      // Story spans multiple iterations - need to calculate weeks for both iterations
      const startWeekInfo = getIterationWeekNumber(story, iteration);
      
      // Find the ending iteration
      const endIteration = iterations.find(i => i.iterationNumber === story.endIterationNumber);
      
      if (endIteration && story.endDate) {
        // Calculate week number in the ending iteration
        const endWeekInfo = getIterationWeekNumber(
          { startDate: story.endDate, endDate: story.endDate },
          endIteration
        );
        
        // Format start iteration with week
        let startText = `ITR${iteration.iterationNumber}`;
        if (startWeekInfo) {
          if (typeof startWeekInfo === 'number') {
            startText = `ITR${iteration.iterationNumber}.${startWeekInfo}`;
          } else {
            startText = `ITR${iteration.iterationNumber}.${startWeekInfo.start}`;
          }
        }
        
        // Format end iteration with week
        let endText = `ITR${story.endIterationNumber}`;
        if (endWeekInfo) {
          if (typeof endWeekInfo === 'number') {
            endText = `ITR${story.endIterationNumber}.${endWeekInfo}`;
          } else {
            endText = `ITR${story.endIterationNumber}.${endWeekInfo.start}`;
          }
        }
        
        return `${startText} → ${endText}`;
      }
      
      // Fallback if end iteration not found
      if (startWeekInfo) {
        if (typeof startWeekInfo === 'number') {
          return `ITR${iteration.iterationNumber}.${startWeekInfo} → ITR${story.endIterationNumber}`;
        } else {
          return `ITR${iteration.iterationNumber}.${startWeekInfo.start} → ITR${story.endIterationNumber}`;
        }
      }
      return `ITR${iteration.iterationNumber} → ITR${story.endIterationNumber}`;
    } else if (story.spansIterations && story.endIterationNumber) {
      // Fallback: if iteration is null but spanning fields are set
      return `ITR? → ITR${story.endIterationNumber}`;
    } else {
      // Single iteration
      const weekInfo = getIterationWeekNumber(story, iteration);
      if (weekInfo) {
        if (typeof weekInfo === 'number') {
          return `ITR${iteration.iterationNumber}.${weekInfo}`;
        } else {
          return `ITR${iteration.iterationNumber}.${weekInfo.start}-${weekInfo.end}`;
        }
      }
      return `ITR${iteration.iterationNumber}`;
    }
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      // Toggle sort order if clicking the same column
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new column and default to ascending
      setSortBy(column);
      setSortOrder('asc');
    }
  };

  const getSortedStories = () => {
    if (!sortBy) return stories;

    return [...stories].sort((a, b) => {
      let aValue, bValue;

      switch (sortBy) {
        case 'epic':
          const epicA = epics.find(e => e.id === a.epicId);
          const epicB = epics.find(e => e.id === b.epicId);
          aValue = epicA?.name || '';
          bValue = epicB?.name || '';
          break;
        case 'estimatedHours':
          aValue = a.estimatedHours ?? null;
          bValue = b.estimatedHours ?? null;
          break;
        case 'priority':
          aValue = a.priority ?? null;
          bValue = b.priority ?? null;
          break;
        case 'assignee':
          const assigneeA = employees.find(e => e.id === a.assigneeId);
          const assigneeB = employees.find(e => e.id === b.assigneeId);
          aValue = assigneeA?.name || '';
          bValue = assigneeB?.name || '';
          break;
        case 'status':
          aValue = a.status || '';
          bValue = b.status || '';
          break;
        default:
          return 0;
      }

      // Handle empty/null values - put them at the end
      const aIsEmpty = aValue === '' || aValue === null || aValue === undefined;
      const bIsEmpty = bValue === '' || bValue === null || bValue === undefined;
      
      if (aIsEmpty && !bIsEmpty) return 1;
      if (!aIsEmpty && bIsEmpty) return -1;
      if (aIsEmpty && bIsEmpty) return 0;

      // Handle numeric comparison
      if (sortBy === 'estimatedHours' || sortBy === 'priority') {
        const numA = Number(aValue);
        const numB = Number(bValue);
        if (sortOrder === 'asc') {
          return numA - numB;
        } else {
          return numB - numA;
        }
      }

      // Handle string comparison
      if (sortOrder === 'asc') {
        return aValue.localeCompare(bValue);
      } else {
        return bValue.localeCompare(aValue);
      }
    });
  };

  const handleExportToExcel = () => {
    // Get sorted stories for export
    const storiesToExport = getSortedStories();
    
    // Prepare data for export
    const exportData = storiesToExport.map((story) => {
      const epic = epics.find(e => e.id === story.epicId);
      const assignee = employees.find(e => e.id === story.assigneeId);
      const iteration = iterations.find(i => i.id === story.iterationId);
      
      // Format dates
      const startDate = story.startDate ? new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
      const endDate = story.endDate ? new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
      
      // Format iteration with week number
      const iterationText = formatIterationWithWeek(story, iteration);
      
      // Format days
      let daysText = '-';
      if (story.startDay && story.endDay && story.startDate && story.endDate) {
        if (story.spansIterations && story.endIterationNumber && iteration) {
          daysText = `ITR${iteration.iterationNumber} D${story.startDay} (${startDate}) to ITR${story.endIterationNumber} D${story.endDay} (${endDate})`;
        } else if (story.spansIterations && story.endIterationNumber) {
          daysText = `ITR? D${story.startDay} (${startDate}) to ITR${story.endIterationNumber} D${story.endDay} (${endDate})`;
        } else {
          daysText = `D${story.startDay} (${startDate}) to D${story.endDay} (${endDate})`;
        }
      }
      
      return {
        'Name': story.name || '',
        'Description': story.description || '',
        'Epic': epic?.name || '-',
        'Epic Priority': epic?.priority ? `P${epic.priority}` : '-',
        'Story Points': story.storyPoints || '-',
        'Estimated Hours': story.estimatedHours || '-',
        'Priority': `P${story.priority}`,
        'Status': story.status || '',
        'Task Type': story.taskType || '',
        'Assignee': assignee?.name || '-',
        'Iteration': iterationText,
        'Year Week': getYearWeekNumber(story.startDate, story.endDate),
        'Days': daysText,
        'Assignee Locked': story.assigneeLocked ? 'Yes' : 'No',
      };
    });

    // Create workbook and worksheet
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stories');

    // Set column widths
    const colWidths = [
      { wch: 30 }, // Name
      { wch: 50 }, // Description
      { wch: 20 }, // Epic
      { wch: 12 }, // Epic Priority
      { wch: 12 }, // Story Points
      { wch: 15 }, // Estimated Hours
      { wch: 10 }, // Priority
      { wch: 12 }, // Status
      { wch: 15 }, // Task Type
      { wch: 20 }, // Assignee
      { wch: 25 }, // Iteration
      { wch: 18 }, // Year Week
      { wch: 50 }, // Days
      { wch: 15 }, // Assignee Locked
    ];
    ws['!cols'] = colWidths;

    // Generate filename with current date
    const date = new Date().toISOString().split('T')[0];
    const filename = `stories_export_${date}.xlsx`;

    // Save file
    XLSX.writeFile(wb, filename);
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  const sortedStories = getSortedStories();

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3} flexWrap="wrap" gap={2}>
        <Typography variant="h4">Stories</Typography>
        <Box display="flex" gap={2} alignItems="center" flexWrap="wrap">
          <FormControl sx={{ minWidth: 200 }} size="small">
            <InputLabel>Select PI for Auto-Assign</InputLabel>
            <Select
              value={selectedPI}
              onChange={(e) => {
                setSelectedPI(e.target.value);
                setSelectedIteration(''); // Clear iteration when PI changes
              }}
              label="Select PI for Auto-Assign"
            >
              <MenuItem value="">Select PI</MenuItem>
              {pis.map(pi => (
                <MenuItem key={pi.id} value={pi.id}>{pi.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl sx={{ minWidth: 200 }} size="small">
            <InputLabel>Or Select Iteration</InputLabel>
            <Select
              value={selectedIteration}
              onChange={(e) => {
                setSelectedIteration(e.target.value);
                setSelectedPI(''); // Clear PI when iteration changes
              }}
              label="Or Select Iteration"
              disabled={!!selectedPI}
            >
              <MenuItem value="">Select Iteration</MenuItem>
              {iterations.map(iter => (
                <MenuItem key={iter.id} value={iter.id}>ITR{iter.iterationNumber}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="outlined"
            color="secondary"
            startIcon={<AutoAwesomeIcon />}
            onClick={handleAutoAssign}
            disabled={!selectedPI && !selectedIteration}
          >
            Auto-Assign {selectedPI ? `(PI)` : selectedIteration ? `(ITR${iterations.find(i => i.id === selectedIteration)?.iterationNumber || ''})` : ''}
          </Button>
          <Button
            variant="outlined"
            color="warning"
            startIcon={<ClearAllIcon />}
            onClick={handleClearAssignments}
          >
            Clear Assignments {selectedPI ? '(PI)' : '(All)'}
          </Button>
          <Button 
            variant="outlined" 
            startIcon={<DownloadIcon />} 
            onClick={handleExportToExcel}
            sx={{ mr: 1 }}
          >
            Export Excel
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleOpen()}>
            Add Story
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'epic'}
                  direction={sortBy === 'epic' ? sortOrder : 'asc'}
                  onClick={() => handleSort('epic')}
                >
                  Epic
                </TableSortLabel>
              </TableCell>
              <TableCell>Epic Priority</TableCell>
              <TableCell>Story Points</TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'estimatedHours'}
                  direction={sortBy === 'estimatedHours' ? sortOrder : 'asc'}
                  onClick={() => handleSort('estimatedHours')}
                >
                  Est (h)
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'priority'}
                  direction={sortBy === 'priority' ? sortOrder : 'asc'}
                  onClick={() => handleSort('priority')}
                >
                  Priority
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'status'}
                  direction={sortBy === 'status' ? sortOrder : 'asc'}
                  onClick={() => handleSort('status')}
                >
                  Status
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'assignee'}
                  direction={sortBy === 'assignee' ? sortOrder : 'asc'}
                  onClick={() => handleSort('assignee')}
                >
                  Assignee
                </TableSortLabel>
              </TableCell>
              <TableCell>Iteration</TableCell>
              <TableCell>Year Week</TableCell>
              <TableCell>Days</TableCell>
              <TableCell>Locked</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sortedStories.map((story) => {
              const epic = epics.find(e => e.id === story.epicId);
              const assignee = employees.find(e => e.id === story.assigneeId);
              const iteration = iterations.find(i => i.id === story.iterationId);
              return (
                <TableRow key={story.id}>
                  <TableCell sx={{ fontWeight: 600 }}>{story.name}</TableCell>
                  <TableCell>{epic?.name || '-'}</TableCell>
                  <TableCell>
                    {epic?.priority ? (
                      <Chip label={`P${epic.priority}`} size="small" color="primary" variant="outlined" />
                    ) : '-'}
                  </TableCell>
                  <TableCell>{story.storyPoints || '-'}</TableCell>
                  <TableCell>{story.estimatedHours ? `${story.estimatedHours}h` : '-'}</TableCell>
                  <TableCell>
                    <Chip label={`P${story.priority}`} size="small" />
                  </TableCell>
                  <TableCell>
                    <Chip 
                      label={story.status} 
                      size="small" 
                      color={
                        story.status === 'completed' ? 'success' :
                        story.status === 'inProgress' ? 'primary' :
                        story.status === 'planned' ? 'warning' :
                        'default'
                      } 
                    />
                  </TableCell>
                  <TableCell>{assignee?.name || '-'}</TableCell>
                  <TableCell>{formatIterationWithWeek(story, iteration)}</TableCell>
                  <TableCell>{getYearWeekNumber(story.startDate, story.endDate)}</TableCell>
                  <TableCell>
                    {story.startDay && story.endDay && story.startDate && story.endDate ? (
                      story.spansIterations && story.endIterationNumber && iteration ? (
                        `ITR${iteration.iterationNumber} D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to ITR${story.endIterationNumber} D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                      ) : story.spansIterations && story.endIterationNumber ? (
                        // Fallback: if iteration is null but spanning fields are set
                        `ITR? D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to ITR${story.endIterationNumber} D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                      ) : (
                        `D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                      )
                    ) : '-'}
                  </TableCell>
                  <TableCell>
                    <IconButton
                      size="small"
                      onClick={() => handleToggleLock(story)}
                      color={story.assigneeLocked ? 'primary' : 'default'}
                      title={story.assigneeLocked ? 'Assignee is locked' : 'Click to lock assignee'}
                    >
                      {story.assigneeLocked ? <LockIcon /> : <LockOpenIcon />}
                    </IconButton>
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      onClick={() => handleAutoPlan(story)}
                      disabled={autoPlanningStoryId === story.id || story.status === 'backlog' || story.status === 'completed' || story.assigneeLocked}
                      title={
                        story.status === 'backlog' || story.status === 'completed'
                          ? 'Cannot auto-plan story in this status'
                          : story.assigneeLocked
                          ? 'Cannot auto-plan story with locked assignee'
                          : 'Auto-plan this story (respects existing assignee and iteration)'
                      }
                      color="primary"
                    >
                      {autoPlanningStoryId === story.id ? (
                        <CircularProgress size={20} />
                      ) : (
                        <AutoAwesomeIcon fontSize="small" />
                      )}
                    </IconButton>
                    <IconButton size="small" onClick={() => handleOpen(story)}>
                      <EditIcon />
                    </IconButton>
                    <IconButton size="small" onClick={() => handleDelete(story.id)}>
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit Story' : 'Add Story'}</DialogTitle>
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
            <FormControl fullWidth margin="normal">
              <InputLabel>Epic</InputLabel>
              <Select
                value={formData.epicId}
                onChange={(e) => setFormData({ ...formData, epicId: e.target.value })}
                label="Epic"
              >
                <MenuItem value="">None</MenuItem>
                {epics.map(epic => (
                  <MenuItem key={epic.id} value={epic.id}>{epic.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              label="Story Points"
              type="number"
              value={formData.storyPoints}
              onChange={(e) => setFormData({ ...formData, storyPoints: e.target.value })}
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
              <MenuItem value="backlog">Backlog</MenuItem>
              <MenuItem value="planned">Planned</MenuItem>
              <MenuItem value="inProgress">In Progress</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
            </TextField>
            <FormControl fullWidth margin="normal">
              <InputLabel>Assignee</InputLabel>
              <Select
                value={formData.assigneeId}
                onChange={(e) => setFormData({ ...formData, assigneeId: e.target.value })}
                label="Assignee"
              >
                <MenuItem value="">Unassigned</MenuItem>
                {employees.map(emp => (
                  <MenuItem key={emp.id} value={emp.id}>{emp.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl fullWidth margin="normal">
              <InputLabel>Iteration</InputLabel>
              <Select
                value={formData.iterationId}
                onChange={(e) => setFormData({ ...formData, iterationId: e.target.value })}
                label="Iteration"
              >
                <MenuItem value="">Unassigned</MenuItem>
                {iterations.map(iter => (
                  <MenuItem key={iter.id} value={iter.id}>ITR{iter.iterationNumber}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              select
              label="Task Type"
              value={formData.taskType}
              onChange={(e) => setFormData({ ...formData, taskType: e.target.value })}
              margin="normal"
            >
              <MenuItem value="development">Development</MenuItem>
              <MenuItem value="maintenance">Maintenance</MenuItem>
              <MenuItem value="improvement">Improvement</MenuItem>
            </TextField>
            <TextField
              fullWidth
              label="Estimated Hours"
              type="number"
              value={formData.estimatedHours}
              onChange={(e) => setFormData({ ...formData, estimatedHours: e.target.value })}
              margin="normal"
            />
            {editing && editing.assigneeId && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'action.hover', borderRadius: 1 }}>
                <Box display="flex" alignItems="center" gap={1}>
                  <IconButton
                    size="small"
                    onClick={() => {
                      const newLocked = !editing.assigneeLocked;
                      setEditing({ ...editing, assigneeLocked: newLocked });
                      handleToggleLock({ ...editing, assigneeLocked: newLocked });
                    }}
                    color={editing.assigneeLocked ? 'primary' : 'default'}
                  >
                    {editing.assigneeLocked ? <LockIcon /> : <LockOpenIcon />}
                  </IconButton>
                  <Typography variant="body2">
                    {editing.assigneeLocked 
                      ? 'Assignee is locked - auto-assign will not change this assignment'
                      : 'Click to lock assignee - prevents auto-assign from changing this assignment'}
                  </Typography>
                </Box>
              </Box>
            )}
            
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
                    {dependencies.stories && dependencies.stories.length > 0 && (
                      <Box mb={2}>
                        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                          Story Dependencies:
                        </Typography>
                        <Box display="flex" flexWrap="wrap" gap={1}>
                          {dependencies.stories.map((dep) => (
                            <Chip
                              key={dep.id}
                              label={dep.name}
                              onDelete={() => handleRemoveDependency(dep.id, 'story')}
                              deleteIcon={<CloseIcon />}
                              color="primary"
                              variant="outlined"
                              size="small"
                            />
                          ))}
                        </Box>
                      </Box>
                    )}
                    
                    {dependencies.epics && dependencies.epics.length > 0 && (
                      <Box>
                        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                          Epic Dependencies:
                        </Typography>
                        <Box display="flex" flexWrap="wrap" gap={1}>
                          {dependencies.epics.map((dep) => (
                            <Chip
                              key={dep.id}
                              label={dep.name}
                              onDelete={() => handleRemoveDependency(dep.id, 'epic')}
                              deleteIcon={<CloseIcon />}
                              color="secondary"
                              variant="outlined"
                              size="small"
                            />
                          ))}
                        </Box>
                      </Box>
                    )}
                    
                    {(!dependencies.stories || dependencies.stories.length === 0) &&
                     (!dependencies.epics || dependencies.epics.length === 0) && (
                      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                        No dependencies. This story will be planned only after its dependencies are completed.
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
        <DialogTitle>Add Dependency</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <FormControl fullWidth margin="normal">
              <InputLabel>Dependency Type</InputLabel>
              <Select
                value={dependencyType}
                onChange={(e) => {
                  setDependencyType(e.target.value);
                  setDependencyTarget('');
                }}
                label="Dependency Type"
              >
                <MenuItem value="story">Story</MenuItem>
                <MenuItem value="epic">Epic</MenuItem>
              </Select>
            </FormControl>
            
            {dependencyType === 'story' ? (
              <FormControl fullWidth margin="normal">
                <InputLabel>Depends On Story</InputLabel>
                <Select
                  value={dependencyTarget}
                  onChange={(e) => setDependencyTarget(e.target.value)}
                  label="Depends On Story"
                >
                  {stories
                    .filter(s => s.id !== editing?.id)
                    .map(story => (
                      <MenuItem key={story.id} value={story.id}>
                        {story.name} {story.status === 'completed' && '(Completed)'}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            ) : (
              <FormControl fullWidth margin="normal">
                <InputLabel>Depends On Epic</InputLabel>
                <Select
                  value={dependencyTarget}
                  onChange={(e) => setDependencyTarget(e.target.value)}
                  label="Depends On Epic"
                >
                  {epics
                    .filter(e => e.id !== editing?.epicId)
                    .map(epic => (
                      <MenuItem key={epic.id} value={epic.id}>
                        {epic.name}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            )}
            
            <Alert severity="info" sx={{ mt: 2 }}>
              This story will only be planned after {dependencyType === 'story' ? 'the selected story' : 'all stories in the selected epic'} are completed.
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

export default StoriesPage;

