import React, { useEffect, useState, useRef, useLayoutEffect } from 'react';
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
  Collapse,
  ToggleButton,
  ToggleButtonGroup,
  Checkbox,
  FormControlLabel,
  Tabs,
  Tab,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Divider,
  Stack,
  Tooltip,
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
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import WarningIcon from '@mui/icons-material/Warning';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import TranslateIcon from '@mui/icons-material/Translate';
import DesignServicesIcon from '@mui/icons-material/DesignServices';
import GroupIcon from '@mui/icons-material/Group';
import BuildIcon from '@mui/icons-material/Build';
import SearchIcon from '@mui/icons-material/Search';
import FilterListIcon from '@mui/icons-material/FilterList';
import ClearIcon from '@mui/icons-material/Clear';
import DashboardIcon from '@mui/icons-material/Dashboard';
import ArticleIcon from '@mui/icons-material/Article';
import FolderIcon from '@mui/icons-material/Folder';
import InfoIcon from '@mui/icons-material/Info';
import AssignmentIcon from '@mui/icons-material/Assignment';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import HistoryIcon from '@mui/icons-material/History';
import PersonIcon from '@mui/icons-material/Person';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import LinearProgress from '@mui/material/LinearProgress';
import InputAdornment from '@mui/material/InputAdornment';
import * as XLSX from 'xlsx';
import { getISOWeek, parseISO, eachDayOfInterval, format, differenceInCalendarDays, addDays, isAfter, isBefore, isWeekend, isEqual, startOfDay } from 'date-fns';
import { storiesAPI, epicsAPI, employeesAPI, iterationsAPI, pisAPI, autoAssignAPI, leavesAPI, holidaysAPI, analyticsAPI } from '../services/api';
import GanttView from '../components/GanttView';
import CapacityHeatmap from '../components/CapacityHeatmap';
import TimelineIcon from '@mui/icons-material/Timeline';
import TableChartIcon from '@mui/icons-material/TableChart';
import AssessmentIcon from '@mui/icons-material/Assessment';

// Status colors
const epicStatusColors = {
  planned: 'default',
  active: 'primary',
  completed: 'success',
  onHold: 'warning',
};

const storyStatusColors = {
  backlog: 'default',
  planned: 'warning',
  inProgress: 'primary',
  completed: 'success',
};

// Utility function to check if a date is a working day (not weekend, holiday, or leave)
const isWorkingDay = (date, holidays = [], leaves = [], employeeId = null) => {
  const dateStr = format(date, 'yyyy-MM-dd');
  
  // Check if weekend (Saturday = 6, Sunday = 0)
  if (isWeekend(date)) {
    return false;
  }
  
  // Check if holiday
  const isHoliday = holidays.some(h => {
    const hDate = parseISO(h.date);
    if (h.recurring) {
      // Recurring holiday - check month and day
      return format(hDate, 'MM-dd') === format(date, 'MM-dd');
    }
    return format(hDate, 'yyyy-MM-dd') === dateStr;
  });
  if (isHoliday) {
    return false;
  }
  
  // Check if employee is on leave
  if (employeeId) {
    const isOnLeave = leaves.some(leave => {
      if (leave.employeeId !== employeeId) return false;
      const leaveStart = parseISO(leave.startDate);
      const leaveEnd = parseISO(leave.endDate);
      return date >= startOfDay(leaveStart) && date <= startOfDay(leaveEnd);
    });
    if (isOnLeave) {
      return false;
    }
  }
  
  return true;
};

// Find the next working day from a given date
const findNextWorkingDay = (date, holidays = [], leaves = [], employeeId = null, maxDays = 30) => {
  let currentDate = startOfDay(date);
  let daysChecked = 0;
  
  while (daysChecked < maxDays) {
    if (isWorkingDay(currentDate, holidays, leaves, employeeId)) {
      return currentDate;
    }
    currentDate = addDays(currentDate, 1);
    daysChecked++;
  }
  
  return null; // No working day found within maxDays
};

// Calculate working days between two dates
const calculateWorkingDays = (startDate, endDate, holidays = [], leaves = [], employeeId = null) => {
  const start = startOfDay(parseISO(startDate));
  const end = startOfDay(parseISO(endDate));
  const allDays = eachDayOfInterval({ start, end });
  
  return allDays.filter(day => isWorkingDay(day, holidays, leaves, employeeId)).length;
};

// Calculate end date from start date and estimated hours
const calculateEndDateFromHours = (startDate, estimatedHours, employeeDailyCapacity = 8, holidays = [], leaves = [], employeeId = null) => {
  if (!estimatedHours || estimatedHours <= 0) {
    return null;
  }
  
  const daysNeeded = Math.ceil(estimatedHours / employeeDailyCapacity);
  const start = startOfDay(parseISO(startDate));
  
  // Ensure start date is a working day
  let currentDate = isWorkingDay(start, holidays, leaves, employeeId) 
    ? start 
    : findNextWorkingDay(start, holidays, leaves, employeeId);
  
  if (!currentDate) {
    return null;
  }
  
  // Count working days
  let workingDaysCounted = 1; // Start date counts as day 1
  let current = addDays(currentDate, 1);
  
  while (workingDaysCounted < daysNeeded) {
    if (isWorkingDay(current, holidays, leaves, employeeId)) {
      workingDaysCounted++;
    }
    current = addDays(current, 1);
  }
  
  // Ensure end date is a working day (move back if needed)
  current = addDays(current, -1);
  while (!isWorkingDay(current, holidays, leaves, employeeId)) {
    current = addDays(current, -1);
  }
  
  return format(current, 'yyyy-MM-dd');
};

function AdvancedPlanningPage() {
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
  const [viewMode, setViewMode] = useState('stories'); // 'stories' or 'combined'
  const [displayView, setDisplayView] = useState('gantt'); // 'table', 'gantt', 'capacity'
  const [storyDialogTab, setStoryDialogTab] = useState(0); // Tab index for story dialog
  const [epicDialogTab, setEpicDialogTab] = useState(0); // Tab index for epic dialog
  const [quickFiltersExpanded, setQuickFiltersExpanded] = useState(false); // Quick filters visibility
  const [expandedEpics, setExpandedEpics] = useState(new Set());
  const [replanDialogOpen, setReplanDialogOpen] = useState(false);
  const [pendingAutoAssign, setPendingAutoAssign] = useState(null);
  
  // Bulk import state
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [bulkImportText, setBulkImportText] = useState('');
  const [bulkImportConfirmOpen, setBulkImportConfirmOpen] = useState(false);
  const [bulkImportConfirmData, setBulkImportConfirmData] = useState(null);
  const [bulkImportResultsOpen, setBulkImportResultsOpen] = useState(false);
  const [bulkImportResults, setBulkImportResults] = useState(null);
  const [processingBulkImport, setProcessingBulkImport] = useState(false);
  
  // Epic dialog state
  const [epicDialogOpen, setEpicDialogOpen] = useState(false);
  const [editingEpic, setEditingEpic] = useState(null);
  const [epicDependencies, setEpicDependencies] = useState([]);
  const [loadingEpicDependencies, setLoadingEpicDependencies] = useState(false);
  const [addEpicDependencyOpen, setAddEpicDependencyOpen] = useState(false);
  const [epicDependencyTarget, setEpicDependencyTarget] = useState('');
  const [epicFormData, setEpicFormData] = useState({
    name: '',
    description: '',
    priority: 3,
    startDate: '',
    endDate: '',
    status: 'planned',
    keywords: '',
  });
  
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
    figmaReady: false,
    groomingComplete: false,
    solutioningComplete: false,
    needsTranslation: false,
    translationRequestDate: null,
    translationExpectedDate: '',
    translationReceivedDate: '',
    keywords: '',
  });
  
  // Overlap detection state
  const [overlaps, setOverlaps] = useState([]);
  const [loadingOverlaps, setLoadingOverlaps] = useState(false);
  const [overlapMap, setOverlapMap] = useState(new Map()); // storyId -> overlap info
  
  // Leaves and holidays for capacity tracking
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  
  // Advanced filtering and search state
  const [searchQuery, setSearchQuery] = useState('');
  const [readinessFilter, setReadinessFilter] = useState('all'); // 'all', 'ready', 'partial', 'not-ready'
  const [translationFilter, setTranslationFilter] = useState('all'); // 'all', 'needed', 'pending', 'complete', 'overdue'
  const [overlapFilter, setOverlapFilter] = useState('all'); // 'all', 'has-overlap', 'no-overlap'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'backlog', 'planned', 'inProgress', 'completed'
  const [quickFilter, setQuickFilter] = useState(null); // 'not-ready', 'overlaps', 'translation-needed', 'at-risk', 'blocked'
  
  // Bulk operations state
  const [selectedStories, setSelectedStories] = useState(new Set());
  const [bulkUpdateDialogOpen, setBulkUpdateDialogOpen] = useState(false);
  const [bulkAssignDialogOpen, setBulkAssignDialogOpen] = useState(false);
  const [bulkAutoAssignDialogOpen, setBulkAutoAssignDialogOpen] = useState(false);
  const [bulkAutoAssigning, setBulkAutoAssigning] = useState(false);
  const [bulkUpdateData, setBulkUpdateData] = useState({
    status: '',
    priority: '',
    assigneeId: '',
    iterationId: '',
    taskType: '',
    estimatedHours: '',
    figmaReady: null,
    groomingComplete: null,
    solutioningComplete: null,
    needsTranslation: null,
  });
  
  // Notes and activity history state
  const [storyNotes, setStoryNotes] = useState([]);
  const [activityHistory, setActivityHistory] = useState([]);
  const [newNote, setNewNote] = useState('');
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Scroll position preservation with lock mechanism
  const scrollPositionRef = useRef({ top: 0, left: 0 });
  const scrollLockRef = useRef(false);
  const scrollRestoreTimeoutRef = useRef(null);

  // Lock scroll position during updates
  const lockScroll = () => {
    scrollPositionRef.current = {
      top: window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop,
      left: window.pageXOffset || document.documentElement.scrollLeft || document.body.scrollLeft,
    };
    scrollLockRef.current = true;
    
    // Prevent scroll during updates
    const preventScroll = (e) => {
      if (scrollLockRef.current) {
        window.scrollTo(scrollPositionRef.current.left, scrollPositionRef.current.top);
      }
    };
    
    window.addEventListener('scroll', preventScroll, { passive: false });
    
    // Restore scroll after a short delay
    if (scrollRestoreTimeoutRef.current) {
      clearTimeout(scrollRestoreTimeoutRef.current);
    }
    
    scrollRestoreTimeoutRef.current = setTimeout(() => {
      scrollLockRef.current = false;
      window.removeEventListener('scroll', preventScroll);
      // Final scroll restoration
      requestAnimationFrame(() => {
        window.scrollTo({
          left: scrollPositionRef.current.left,
          top: scrollPositionRef.current.top,
          behavior: 'instant'
        });
      });
    }, 100);
  };

  // Restore scroll position synchronously before paint
  useLayoutEffect(() => {
    if (scrollLockRef.current) {
      window.scrollTo({
        left: scrollPositionRef.current.left,
        top: scrollPositionRef.current.top,
        behavior: 'instant'
      });
    }
  });

  // Save scroll position before any data updates
  const saveScrollPosition = () => {
    scrollPositionRef.current = {
      top: window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop,
      left: window.pageXOffset || document.documentElement.scrollLeft || document.body.scrollLeft,
    };
    lockScroll();
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async (preserveScroll = false) => {
    try {
      // Save scroll position if requested - do this BEFORE any state changes
      if (preserveScroll) {
        saveScrollPosition();
      }
      
      // Don't set loading to true if preserving scroll - it causes re-render and scroll jump
      if (!preserveScroll) {
        setLoading(true);
      }
      
      const [storiesRes, epicsRes, employeesRes, leavesRes, holidaysRes] = await Promise.all([
        storiesAPI.getAll(),
        epicsAPI.getAll(),
        employeesAPI.getAll(),
        leavesAPI.getAll(),
        holidaysAPI.getAll(),
      ]);
      
      // Update state in a batch to minimize re-renders
      setStories(storiesRes.data);
      setEpics(epicsRes.data);
      setEmployees(employeesRes.data);
      setLeaves(leavesRes.data);
      setHolidays(holidaysRes.data);
      
      // Fetch all iterations and PIs
      const allIterations = [];
      const pisRes = await pisAPI.getAll();
      setPis(pisRes.data);
      for (const pi of pisRes.data) {
        const iterRes = await iterationsAPI.getAll(pi.id);
        allIterations.push(...iterRes.data);
      }
      setIterations(allIterations);
      
      // Load overlaps if PI/Iteration is selected
      if (selectedPI || selectedIteration) {
        await loadOverlaps();
      }
    } catch (error) {
      setError('Failed to fetch data');
    } finally {
      if (!preserveScroll) {
        setLoading(false);
      }
    }
  };
  
  const loadOverlaps = async () => {
    try {
      setLoadingOverlaps(true);
      const response = await storiesAPI.detectOverlaps(selectedPI || null, selectedIteration || null);
      setOverlaps(response.data.overlaps || []);
      
      // Create overlap map for quick lookup
      const overlapMapNew = new Map();
      response.data.overlaps?.forEach(overlap => {
        overlap.stories.forEach(story => {
          if (!overlapMapNew.has(story.id)) {
            overlapMapNew.set(story.id, []);
          }
          overlapMapNew.get(story.id).push(overlap);
        });
      });
      setOverlapMap(overlapMapNew);
    } catch (error) {
      console.error('Failed to load overlaps:', error);
    } finally {
      setLoadingOverlaps(false);
    }
  };

  const handleOpen = async (story = null, epicId = null) => {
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
        iterationLocked: story.iterationLocked || false,
        figmaReady: story.figmaReady || false,
        groomingComplete: story.groomingComplete || false,
        solutioningComplete: story.solutioningComplete || false,
        needsTranslation: story.needsTranslation || false,
        translationRequestDate: null, // Not used anymore
        translationExpectedDate: story.translationExpectedDate || (story.needsTranslation && story.endDate ? format(addDays(parseISO(story.endDate), 14), 'yyyy-MM-dd') : ''),
        translationReceivedDate: story.translationReceivedDate || '',
        keywords: story.keywords || '',
      });
      // Load dependencies, notes, and activity history
      await Promise.all([
        loadDependencies(story.id),
        loadStoryNotes(story.id),
        loadActivityHistory(story.id)
      ]);
      
      // Update translation expected date if needs translation and end date is available
      if (story.needsTranslation && story.endDate && !story.translationExpectedDate) {
        const expectedDate = format(addDays(parseISO(story.endDate), 14), 'yyyy-MM-dd');
        setFormData(prev => ({ ...prev, translationExpectedDate: expectedDate }));
      }
    } else {
      setEditing(null);
      setFormData({
        epicId: epicId || '',
        name: '',
        description: '',
        storyPoints: '',
        priority: 3,
        status: 'backlog',
        assigneeId: '',
        iterationId: '',
        taskType: 'development',
        estimatedHours: '',
        figmaReady: false,
        groomingComplete: false,
        solutioningComplete: false,
        needsTranslation: false,
        translationRequestDate: null,
        translationExpectedDate: '',
        translationReceivedDate: '',
      });
      setDependencies({ stories: [], epics: [] });
      setStoryNotes([]);
      setActivityHistory([]);
    }
    setNewNote('');
    setOpen(true);
  };
  
  const loadStoryNotes = async (storyId) => {
    try {
      setLoadingNotes(true);
      const response = await storiesAPI.getNotes(storyId);
      setStoryNotes(response.data || []);
    } catch (error) {
      console.error('Failed to load notes:', error);
      setStoryNotes([]);
    } finally {
      setLoadingNotes(false);
    }
  };
  
  const loadActivityHistory = async (storyId) => {
    try {
      setLoadingActivity(true);
      const response = await storiesAPI.getActivity(storyId);
      setActivityHistory(response.data || []);
    } catch (error) {
      console.error('Failed to load activity history:', error);
      setActivityHistory([]);
    } finally {
      setLoadingActivity(false);
    }
  };
  
  const handleAddNote = async () => {
    if (!newNote.trim() || !editing) return;
    
    try {
      const response = await storiesAPI.addNote(editing.id, newNote.trim(), null);
      setStoryNotes([response.data, ...storyNotes]);
      setNewNote('');
      setSuccessMessage('Note added successfully');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      setError('Failed to add note');
    }
  };
  
  const handleDeleteNote = async (noteId) => {
    if (!editing) return;
    
    try {
      await storiesAPI.deleteNote(editing.id, noteId);
      setStoryNotes(storyNotes.filter(note => note.id !== noteId));
      setSuccessMessage('Note deleted successfully');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      setError('Failed to delete note');
    }
  };
  
  // Bulk operations
  const handleSelectStory = (storyId) => {
    const newSelected = new Set(selectedStories);
    if (newSelected.has(storyId)) {
      newSelected.delete(storyId);
    } else {
      newSelected.add(storyId);
    }
    setSelectedStories(newSelected);
  };
  
  const handleSelectAll = () => {
    if (selectedStories.size === filteredStories.length) {
      setSelectedStories(new Set());
    } else {
      setSelectedStories(new Set(filteredStories.map(s => s.id)));
    }
  };
  
  const handleBulkUpdate = async () => {
    if (selectedStories.size === 0) return;
    
    try {
      setError(null);
      const updates = {};
      
      // Only include fields that have values
      if (bulkUpdateData.status) updates.status = bulkUpdateData.status;
      if (bulkUpdateData.priority) updates.priority = parseInt(bulkUpdateData.priority);
      if (bulkUpdateData.assigneeId) updates.assigneeId = bulkUpdateData.assigneeId;
      if (bulkUpdateData.iterationId) updates.iterationId = bulkUpdateData.iterationId;
      if (bulkUpdateData.taskType) updates.taskType = bulkUpdateData.taskType;
      if (bulkUpdateData.estimatedHours) updates.estimatedHours = parseFloat(bulkUpdateData.estimatedHours);
      if (bulkUpdateData.figmaReady !== null) updates.figmaReady = bulkUpdateData.figmaReady;
      if (bulkUpdateData.groomingComplete !== null) updates.groomingComplete = bulkUpdateData.groomingComplete;
      if (bulkUpdateData.solutioningComplete !== null) updates.solutioningComplete = bulkUpdateData.solutioningComplete;
      if (bulkUpdateData.needsTranslation !== null) updates.needsTranslation = bulkUpdateData.needsTranslation;
      
      if (Object.keys(updates).length === 0) {
        setError('Please select at least one field to update');
        return;
      }
      
      const response = await storiesAPI.bulkUpdate(Array.from(selectedStories), updates, null);
      setSuccessMessage(`Successfully updated ${response.data.updatedCount} story/stories`);
      setTimeout(() => setSuccessMessage(null), 3000);
      setBulkUpdateDialogOpen(false);
      setBulkUpdateData({
        status: '',
        priority: '',
        assigneeId: '',
        iterationId: '',
        taskType: '',
        estimatedHours: '',
        figmaReady: null,
        groomingComplete: null,
        solutioningComplete: null,
        needsTranslation: null,
      });
      setSelectedStories(new Set());
      await fetchData();
      if (selectedPI || selectedIteration) {
        await loadOverlaps();
      }
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to bulk update stories');
    }
  };
  
  const handleBulkExport = () => {
    if (selectedStories.size === 0) {
      setError('Please select at least one story to export');
      return;
    }
    
    const selectedStoriesData = stories.filter(s => selectedStories.has(s.id));
    const exportData = selectedStoriesData.map(story => {
      const epic = epics.find(e => e.id === story.epicId);
      const assignee = employees.find(e => e.id === story.assigneeId);
      const iteration = iterations.find(i => i.id === story.iterationId);
      
      return {
        'Story Name': story.name,
        'Description': story.description || '',
        'Epic': epic?.name || '',
        'Status': story.status,
        'Priority': story.priority,
        'Story Points': story.storyPoints || '',
        'Assignee': assignee?.name || '',
        'Iteration': iteration?.name || '',
        'Task Type': story.taskType,
        'Estimated Hours': story.estimatedHours || '',
        'Figma Ready': story.figmaReady ? 'Yes' : 'No',
        'Grooming Complete': story.groomingComplete ? 'Yes' : 'No',
        'Solutioning Complete': story.solutioningComplete ? 'Yes' : 'No',
        'Needs Translation': story.needsTranslation ? 'Yes' : 'No',
        'Start Date': story.startDate || '',
        'End Date': story.endDate || '',
      };
    });
    
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stories');
    XLSX.writeFile(wb, `bulk_export_${new Date().toISOString().split('T')[0]}.xlsx`);
    setSuccessMessage(`Exported ${selectedStories.size} story/stories`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };
  
  const handleStoryDateChange = async (storyId, newStartDate, newEndDate) => {
    try {
      // Save scroll position before update
      saveScrollPosition();
      
      const story = stories.find(s => s.id === storyId);
      if (!story) {
        console.error('Story not found:', storyId);
        return;
      }

      // Optimistically update local state first to prevent visual jump
      setStories(prevStories => 
        prevStories.map(s => 
          s.id === storyId 
            ? { ...s, startDate: newStartDate, endDate: newEndDate }
            : s
        )
      );

      // Prepare update payload - only send fields that need to be updated
      // Don't spread entire story object as it may include undefined/null values that interfere
      const updatePayload = {
        epicId: story.epicId,
        name: story.name,
        description: story.description,
        storyPoints: story.storyPoints,
        priority: story.priority,
        status: story.status,
        assigneeId: story.assigneeId,
        iterationId: story.iterationId,
        taskType: story.taskType,
        estimatedHours: story.estimatedHours,
        assigneeLocked: story.assigneeLocked || false,
        iterationLocked: story.iterationLocked || false,
        startDate: newStartDate, // Explicitly set new dates
        endDate: newEndDate,
        // Clear day-based fields when updating date-based fields
        startDay: null,
        endDay: null,
        spansIterations: story.spansIterations || 0,
        endIterationNumber: story.endIterationNumber || null,
        plannedStartDate: story.plannedStartDate || null,
        figmaReady: story.figmaReady || false,
        groomingComplete: story.groomingComplete || false,
        solutioningComplete: story.solutioningComplete || false,
        needsTranslation: story.needsTranslation || false,
        translationRequestDate: story.translationRequestDate || null,
        translationExpectedDate: story.translationExpectedDate || null,
        translationReceivedDate: story.translationReceivedDate || null,
        userId: null,
      };

      console.log('Updating story dates:', { storyId, newStartDate, newEndDate, updatePayload });

      const response = await storiesAPI.update(storyId, updatePayload);
      
      console.log('Story update response:', response.data);

      setSuccessMessage('Story dates updated successfully');
      setTimeout(() => setSuccessMessage(null), 3000);
      
      // Refetch to ensure data consistency, preserving scroll
      await fetchData(true); // Preserve scroll position
      if (selectedPI || selectedIteration) {
        await loadOverlaps();
      }
    } catch (error) {
      console.error('Failed to update story dates:', error);
      setError(error.response?.data?.error || 'Failed to update story dates');
      // Revert optimistic update on error
      await fetchData(true); // Preserve scroll position
    }
  };

  const handleBulkAutoAssign = async () => {
    if (selectedStories.size === 0) {
      setError('Please select at least one story to auto-assign');
      return;
    }
    
    try {
      setBulkAutoAssigning(true);
      setError(null);
      setSuccessMessage(null);
      
      const selectedStoriesData = stories.filter(s => selectedStories.has(s.id));
      
      // Filter out stories that shouldn't be assigned
      const assignableStories = selectedStoriesData.filter(story => {
        // Skip if both are locked
        if (story.assigneeLocked && story.iterationLocked) {
          return false;
        }
        // Skip if backlog or completed
        if (story.status === 'backlog' || story.status === 'completed') {
          return false;
        }
        return true;
      });
      
      if (assignableStories.length === 0) {
        setError('No assignable stories selected. Stories must not be in backlog/completed status and cannot have both assignee and iteration locked.');
        setBulkAutoAssigning(false);
        return;
      }
      
      const results = {
        assigned: [],
        failed: [],
        skipped: [],
      };
      
      // Auto-assign each story
      for (const story of assignableStories) {
        try {
          const response = await autoAssignAPI.assignStory(
            story.id,
            story.assigneeId || null,
            story.iterationId || null
          );
          
          if (response.data.assigned) {
            results.assigned.push({
              storyName: story.name,
              employeeName: response.data.assignment?.employeeName || 'Unknown',
              dayInfo: response.data.assignment?.dayInfo || 'N/A',
            });
          } else {
            results.failed.push({
              storyName: story.name,
              reason: response.data.message || 'Could not assign',
            });
          }
        } catch (error) {
          results.failed.push({
            storyName: story.name,
            reason: error.response?.data?.error || error.response?.data?.message || 'Failed to assign',
          });
        }
      }
      
      // Build success message
      let message = `Bulk Auto-Assign Complete:\n\n`;
      message += `✅ Successfully assigned: ${results.assigned.length}\n`;
      if (results.assigned.length > 0) {
        message += results.assigned.map(a => `  • ${a.storyName} → ${a.employeeName} (${a.dayInfo})`).join('\n') + '\n\n';
      }
      
      if (results.failed.length > 0) {
        message += `❌ Failed to assign: ${results.failed.length}\n`;
        message += results.failed.map(f => `  • ${f.storyName}: ${f.reason}`).join('\n') + '\n\n';
      }
      
      if (selectedStoriesData.length - assignableStories.length > 0) {
        message += `⏭️ Skipped (locked or invalid status): ${selectedStoriesData.length - assignableStories.length}`;
      }
      
      setSuccessMessage(message);
      setBulkAutoAssignDialogOpen(false);
      setSelectedStories(new Set());
      
      // Refresh data
      await fetchData();
      if (selectedPI || selectedIteration) {
        await loadOverlaps();
      }
      
      setTimeout(() => setSuccessMessage(null), 10000);
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to bulk auto-assign stories');
    } finally {
      setBulkAutoAssigning(false);
    }
  };

  const handleClose = () => {
    setOpen(false);
    setEditing(null);
    setError(null);
    setStoryDialogTab(0); // Reset to first tab
  };

  // Update translation expected date when story end date changes
  useEffect(() => {
    if (editing && editing.needsTranslation && editing.endDate) {
      const expectedDate = format(addDays(parseISO(editing.endDate), 14), 'yyyy-MM-dd');
      setFormData(prev => {
        // Only update if it's different from current value
        if (prev.translationExpectedDate !== expectedDate) {
          return { ...prev, translationExpectedDate: expectedDate };
        }
        return prev;
      });
    }
  }, [editing?.endDate, editing?.needsTranslation]);

  const handleSubmit = async () => {
    try {
      setError(null);
      
      // Check if estimated hours changed and we need to recalculate dates
      let finalStartDate = editing?.startDate;
      let finalEndDate = editing?.endDate;
      const estimatedHoursChanged = editing && formData.estimatedHours && 
        parseFloat(formData.estimatedHours) !== parseFloat(editing.estimatedHours || 0);
      
      // If estimated hours changed and story has assignee and start date, recalculate end date
      if (estimatedHoursChanged && formData.assigneeId && editing.startDate) {
        const employee = employees.find(e => e.id === formData.assigneeId);
        const employeeDailyCapacity = employee?.dailyCapacity || 8;
        
        // Get employee leaves
        const employeeLeaves = leaves.filter(l => l.employeeId === formData.assigneeId);
        
        // Recalculate end date based on working days
        const newEndDate = calculateEndDateFromHours(
          editing.startDate,
          parseFloat(formData.estimatedHours),
          employeeDailyCapacity,
          holidays,
          employeeLeaves,
          formData.assigneeId
        );
        
        if (newEndDate) {
          finalEndDate = newEndDate;
          
          // Ensure start date is a working day
          const startDateObj = parseISO(editing.startDate);
          if (!isWorkingDay(startDateObj, holidays, employeeLeaves, formData.assigneeId)) {
            const adjustedStart = findNextWorkingDay(startDateObj, holidays, employeeLeaves, formData.assigneeId);
            if (adjustedStart) {
              finalStartDate = format(adjustedStart, 'yyyy-MM-dd');
              // Recalculate end date from adjusted start
              const recalculatedEnd = calculateEndDateFromHours(
                finalStartDate,
                parseFloat(formData.estimatedHours),
                employeeDailyCapacity,
                holidays,
                employeeLeaves,
                formData.assigneeId
              );
              if (recalculatedEnd) {
                finalEndDate = recalculatedEnd;
              }
            }
          }
        }
      }
      
      const data = {
        ...formData,
        epicId: formData.epicId || null,
        storyPoints: formData.storyPoints ? parseInt(formData.storyPoints) : null,
        priority: parseInt(formData.priority),
        assigneeId: formData.assigneeId || null,
        iterationId: formData.iterationId || null,
        estimatedHours: formData.estimatedHours ? parseFloat(formData.estimatedHours) : null,
        assigneeLocked: formData.assigneeLocked || false,
        iterationLocked: formData.iterationLocked || false,
      };
      
      // Recalculate translation expected date if needs translation and end date is available
      let finalTranslationExpectedDate = formData.translationExpectedDate;
      if (formData.needsTranslation && (finalEndDate || editing?.endDate)) {
        const storyEndDate = finalEndDate || editing.endDate;
        if (storyEndDate) {
          finalTranslationExpectedDate = format(addDays(parseISO(storyEndDate), 14), 'yyyy-MM-dd');
        }
      } else if (!formData.needsTranslation) {
        finalTranslationExpectedDate = null;
      }
      
      if (editing) {
        await storiesAPI.update(editing.id, { 
          ...data, 
          assigneeLocked: editing.assigneeLocked || false,
          iterationLocked: editing.iterationLocked || false,
          // Use recalculated dates if estimated hours changed, otherwise preserve existing
          startDate: finalStartDate || editing.startDate,
          endDate: finalEndDate || editing.endDate,
          startDay: editing.startDay,
          endDay: editing.endDay,
          spansIterations: editing.spansIterations,
          endIterationNumber: editing.endIterationNumber,
          figmaReady: formData.figmaReady,
          groomingComplete: formData.groomingComplete,
          solutioningComplete: formData.solutioningComplete,
          needsTranslation: formData.needsTranslation,
          keywords: formData.keywords || null,
          userId: null, // TODO: Add user context
          translationRequestDate: null, // Not required anymore
          translationExpectedDate: finalTranslationExpectedDate || null,
          translationReceivedDate: formData.translationReceivedDate || null,
        });
      } else {
        await storiesAPI.create(data);
      }
      handleClose();
      await fetchData(true); // Preserve scroll
      // Reload overlaps after update
      if (selectedPI || selectedIteration) {
        await loadOverlaps();
      }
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

  const handleToggleAssigneeLock = async (story) => {
    try {
      const newLockedState = !story.assigneeLocked;
      await storiesAPI.update(story.id, {
        ...story,
        assigneeLocked: newLockedState,
      });
      fetchData();
    } catch (error) {
      setError('Failed to toggle assignee lock');
    }
  };

  const handleToggleIterationLock = async (story) => {
    try {
      const newLockedState = !story.iterationLocked;
      await storiesAPI.update(story.id, {
        ...story,
        iterationLocked: newLockedState,
      });
      fetchData();
    } catch (error) {
      setError('Failed to toggle iteration lock');
    }
  };

  const handleToggleBothLocks = async (story) => {
    try {
      const bothLocked = story.assigneeLocked && story.iterationLocked;
      await storiesAPI.update(story.id, {
        ...story,
        assigneeLocked: !bothLocked,
        iterationLocked: !bothLocked,
      });
      fetchData();
    } catch (error) {
      setError('Failed to toggle locks');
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

    if (story.assigneeLocked && story.iterationLocked) {
      setError('Cannot auto-plan story with both assignee and iteration locked');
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

  const checkForPlannedStories = () => {
    // Check if there are any already planned stories in the selected PI/Iteration
    const relevantStories = stories.filter(story => {
      if (story.status === 'completed' || story.status === 'backlog') return false;
      
      // Check if story is fully planned (has assignee, iteration, and day info)
      const isFullyPlanned = story.assigneeId && story.assigneeId !== '' && 
                            story.iterationId && story.startDay != null && story.endDay != null;
      
      if (!isFullyPlanned) return false;
      
      // Check if story is in the selected PI/Iteration
      if (selectedPI) {
        const iteration = iterations.find(i => i.id === story.iterationId);
        return iteration && iteration.piId === selectedPI;
      } else if (selectedIteration) {
        return story.iterationId === selectedIteration;
      }
      
      return false;
    });
    
    return relevantStories.length > 0;
  };

  const handleAutoAssign = async (replanAll = false) => {
    try {
      setError(null);
      setSuccessMessage(null);
      
      if (!selectedPI && !selectedIteration) {
        setError('Please select a PI or Iteration for auto-assignment');
        return;
      }
      
      // Check if there are already planned stories
      const hasPlannedStories = checkForPlannedStories();
      
      if (hasPlannedStories && !replanAll && pendingAutoAssign === null) {
        // Show confirmation dialog
        setPendingAutoAssign({ replanAll: false });
        setReplanDialogOpen(true);
        return;
      }
      
      // Use the pending decision or the passed parameter
      const shouldReplanAll = replanAll || (pendingAutoAssign?.replanAll || false);
      setPendingAutoAssign(null);
      
      const response = await autoAssignAPI.assignStories(
        selectedPI || null, 
        selectedIteration || null, 
        true, // ignoreLocked
        shouldReplanAll // replanAll
      );
      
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
      
      await fetchData();
      // Reload overlaps after auto-assign
      if (selectedPI || selectedIteration) {
        await loadOverlaps();
      }
      if (response.data.assignments.length > 0) {
        setTimeout(() => setSuccessMessage(null), 8000);
      }
    } catch (error) {
      console.error('Auto-assign error:', error?.message || error);
      const errorMessage = error?.response?.data?.error || error?.message || 'Failed to auto-assign stories';
      setError(errorMessage);
    }
  };

  const handleReplanDialogClose = (replanAll) => {
    setReplanDialogOpen(false);
    if (replanAll !== null) {
      handleAutoAssign(replanAll);
    } else {
      setPendingAutoAssign(null);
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

  // Bulk Import Functions
  const parseBulkImportData = (text) => {
    const lines = text.split('\n').filter(line => line.trim());
    if (lines.length === 0) {
      return { error: 'No data found. Please paste data from Excel.' };
    }

    // Detect delimiter (tab or comma)
    const firstLine = lines[0];
    const hasTabs = firstLine.includes('\t');
    const delimiter = hasTabs ? '\t' : (firstLine.includes(',') ? ',' : '\t');

    // Parse header row
    const headerLine = lines[0].split(delimiter);
    const headers = headerLine.map(h => h.trim().toLowerCase());
    
    // Expected columns: Epic, Epic priority, Story, Story priority, Estimation, Assignee
    const epicIdx = headers.findIndex(h => h.includes('epic') && !h.includes('priority'));
    const epicPriorityIdx = headers.findIndex(h => h.includes('epic') && h.includes('priority'));
    const storyIdx = headers.findIndex(h => h.includes('story') && !h.includes('priority'));
    const storyPriorityIdx = headers.findIndex(h => h.includes('story') && h.includes('priority'));
    const estimationIdx = headers.findIndex(h => h.includes('estimation') || h.includes('est'));
    const assigneeIdx = headers.findIndex(h => h.includes('assignee') || h.includes('assign'));

    if (epicIdx === -1 || storyIdx === -1) {
      return { error: 'Required columns not found. Expected: Epic, Story' };
    }

    const items = [];
    let currentEpic = null;
    let currentEpicPriority = null;

    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i].split(delimiter).map(c => c.trim());
      
      // Skip if story is blank
      const storyName = storyIdx >= 0 && cells[storyIdx] ? cells[storyIdx] : '';
      if (!storyName) {
        continue;
      }

      // Check if this row has an epic (epic column is not blank)
      const epicName = epicIdx >= 0 && cells[epicIdx] ? cells[epicIdx] : '';
      if (epicName) {
        currentEpic = epicName;
        currentEpicPriority = epicPriorityIdx >= 0 && cells[epicPriorityIdx] ? cells[epicPriorityIdx] : null;
      }

      // If no epic in this row, use previous epic
      if (!currentEpic) {
        continue; // Skip stories without epic
      }

      const storyPriority = storyPriorityIdx >= 0 && cells[storyPriorityIdx] ? cells[storyPriorityIdx] : null;
      const estimation = estimationIdx >= 0 && cells[estimationIdx] ? cells[estimationIdx] : null;
      const assignee = assigneeIdx >= 0 && cells[assigneeIdx] ? cells[assigneeIdx] : null;

      items.push({
        epicName: currentEpic,
        epicPriority: currentEpicPriority,
        storyName: storyName,
        storyPriority: storyPriority,
        estimation: estimation,
        assignee: assignee,
        rowNumber: i + 1,
      });
    }

    return { items };
  };

  const validateBulkImportData = (items) => {
    const errors = [];
    const warnings = [];
    const employeeMap = new Map(employees.map(emp => [emp.name.toLowerCase(), emp]));

    // Group by epic to validate epic priority once per epic
    const epicGroups = new Map();
    for (const item of items) {
      if (!epicGroups.has(item.epicName)) {
        epicGroups.set(item.epicName, []);
      }
      epicGroups.get(item.epicName).push(item);
    }

    for (const [epicName, epicItems] of epicGroups.entries()) {
      const firstItem = epicItems[0];
      
      // Validate epic priority (mandatory, must be integer)
      if (!firstItem.epicPriority || firstItem.epicPriority.trim() === '') {
        errors.push(`Epic "${epicName}": Epic priority is mandatory`);
      } else {
        const priority = parseInt(firstItem.epicPriority);
        if (isNaN(priority) || !Number.isInteger(parseFloat(firstItem.epicPriority)) || priority < 1) {
          errors.push(`Epic "${epicName}": Epic priority must be a positive integer`);
        }
      }

      // Validate each story in this epic
      for (const item of epicItems) {
        // Validate story priority (default to 1)
        if (item.storyPriority && item.storyPriority.trim() !== '') {
          const priority = parseInt(item.storyPriority);
          if (isNaN(priority) || priority < 1 || priority > 5) {
            warnings.push(`Row ${item.rowNumber}: Story priority invalid for "${item.storyName}", defaulting to 1`);
          }
        }

        // Validate estimation
        if (item.estimation && item.estimation.trim() !== '') {
          const est = parseFloat(item.estimation);
          if (isNaN(est) || est <= 0) {
            warnings.push(`Row ${item.rowNumber}: Estimation invalid for "${item.storyName}", will be ignored`);
          }
        }

        // Validate assignee
        if (item.assignee && item.assignee.trim() !== '') {
          const assigneeLower = item.assignee.toLowerCase();
          if (!employeeMap.has(assigneeLower)) {
            warnings.push(`Row ${item.rowNumber}: Could not identify employee "${item.assignee}" for story "${item.storyName}"`);
          }
        }
      }
    }

    return { errors, warnings };
  };

  const handleBulkImportPaste = () => {
    setError(null);
    const parsed = parseBulkImportData(bulkImportText);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }

    if (!parsed.items || parsed.items.length === 0) {
      setError('No valid data found. Please check your format.');
      return;
    }

    const validation = validateBulkImportData(parsed.items);
    if (validation.errors.length > 0) {
      setError(`Validation errors:\n${validation.errors.join('\n')}\n\nPlease fix these errors before importing.`);
      return;
    }

    // Prepare confirmation data summary
    const employeeMap = new Map(employees.map(emp => [emp.name.toLowerCase(), emp]));
    const epicMap = new Map(epics.map(epic => [epic.name.toLowerCase(), epic]));
    
    const epicGroups = new Map();
    for (const item of parsed.items) {
      if (!epicGroups.has(item.epicName)) {
        epicGroups.set(item.epicName, []);
      }
      epicGroups.get(item.epicName).push(item);
    }

    const summary = {
      totalEpics: epicGroups.size,
      newEpics: 0,
      existingEpics: [],
      totalStories: parsed.items.length,
      storiesWithDefaults: [],
      storiesWithAssignee: 0,
      storiesWithEstimation: 0,
    };

    for (const [epicName, items] of epicGroups.entries()) {
      const epicNameLower = epicName.toLowerCase();
      if (epicMap.has(epicNameLower)) {
        summary.existingEpics.push(epicName);
      } else {
        summary.newEpics++;
      }

      for (const item of items) {
        if (!item.storyPriority || item.storyPriority.trim() === '') {
          summary.storiesWithDefaults.push(item.storyName);
        }
        if (item.assignee && item.assignee.trim() !== '') {
          const assigneeLower = item.assignee.toLowerCase();
          if (employeeMap.has(assigneeLower)) {
            summary.storiesWithAssignee++;
          }
        }
        if (item.estimation && item.estimation.trim() !== '') {
          const est = parseFloat(item.estimation);
          if (!isNaN(est) && est > 0) {
            summary.storiesWithEstimation++;
          }
        }
      }
    }

    setBulkImportConfirmData(summary);
    setBulkImportConfirmOpen(true);
  };

  const handleBulkImportConfirm = async () => {
    setBulkImportConfirmOpen(false);
    setProcessingBulkImport(true);
    setBulkImportOpen(false);
    setError(null);

    try {
      const parsed = parseBulkImportData(bulkImportText);
      if (parsed.error) {
        setBulkImportResults({
          success: false,
          error: parsed.error,
          created: 0,
          errors: [],
          warnings: [],
        });
        setBulkImportResultsOpen(true);
        setProcessingBulkImport(false);
        return;
      }

      const validation = validateBulkImportData(parsed.items);
      if (validation.errors.length > 0) {
        setBulkImportResults({
          success: false,
          error: 'Validation failed',
          created: 0,
          errors: validation.errors,
          warnings: validation.warnings,
        });
        setBulkImportResultsOpen(true);
        setProcessingBulkImport(false);
        return;
      }

      // Create epics and stories
      const employeeMap = new Map(employees.map(emp => [emp.name.toLowerCase(), emp]));
      const epicMap = new Map(epics.map(epic => [epic.name.toLowerCase(), epic]));
      const createdEpics = new Map();
      const createdStories = [];
      const errors = [];
      const warnings = validation.warnings;
      const existingEpics = [];

      // Group items by epic
      const epicGroups = new Map();
      for (const item of parsed.items) {
        if (!epicGroups.has(item.epicName)) {
          epicGroups.set(item.epicName, []);
        }
        epicGroups.get(item.epicName).push(item);
      }

      // Create or find epics
      for (const [epicName, items] of epicGroups.entries()) {
        const epicNameLower = epicName.toLowerCase();
        let epicId = null;

        if (epicMap.has(epicNameLower)) {
          epicId = epicMap.get(epicNameLower).id;
          existingEpics.push(epicName);
        } else {
          try {
            const firstItem = items[0];
            const priority = parseInt(firstItem.epicPriority);
            if (isNaN(priority) || !Number.isInteger(parseFloat(firstItem.epicPriority)) || priority < 1) {
              errors.push(`Epic "${epicName}": Invalid priority value`);
              continue;
            }
            const epicData = {
              name: epicName,
              priority: priority,
              status: 'planned',
            };
            const response = await epicsAPI.create(epicData);
            epicId = response.data.id;
            createdEpics.set(epicName, epicId);
          } catch (error) {
            errors.push(`Failed to create epic "${epicName}": ${error.response?.data?.error || error.message}`);
            continue;
          }
        }

        // Create stories for this epic
        for (const item of items) {
          try {
            const storyPriority = item.storyPriority ? parseInt(item.storyPriority) : 1;
            const estimatedHours = item.estimation ? parseFloat(item.estimation) : null;
            const assigneeName = item.assignee ? item.assignee.trim() : null;
            let assigneeId = null;
            let assigneeLocked = false;

            if (assigneeName) {
              const assigneeLower = assigneeName.toLowerCase();
              const employee = employeeMap.get(assigneeLower);
              if (employee) {
                assigneeId = employee.id;
                assigneeLocked = true;
              }
            }

            // Status should be 'planned' only if story has estimation
            // Without estimation, auto-assign cannot allocate days, so it can't be planned
            const status = estimatedHours ? 'planned' : 'backlog';

            const storyData = {
              epicId: epicId,
              name: item.storyName,
              priority: storyPriority,
              status: status,
              estimatedHours: estimatedHours,
              assigneeId: assigneeId,
              assigneeLocked: assigneeLocked,
            };

            await storiesAPI.create(storyData);
            createdStories.push(item.storyName);
          } catch (error) {
            errors.push(`Row ${item.rowNumber}: Failed to create story "${item.storyName}": ${error.response?.data?.error || error.message}`);
          }
        }
      }

      setBulkImportResults({
        success: true,
        created: createdStories.length,
        createdEpics: createdEpics.size,
        existingEpics: existingEpics,
        errors: errors,
        warnings: warnings,
      });
      setBulkImportResultsOpen(true);
      setBulkImportText('');
      fetchData();
    } catch (error) {
      setBulkImportResults({
        success: false,
        error: error.message || 'Failed to process bulk import',
        created: 0,
        errors: [],
        warnings: [],
      });
      setBulkImportResultsOpen(true);
    } finally {
      setProcessingBulkImport(false);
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
        
        return `${startText} - ${endText}`;
      }
      
      // Fallback if end iteration not found
      if (startWeekInfo) {
        if (typeof startWeekInfo === 'number') {
          return `ITR${iteration.iterationNumber}.${startWeekInfo} - ITR${story.endIterationNumber}`;
        } else {
          return `ITR${iteration.iterationNumber}.${startWeekInfo.start} - ITR${story.endIterationNumber}`;
        }
      }
      return `ITR${iteration.iterationNumber} - ITR${story.endIterationNumber}`;
    } else if (story.spansIterations && story.endIterationNumber) {
      // Fallback: if iteration is null but spanning fields are set
      return `ITR? - ITR${story.endIterationNumber}`;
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
        'Estimated Hours': story.estimatedHours || '-',
        'Priority': `P${story.priority}`,
        'Status': story.status || '',
        'Task Type': story.taskType || '',
        'Assignee': assignee?.name || '-',
        'Iteration': iterationText,
        'Year Week': getYearWeekNumber(story.startDate, story.endDate),
        'Days': daysText,
        'Assignee Locked': story.assigneeLocked ? 'Yes' : 'No',
        'Iteration Locked': story.iterationLocked ? 'Yes' : 'No',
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

  // Epic helper functions
  const getEpicStories = (epicId) => {
    return stories.filter(story => story.epicId === epicId);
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

  const calculateEpicStatus = (epicId) => {
    const epicStories = getEpicStories(epicId);
    if (epicStories.length === 0) return 'planned';

    const statusCounts = epicStories.reduce((acc, story) => {
      acc[story.status] = (acc[story.status] || 0) + 1;
      return acc;
    }, {});

    if (statusCounts.completed === epicStories.length) return 'completed';
    if (statusCounts.inProgress > 0) return 'active';
    if (statusCounts.planned > 0) return 'active';
    if (statusCounts.backlog === epicStories.length) return 'planned';
    return 'active';
  };

  const getEpicDisplayStatus = (epic) => {
    return calculateEpicStatus(epic.id);
  };

  const hasManualStatusOverride = (epic) => {
    const calculated = calculateEpicStatus(epic.id);
    return epic.status && epic.status !== calculated;
  };

  const getEpicDates = (epic) => {
    const epicStories = getEpicStories(epic.id);
    
    if (epic.startDate && epic.endDate) {
      return { startDate: epic.startDate, endDate: epic.endDate };
    }
    
    if (epicStories.length === 0) {
      return { startDate: null, endDate: null };
    }
    
    const storiesWithDates = epicStories.filter(s => s.startDate && s.endDate);
    if (storiesWithDates.length === 0) {
      return { startDate: null, endDate: null };
    }
    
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

  const getEpicIterations = (epic) => {
    const dates = getEpicDates(epic);
    if (!dates.startDate || !dates.endDate) return [];
    
    try {
      const epicStart = parseISO(dates.startDate);
      const epicEnd = parseISO(dates.endDate);
      
      return iterations.filter(iter => {
        const iterStart = parseISO(iter.startDate);
        const iterEnd = parseISO(iter.endDate);
        return (iterStart <= epicEnd && iterEnd >= epicStart);
      });
    } catch (error) {
      return [];
    }
  };

  const getEpicIterationWeekNumber = (epicStartDate, epicEndDate, iteration) => {
    if (!epicStartDate || !iteration) return null;
    try {
      const epicStart = parseISO(epicStartDate);
      const iterationStart = parseISO(iteration.startDate);
      
      let startWorkingDays = 0;
      const startDays = eachDayOfInterval({ start: iterationStart, end: epicStart });
      
      for (const day of startDays) {
        const dayOfWeek = day.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
          startWorkingDays++;
        }
      }
      
      const startWeekNumber = Math.ceil(startWorkingDays / 5);
      
      if (!epicEndDate || epicStartDate === epicEndDate) {
        return startWeekNumber;
      }
      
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
    
    const sortedIters = epicIterations.sort((a, b) => 
      new Date(a.startDate) - new Date(b.startDate)
    );
    
    const firstIter = sortedIters[0];
    const lastIter = sortedIters[sortedIters.length - 1];
    
    const firstWeekInfo = getEpicIterationWeekNumber(dates.startDate, dates.endDate, firstIter);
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

  // Epic handlers
  const handleOpenEpicDialog = async (epic = null) => {
    if (epic) {
      setEditingEpic(epic);
      setEpicFormData({
        name: epic.name,
        description: epic.description || '',
        priority: epic.priority,
        startDate: epic.startDate || '',
        endDate: epic.endDate || '',
        status: epic.status,
        keywords: epic.keywords || '',
      });
      await loadEpicDependencies(epic.id);
    } else {
      setEditingEpic(null);
      setEpicFormData({
        name: '',
        description: '',
        priority: 3,
        startDate: '',
        endDate: '',
        status: 'planned',
        keywords: '',
      });
      setEpicDependencies([]);
    }
    setEpicDialogOpen(true);
  };

  const loadEpicDependencies = async (epicId) => {
    try {
      setLoadingEpicDependencies(true);
      const response = await epicsAPI.getDependencies(epicId);
      setEpicDependencies(response.data || []);
    } catch (error) {
      console.error('Failed to load dependencies:', error);
      setEpicDependencies([]);
    } finally {
      setLoadingEpicDependencies(false);
    }
  };

  const handleSubmitEpic = async () => {
    try {
      setError(null);
      if (editingEpic) {
        await epicsAPI.update(editingEpic.id, epicFormData);
      } else {
        await epicsAPI.create(epicFormData);
      }
      setEpicDialogOpen(false);
      fetchData();
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to save epic');
    }
  };

  const handleDeleteEpic = async (id) => {
    if (window.confirm('Are you sure you want to delete this epic?')) {
      try {
        await epicsAPI.delete(id);
        fetchData();
      } catch (error) {
        setError('Failed to delete epic');
      }
    }
  };

  const handleAddEpicDependency = async () => {
    if (!editingEpic || !epicDependencyTarget) return;
    
    try {
      await epicsAPI.addDependency(editingEpic.id, epicDependencyTarget);
      await loadEpicDependencies(editingEpic.id);
      setAddEpicDependencyOpen(false);
      setEpicDependencyTarget('');
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to add dependency');
    }
  };

  const handleRemoveEpicDependency = async (dependencyId) => {
    if (!editingEpic) return;
    
    try {
      await epicsAPI.removeDependency(editingEpic.id, dependencyId);
      await loadEpicDependencies(editingEpic.id);
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to remove dependency');
    }
  };

  // Render story row (reusable for both views)
  const renderStoryRow = (story) => {
    const epic = epics.find(e => e.id === story.epicId);
    const assignee = employees.find(e => e.id === story.assigneeId);
    const iteration = iterations.find(i => i.id === story.iterationId);
    
    // Check for overlaps
    const storyOverlaps = overlapMap.get(story.id) || [];
    const hasOverlap = storyOverlaps.length > 0;
    
    // Check readiness status
    const isReady = story.figmaReady && story.groomingComplete && story.solutioningComplete;
    const readinessStatus = {
      figma: story.figmaReady,
      grooming: story.groomingComplete,
      solutioning: story.solutioningComplete,
    };
    
    // Check translation status
    // Calculate expected date from end date + 2 weeks if not set
    const translationExpectedDate = story.translationExpectedDate || 
      (story.needsTranslation && story.endDate ? format(addDays(parseISO(story.endDate), 14), 'yyyy-MM-dd') : null);
    const translationStatus = story.needsTranslation ? {
      expected: translationExpectedDate,
      received: !!story.translationReceivedDate,
      isOverdue: translationExpectedDate && isAfter(new Date(), parseISO(translationExpectedDate)) && !story.translationReceivedDate,
    } : null;
    
    return (
      <TableRow 
        key={story.id}
        sx={{
          bgcolor: hasOverlap ? 'error.light' : 'transparent',
          '&:hover': {
            bgcolor: hasOverlap ? 'error.main' : 'action.hover',
          },
        }}
      >
        <TableCell padding="checkbox">
          <Checkbox
            checked={selectedStories.has(story.id)}
            onChange={() => handleSelectStory(story.id)}
          />
        </TableCell>
        <TableCell sx={{ fontWeight: 600 }}>{story.name}</TableCell>
        {viewMode === 'stories' && <TableCell>{epic?.name || '-'}</TableCell>}
        {viewMode === 'stories' && (
          <TableCell sx={{ width: '100px', maxWidth: '100px' }}>
            {epic?.priority ? (
              <Chip label={`P${epic.priority}`} size="small" color="primary" variant="outlined" />
            ) : '-'}
          </TableCell>
        )}
        <TableCell>
          {story.estimatedHours ? `${story.estimatedHours}h` : '-'}
          {hasOverlap && (
            <Chip 
              icon={<WarningIcon />} 
              label="Overlap" 
              size="small" 
              color="error" 
              sx={{ ml: 1 }}
              title={`Overlaps with: ${storyOverlaps.map(o => o.stories.find(s => s.id !== story.id)?.name).filter(Boolean).join(', ')}`}
            />
          )}
        </TableCell>
        <TableCell sx={{ width: '120px', maxWidth: '120px' }}>
          <Box display="flex" alignItems="center" gap={0.5}>
            <Chip label={`P${story.priority}`} size="small" />
            {!isReady && (
              <Box display="flex" gap={0.25} title={`Readiness: Figma: ${readinessStatus.figma ? '✓' : '✗'}, Grooming: ${readinessStatus.grooming ? '✓' : '✗'}, Solutioning: ${readinessStatus.solutioning ? '✓' : '✗'}`}>
                {!readinessStatus.figma && <DesignServicesIcon fontSize="small" color="warning" />}
                {!readinessStatus.grooming && <GroupIcon fontSize="small" color="warning" />}
                {!readinessStatus.solutioning && <BuildIcon fontSize="small" color="warning" />}
              </Box>
            )}
            {isReady ? <CheckCircleIcon fontSize="small" color="success" /> : null}
          </Box>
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
        <TableCell>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <span>{assignee?.name || '-'}</span>
            {assignee && (
              <IconButton
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleAssigneeLock(story);
                }}
                sx={{ p: 0.25, minWidth: 'auto', width: '20px', height: '20px' }}
                color={story.assigneeLocked ? 'primary' : 'default'}
                title={story.assigneeLocked ? 'Assignee is locked' : 'Click to lock assignee'}
              >
                {story.assigneeLocked ? <LockIcon sx={{ fontSize: '14px' }} /> : <LockOpenIcon sx={{ fontSize: '14px' }} />}
              </IconButton>
            )}
          </Box>
        </TableCell>
        <TableCell>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <span>{formatIterationWithWeek(story, iteration)}</span>
            {iteration && (
              <IconButton
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleIterationLock(story);
                }}
                sx={{ p: 0.25, minWidth: 'auto', width: '20px', height: '20px' }}
                color={story.iterationLocked ? 'primary' : 'default'}
                title={story.iterationLocked ? 'Iteration is locked' : 'Click to lock iteration'}
              >
                {story.iterationLocked ? <LockIcon sx={{ fontSize: '14px' }} /> : <LockOpenIcon sx={{ fontSize: '14px' }} />}
              </IconButton>
            )}
          </Box>
        </TableCell>
        <TableCell>
          {getYearWeekNumber(story.startDate, story.endDate)}
          {translationStatus && (
            <Box display="flex" alignItems="center" gap={0.5} mt={0.5}>
              <TranslateIcon fontSize="small" color={translationStatus.received ? 'success' : translationStatus.isOverdue ? 'error' : 'warning'} />
              {translationStatus.isOverdue && (
                <Chip label="Overdue" size="small" color="error" />
              )}
              {translationStatus.expected && !translationStatus.received && !translationStatus.isOverdue && (
                <Typography variant="caption" color="text.secondary">
                  Due: {format(parseISO(translationStatus.expected), 'MMM dd')}
                </Typography>
              )}
            </Box>
          )}
        </TableCell>
        <TableCell sx={{ whiteSpace: 'normal', wordBreak: 'break-word', maxWidth: '200px' }}>
          {story.startDate && story.endDate ? (
            story.startDay && story.endDay ? (
              story.spansIterations && story.endIterationNumber && iteration ? (
                `ITR${iteration.iterationNumber} D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to ITR${story.endIterationNumber} D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
              ) : story.spansIterations && story.endIterationNumber ? (
                `ITR? D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to ITR${story.endIterationNumber} D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
              ) : (
                `D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
              )
            ) : (
              `${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} to ${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
            )
          ) : '-'}
        </TableCell>
        <TableCell align="right">
          <Box sx={{ display: 'flex', flexWrap: 'nowrap', gap: 0.5, justifyContent: 'flex-end' }}>
            <IconButton
              size="small"
              onClick={() => handleToggleBothLocks(story)}
              color={(story.assigneeLocked && story.iterationLocked) ? 'primary' : 'default'}
              title={(story.assigneeLocked && story.iterationLocked) ? 'Both assignee and iteration are locked' : 'Click to lock both assignee and iteration'}
            >
              {(story.assigneeLocked && story.iterationLocked) ? <LockIcon /> : <LockOpenIcon />}
            </IconButton>
            <IconButton
              size="small"
              onClick={() => handleAutoPlan(story)}
              disabled={autoPlanningStoryId === story.id || story.status === 'backlog' || story.status === 'completed' || (story.assigneeLocked && story.iterationLocked)}
              title={
                story.status === 'backlog' || story.status === 'completed'
                  ? 'Cannot auto-plan story in this status'
                  : (story.assigneeLocked && story.iterationLocked)
                  ? 'Cannot auto-plan story with both assignee and iteration locked'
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
          </Box>
        </TableCell>
      </TableRow>
    );
  };

  // Helper function to check story readiness
  const getStoryReadiness = (story) => {
    const figma = story.figmaReady || false;
    const grooming = story.groomingComplete || false;
    const solutioning = story.solutioningComplete || false;
    const readyCount = [figma, grooming, solutioning].filter(Boolean).length;
    
    if (readyCount === 3) return 'ready';
    if (readyCount > 0) return 'partial';
    return 'not-ready';
  };

  // Helper function to check translation status
  const getTranslationStatus = (story) => {
    if (!story.needsTranslation) return 'none';
    if (story.translationReceivedDate) return 'complete';
    // Calculate expected date from end date + 2 weeks if not set
    const expectedDate = story.translationExpectedDate || 
      (story.endDate ? format(addDays(parseISO(story.endDate), 14), 'yyyy-MM-dd') : null);
    if (expectedDate && isAfter(new Date(), parseISO(expectedDate))) {
      return 'overdue';
    }
    if (expectedDate) return 'pending';
    return 'needed';
  };

  // Helper function to check if story has overlap
  const hasStoryOverlap = (story) => {
    return overlapMap.has(story.id) && overlapMap.get(story.id).length > 0;
  };

  const sortedStories = getSortedStories();
  
  // Calculate readiness metrics
  const calculateReadinessMetrics = () => {
    const relevantStories = sortedStories.filter(story => {
      if (selectedPI) {
        const storyIteration = iterations.find(i => i.id === story.iterationId);
        if (!storyIteration || storyIteration.piId !== selectedPI) return false;
      }
      if (selectedIteration && story.iterationId !== selectedIteration) return false;
      return true;
    });

    // Calculate relevant epics
    let relevantEpics = epics;
    if (selectedPI || selectedIteration) {
      const relevantEpicIds = new Set(relevantStories.map(s => s.epicId).filter(Boolean));
      relevantEpics = epics.filter(epic => relevantEpicIds.has(epic.id));
    }

    const total = relevantStories.length;
    const totalEpics = relevantEpics.length;
    let fullyReady = 0;
    let partiallyReady = 0;
    let notReady = 0;
    let figmaReady = 0;
    let groomingComplete = 0;
    let solutioningComplete = 0;
    let completedCount = 0;
    let inProgressCount = 0;
    let notStartedCount = 0;

    relevantStories.forEach(story => {
      const readiness = getStoryReadiness(story);
      if (readiness === 'ready') fullyReady++;
      else if (readiness === 'partial') partiallyReady++;
      else notReady++;

      if (story.figmaReady) figmaReady++;
      if (story.groomingComplete) groomingComplete++;
      if (story.solutioningComplete) solutioningComplete++;
      
      // Count by status
      if (story.status === 'completed') completedCount++;
      else if (story.status === 'inProgress') inProgressCount++;
      else if (story.status === 'backlog' || story.status === 'planned') notStartedCount++;
    });

    return {
      total,
      totalEpics,
      fullyReady,
      partiallyReady,
      notReady,
      figmaReady,
      groomingComplete,
      solutioningComplete,
      completedCount,
      inProgressCount,
      notStartedCount,
      readinessPercentage: total > 0 ? Math.round((fullyReady / total) * 100) : 0,
    };
  };

  const readinessMetrics = calculateReadinessMetrics();
  
  // Apply all filters
  const filteredStories = sortedStories.filter(story => {
    // PI/Iteration filter
    if (selectedPI) {
      const storyIteration = iterations.find(i => i.id === story.iterationId);
      if (!storyIteration || storyIteration.piId !== selectedPI) return false;
    }
    if (selectedIteration && story.iterationId !== selectedIteration) return false;
    
    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const storyName = (story.name || '').toLowerCase();
      const storyDesc = (story.description || '').toLowerCase();
      const epic = epics.find(e => e.id === story.epicId);
      const epicName = (epic?.name || '').toLowerCase();
      const assignee = employees.find(e => e.id === story.assigneeId);
      const assigneeName = (assignee?.name || '').toLowerCase();
      
      if (!storyName.includes(query) && 
          !storyDesc.includes(query) && 
          !epicName.includes(query) && 
          !assigneeName.includes(query)) {
        return false;
      }
    }
    
    // Readiness filter
    if (readinessFilter !== 'all') {
      const readiness = getStoryReadiness(story);
      if (readiness !== readinessFilter) return false;
    }
    
    // Translation filter
    if (translationFilter !== 'all') {
      const translationStatus = getTranslationStatus(story);
      if (translationStatus !== translationFilter) return false;
    }
    
    // Overlap filter
    if (overlapFilter !== 'all') {
      const hasOverlap = hasStoryOverlap(story);
      if (overlapFilter === 'has-overlap' && !hasOverlap) return false;
      if (overlapFilter === 'no-overlap' && hasOverlap) return false;
    }
    
    // Status filter
    if (statusFilter !== 'all' && story.status !== statusFilter) {
      return false;
    }
    
    // Quick filter shortcuts
    if (quickFilter) {
      switch (quickFilter) {
        case 'not-ready':
          if (getStoryReadiness(story) === 'ready') return false;
          break;
        case 'overlaps':
          if (!hasStoryOverlap(story)) return false;
          break;
        case 'translation-needed':
          const transStatus = getTranslationStatus(story);
          if (transStatus === 'none' || transStatus === 'complete') return false;
          break;
        case 'at-risk':
          // Stories that are not ready OR have overlaps OR have overdue translations
          const isReady = getStoryReadiness(story) === 'ready';
          const hasOverlapRisk = hasStoryOverlap(story);
          const transOverdue = getTranslationStatus(story) === 'overdue';
          if (isReady && !hasOverlapRisk && !transOverdue) return false;
          break;
        default:
          break;
      }
    }
    
    return true;
  });
  
  // Clear all filters
  const clearAllFilters = () => {
    setSearchQuery('');
    setReadinessFilter('all');
    setTranslationFilter('all');
    setOverlapFilter('all');
    setStatusFilter('all');
    setQuickFilter(null);
  };
  
  // Apply quick filter
  const applyQuickFilter = (filter) => {
    if (quickFilter === filter) {
      setQuickFilter(null);
    } else {
      setQuickFilter(filter);
      // Auto-set related filters
      switch (filter) {
        case 'not-ready':
          setReadinessFilter('not-ready');
          break;
        case 'overlaps':
          setOverlapFilter('has-overlap');
          break;
        case 'translation-needed':
          setTranslationFilter('pending');
          break;
        default:
          break;
      }
    }
  };

  return (
    <Box>
      <Box mb={3}>
        <Box display="flex" alignItems="center" gap={2} mb={2}>
          <Typography variant="h4">Advanced PI & Iteration Planning</Typography>
          
          {/* Readiness Score Dashboard */}
          <Box sx={{ flexGrow: 1 }} />
          <Box display="flex" gap={1} alignItems="center">
            <DashboardIcon color="primary" />
            <Typography variant="body2" color="text.secondary">
              Readiness: <strong>{readinessMetrics.readinessPercentage}%</strong>
            </Typography>
          </Box>
        </Box>
        
        {/* Readiness Score Dashboard Cards */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                <Box display="flex" alignItems="center" justifyContent="space-between" gap={2}>
                  <Box display="flex" alignItems="center" gap={2}>
                    <Tooltip title="Total Epics">
                      <Box display="flex" alignItems="center" gap={0.75}>
                        <FolderIcon sx={{ color: 'primary.main', fontSize: 24 }} />
                        <Typography variant="h5">{readinessMetrics.totalEpics}</Typography>
                      </Box>
                    </Tooltip>
                    <Box sx={{ width: 1, height: 24, bgcolor: 'divider' }} />
                    <Tooltip title="Total Stories">
                      <Box display="flex" alignItems="center" gap={0.75}>
                        <ArticleIcon sx={{ color: 'primary.main', fontSize: 24 }} />
                        <Typography variant="h5">{readinessMetrics.total}</Typography>
                      </Box>
                    </Tooltip>
                  </Box>
                  <Box display="flex" gap={0.5} alignItems="center">
                    <Chip
                      label={readinessMetrics.completedCount}
                      size="small"
                      sx={{
                        height: 18,
                        bgcolor: 'success.main',
                        color: 'success.contrastText',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        '& .MuiChip-label': { px: 0.75 }
                      }}
                    />
                    <Chip
                      label={readinessMetrics.inProgressCount}
                      size="small"
                      sx={{
                        height: 18,
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        '& .MuiChip-label': { px: 0.75 }
                      }}
                    />
                    <Chip
                      label={readinessMetrics.notStartedCount}
                      size="small"
                      sx={{
                        height: 18,
                        bgcolor: 'grey.500',
                        color: 'common.white',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        '& .MuiChip-label': { px: 0.75 }
                      }}
                    />
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ position: 'relative', overflow: 'hidden' }}>
              <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                <Tooltip title="Fully Ready">
                  <Box display="flex" alignItems="center" gap={1.5}>
                    <CheckCircleIcon sx={{ color: 'success.main', fontSize: 28 }} />
                    <Box flex={1}>
                      <Box display="flex" alignItems="baseline" gap={0.5}>
                        <Typography variant="h5" color="success.main">
                          {readinessMetrics.fullyReady}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {readinessMetrics.total > 0 ? Math.round((readinessMetrics.fullyReady / readinessMetrics.total) * 100) : 0}%
                        </Typography>
                      </Box>
                    </Box>
                    <Box display="flex" gap={1} alignItems="center">
                      <Tooltip title="Figma Ready">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <DesignServicesIcon sx={{ fontSize: 18 }} color="success" />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.figmaReady}</Typography>
                        </Box>
                      </Tooltip>
                      <Tooltip title="Grooming Complete">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <GroupIcon sx={{ fontSize: 18 }} color="success" />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.groomingComplete}</Typography>
                        </Box>
                      </Tooltip>
                      <Tooltip title="Solutioning Complete">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <BuildIcon sx={{ fontSize: 18 }} color="success" />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.solutioningComplete}</Typography>
                        </Box>
                      </Tooltip>
                    </Box>
                  </Box>
                </Tooltip>
              </CardContent>
              <LinearProgress 
                variant="determinate" 
                value={readinessMetrics.total > 0 ? (readinessMetrics.fullyReady / readinessMetrics.total) * 100 : 0} 
                color="success"
                sx={{ 
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: 4,
                  borderRadius: '0 0 4px 4px'
                }}
              />
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ position: 'relative', overflow: 'hidden' }}>
              <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                <Tooltip title="Partially Ready">
                  <Box display="flex" alignItems="center" gap={1.5}>
                    <WarningIcon sx={{ color: 'warning.main', fontSize: 28 }} />
                    <Box flex={1}>
                      <Box display="flex" alignItems="baseline" gap={0.5}>
                        <Typography variant="h5" color="warning.main">
                          {readinessMetrics.partiallyReady}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {readinessMetrics.total > 0 ? Math.round((readinessMetrics.partiallyReady / readinessMetrics.total) * 100) : 0}%
                        </Typography>
                      </Box>
                    </Box>
                    <Box display="flex" gap={1} alignItems="center">
                      <Tooltip title="Figma Ready">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <DesignServicesIcon sx={{ fontSize: 18 }} color={readinessMetrics.figmaReady > 0 ? 'success' : 'disabled'} />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.figmaReady}</Typography>
                        </Box>
                      </Tooltip>
                      <Tooltip title="Grooming Complete">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <GroupIcon sx={{ fontSize: 18 }} color={readinessMetrics.groomingComplete > 0 ? 'success' : 'disabled'} />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.groomingComplete}</Typography>
                        </Box>
                      </Tooltip>
                      <Tooltip title="Solutioning Complete">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <BuildIcon sx={{ fontSize: 18 }} color={readinessMetrics.solutioningComplete > 0 ? 'success' : 'disabled'} />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.solutioningComplete}</Typography>
                        </Box>
                      </Tooltip>
                    </Box>
                  </Box>
                </Tooltip>
              </CardContent>
              <LinearProgress 
                variant="determinate" 
                value={readinessMetrics.total > 0 ? (readinessMetrics.partiallyReady / readinessMetrics.total) * 100 : 0} 
                color="warning"
                sx={{ 
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: 4,
                  borderRadius: '0 0 4px 4px'
                }}
              />
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ position: 'relative', overflow: 'hidden' }}>
              <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                <Tooltip title="Not Ready">
                  <Box display="flex" alignItems="center" gap={1.5}>
                    <WarningIcon sx={{ color: 'error.main', fontSize: 28 }} />
                    <Box flex={1}>
                      <Box display="flex" alignItems="baseline" gap={0.5}>
                        <Typography variant="h5" color="error.main">
                          {readinessMetrics.notReady}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {readinessMetrics.total > 0 ? Math.round((readinessMetrics.notReady / readinessMetrics.total) * 100) : 0}%
                        </Typography>
                      </Box>
                    </Box>
                    <Box display="flex" gap={1} alignItems="center">
                      <Tooltip title="Figma Not Ready">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <DesignServicesIcon sx={{ fontSize: 18 }} color="disabled" />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.total - readinessMetrics.figmaReady}</Typography>
                        </Box>
                      </Tooltip>
                      <Tooltip title="Grooming Not Complete">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <GroupIcon sx={{ fontSize: 18 }} color="disabled" />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.total - readinessMetrics.groomingComplete}</Typography>
                        </Box>
                      </Tooltip>
                      <Tooltip title="Solutioning Not Complete">
                        <Box display="flex" alignItems="center" gap={0.25}>
                          <BuildIcon sx={{ fontSize: 18 }} color="disabled" />
                          <Typography variant="caption" fontSize="0.75rem">{readinessMetrics.total - readinessMetrics.solutioningComplete}</Typography>
                        </Box>
                      </Tooltip>
                    </Box>
                  </Box>
                </Tooltip>
              </CardContent>
              <LinearProgress 
                variant="determinate" 
                value={readinessMetrics.total > 0 ? (readinessMetrics.notReady / readinessMetrics.total) * 100 : 0} 
                color="error"
                sx={{ 
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: 4,
                  borderRadius: '0 0 4px 4px'
                }}
              />
            </Card>
          </Grid>
        </Grid>
        
        {/* Search and Advanced Filters */}
        <Box sx={{ mb: 2, px: 2, py: 0, bgcolor: 'background.paper', borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
          <Box display="flex" alignItems="center" gap={1} mb={2}>
            {(searchQuery || readinessFilter !== 'all' || translationFilter !== 'all' || overlapFilter !== 'all' || statusFilter !== 'all' || quickFilter) && (
              <Button
                size="small"
                startIcon={<ClearIcon />}
                onClick={clearAllFilters}
                sx={{ ml: 'auto' }}
              >
                Clear All
              </Button>
            )}
          </Box>
          
          {/* Search Bar and Quick Filters Button */}
          <Box display="flex" gap={1} alignItems="center" sx={{ mb: 2 }}>
            <TextField
              fullWidth
              placeholder="Search stories, epics, assignees..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              size="small"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                endAdornment: searchQuery && (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setSearchQuery('')}>
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button
              size="small"
              startIcon={quickFiltersExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              onClick={() => setQuickFiltersExpanded(!quickFiltersExpanded)}
              sx={{ flexShrink: 0 }}
            >
              Quick Filters
            </Button>
          </Box>
          
          {/* Quick Action Filters */}
          <Collapse in={quickFiltersExpanded}>
            <Box mb={2}>
              <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                Quick Actions:
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
                <Chip
                  label="Not Ready"
                  onClick={() => applyQuickFilter('not-ready')}
                  color={quickFilter === 'not-ready' ? 'error' : 'default'}
                  variant={quickFilter === 'not-ready' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
                <Chip
                  label="Has Overlaps"
                  onClick={() => applyQuickFilter('overlaps')}
                  color={quickFilter === 'overlaps' ? 'error' : 'default'}
                  variant={quickFilter === 'overlaps' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
                <Chip
                  label="Translation Needed"
                  onClick={() => applyQuickFilter('translation-needed')}
                  color={quickFilter === 'translation-needed' ? 'warning' : 'default'}
                  variant={quickFilter === 'translation-needed' ? 'filled' : 'outlined'}
                  icon={<TranslateIcon />}
                  clickable
                />
                <Chip
                  label="At Risk"
                  onClick={() => applyQuickFilter('at-risk')}
                  color={quickFilter === 'at-risk' ? 'error' : 'default'}
                  variant={quickFilter === 'at-risk' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
              </Box>
              
              <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                Readiness Status:
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
                <Chip
                  label="All"
                  onClick={() => setReadinessFilter('all')}
                  color={readinessFilter === 'all' ? 'primary' : 'default'}
                  variant={readinessFilter === 'all' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="Fully Ready"
                  onClick={() => setReadinessFilter('ready')}
                  color={readinessFilter === 'ready' ? 'success' : 'default'}
                  variant={readinessFilter === 'ready' ? 'filled' : 'outlined'}
                  icon={<CheckCircleIcon />}
                  clickable
                />
                <Chip
                  label="Partially Ready"
                  onClick={() => setReadinessFilter('partial')}
                  color={readinessFilter === 'partial' ? 'warning' : 'default'}
                  variant={readinessFilter === 'partial' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
                <Chip
                  label="Not Ready"
                  onClick={() => setReadinessFilter('not-ready')}
                  color={readinessFilter === 'not-ready' ? 'error' : 'default'}
                  variant={readinessFilter === 'not-ready' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
              </Box>
              
              <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                Translation Status:
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
                <Chip
                  label="All"
                  onClick={() => setTranslationFilter('all')}
                  color={translationFilter === 'all' ? 'primary' : 'default'}
                  variant={translationFilter === 'all' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="Needs Translation"
                  onClick={() => setTranslationFilter('needed')}
                  color={translationFilter === 'needed' ? 'warning' : 'default'}
                  variant={translationFilter === 'needed' ? 'filled' : 'outlined'}
                  icon={<TranslateIcon />}
                  clickable
                />
                <Chip
                  label="Translation Pending"
                  onClick={() => setTranslationFilter('pending')}
                  color={translationFilter === 'pending' ? 'warning' : 'default'}
                  variant={translationFilter === 'pending' ? 'filled' : 'outlined'}
                  icon={<TranslateIcon />}
                  clickable
                />
                <Chip
                  label="Translation Overdue"
                  onClick={() => setTranslationFilter('overdue')}
                  color={translationFilter === 'overdue' ? 'error' : 'default'}
                  variant={translationFilter === 'overdue' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
                <Chip
                  label="Translation Complete"
                  onClick={() => setTranslationFilter('complete')}
                  color={translationFilter === 'complete' ? 'success' : 'default'}
                  variant={translationFilter === 'complete' ? 'filled' : 'outlined'}
                  icon={<CheckCircleIcon />}
                  clickable
                />
              </Box>
              
              <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                Overlap Status:
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
                <Chip
                  label="All"
                  onClick={() => setOverlapFilter('all')}
                  color={overlapFilter === 'all' ? 'primary' : 'default'}
                  variant={overlapFilter === 'all' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="Has Overlaps"
                  onClick={() => setOverlapFilter('has-overlap')}
                  color={overlapFilter === 'has-overlap' ? 'error' : 'default'}
                  variant={overlapFilter === 'has-overlap' ? 'filled' : 'outlined'}
                  icon={<WarningIcon />}
                  clickable
                />
                <Chip
                  label="No Overlaps"
                  onClick={() => setOverlapFilter('no-overlap')}
                  color={overlapFilter === 'no-overlap' ? 'success' : 'default'}
                  variant={overlapFilter === 'no-overlap' ? 'filled' : 'outlined'}
                  icon={<CheckCircleIcon />}
                  clickable
                />
              </Box>
              
              <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                Story Status:
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap">
                <Chip
                  label="All"
                  onClick={() => setStatusFilter('all')}
                  color={statusFilter === 'all' ? 'primary' : 'default'}
                  variant={statusFilter === 'all' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="Backlog"
                  onClick={() => setStatusFilter('backlog')}
                  color={statusFilter === 'backlog' ? 'default' : 'default'}
                  variant={statusFilter === 'backlog' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="Planned"
                  onClick={() => setStatusFilter('planned')}
                  color={statusFilter === 'planned' ? 'warning' : 'default'}
                  variant={statusFilter === 'planned' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="In Progress"
                  onClick={() => setStatusFilter('inProgress')}
                  color={statusFilter === 'inProgress' ? 'primary' : 'default'}
                  variant={statusFilter === 'inProgress' ? 'filled' : 'outlined'}
                  clickable
                />
                <Chip
                  label="Completed"
                  onClick={() => setStatusFilter('completed')}
                  color={statusFilter === 'completed' ? 'success' : 'default'}
                  variant={statusFilter === 'completed' ? 'filled' : 'outlined'}
                  icon={<CheckCircleIcon />}
                  clickable
                />
              </Box>
            </Box>
          </Collapse>
          
          
          {/* Active Filters Summary */}
          {(readinessFilter !== 'all' || translationFilter !== 'all' || overlapFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
            <Box sx={{ mt: 2, p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
              <Typography variant="caption" color="text.secondary">
                Showing {filteredStories.length} of {readinessMetrics.total} stories
                {searchQuery && ` matching "${searchQuery}"`}
              </Typography>
            </Box>
          )}
        </Box>
        
        {/* View Mode and Action Buttons */}
        <Box display="flex" alignItems="center" justifyContent="space-between" gap={2} mb={2} mt={2}>
          <Box display="flex" alignItems="center" gap={2}>
            <ToggleButtonGroup
              value={displayView}
              exclusive
              onChange={(e, newView) => newView && setDisplayView(newView)}
            >
              <ToggleButton 
                value="table"
                sx={{
                  '&.Mui-selected': {
                    backgroundColor: '#2196f3',
                    color: 'white',
                    '&:hover': {
                      backgroundColor: '#1976d2',
                    },
                  },
                  '&:not(.Mui-selected)': {
                    color: '#2196f3',
                    borderColor: '#2196f3',
                  },
                }}
              >
                <TableChartIcon sx={{ mr: 0.5 }} />
                Table
              </ToggleButton>
              <ToggleButton 
                value="gantt"
                sx={{
                  '&.Mui-selected': {
                    backgroundColor: '#4caf50',
                    color: 'white',
                    '&:hover': {
                      backgroundColor: '#388e3c',
                    },
                  },
                  '&:not(.Mui-selected)': {
                    color: '#4caf50',
                    borderColor: '#4caf50',
                  },
                }}
              >
                <TimelineIcon sx={{ mr: 0.5 }} />
                Timeline
              </ToggleButton>
              <ToggleButton 
                value="capacity"
                sx={{
                  '&.Mui-selected': {
                    backgroundColor: '#ff9800',
                    color: 'white',
                    '&:hover': {
                      backgroundColor: '#f57c00',
                    },
                  },
                  '&:not(.Mui-selected)': {
                    color: '#ff9800',
                    borderColor: '#ff9800',
                  },
                }}
              >
                <AssessmentIcon sx={{ mr: 0.5 }} />
                Capacity
              </ToggleButton>
            </ToggleButtonGroup>
            <Button 
              variant="contained" 
              startIcon={<AddIcon />} 
              onClick={() => handleOpenEpicDialog()}
            >
              Epic
            </Button>
            <Button 
              variant="contained" 
              startIcon={<AddIcon />} 
              onClick={() => handleOpen()}
            >
              Story
            </Button>
          </Box>
          <Box display="flex" alignItems="center" gap={2}>
            <Button 
              variant="outlined" 
              size="small"
              startIcon={<DownloadIcon />} 
              onClick={handleExportToExcel}
            >
              Export Excel
            </Button>
            <Button 
              variant="outlined" 
              size="small"
              startIcon={<UploadFileIcon />} 
              onClick={() => setBulkImportOpen(true)}
            >
              Bulk Import
            </Button>
          </Box>
        </Box>
        <Box display="flex" gap={2} alignItems="center" flexWrap="wrap">
          <FormControl sx={{ minWidth: 200 }} size="small">
            <InputLabel>Select PI for Auto-Assign</InputLabel>
            <Select
              value={selectedPI}
              onChange={async (e) => {
                setSelectedPI(e.target.value);
                setSelectedIteration(''); // Clear iteration when PI changes
                // Load overlaps for selected PI
                if (e.target.value) {
                  setTimeout(async () => {
                    await loadOverlaps();
                  }, 100);
                }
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
              onChange={async (e) => {
                setSelectedIteration(e.target.value);
                setSelectedPI(''); // Clear PI when iteration changes
                // Load overlaps for selected iteration
                if (e.target.value) {
                  setTimeout(async () => {
                    await loadOverlaps();
                  }, 100);
                }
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
            onClick={() => handleAutoAssign()}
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
          {(selectedPI || selectedIteration) && (
            <Button 
              variant="outlined" 
              color="warning"
              startIcon={<WarningIcon />} 
              onClick={loadOverlaps}
              disabled={loadingOverlaps}
            >
              {loadingOverlaps ? 'Checking...' : `Check Overlaps (${overlaps.length})`}
            </Button>
          )}
        </Box>
        {selectedStories.size > 0 && (
          <Box display="flex" gap={2} alignItems="center" sx={{ mt: 2, p: 2, bgcolor: 'action.selected', borderRadius: 1 }}>
            <Typography variant="body2" fontWeight={600}>
              {selectedStories.size} story/stories selected
            </Typography>
            <Button
              variant="outlined"
              size="small"
              onClick={() => setBulkUpdateDialogOpen(true)}
            >
              Bulk Update Readiness
            </Button>
            <Button
              variant="outlined"
              size="small"
              onClick={() => setBulkAssignDialogOpen(true)}
            >
              Bulk Assign/Status
            </Button>
            <Button
              variant="contained"
              size="small"
              color="primary"
              startIcon={<AutoAwesomeIcon />}
              onClick={() => setBulkAutoAssignDialogOpen(true)}
            >
              Bulk Auto-Assign
            </Button>
            <Button
              variant="outlined"
              size="small"
              startIcon={<DownloadIcon />}
              onClick={handleBulkExport}
            >
              Bulk Export
            </Button>
            <Button
              variant="text"
              size="small"
              onClick={() => setSelectedStories(new Set())}
            >
              Clear Selection
            </Button>
          </Box>
        )}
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

      {/* Overlap Detection Summary */}
      {overlaps.length > 0 && (
        <Alert 
          severity="error" 
          sx={{ mb: 2 }} 
          icon={<WarningIcon />}
          action={
            <Button color="inherit" size="small" onClick={loadOverlaps}>
              Refresh
            </Button>
          }
        >
          <Typography variant="body1" fontWeight={600} gutterBottom>
            {overlaps.length} Overlap{overlaps.length > 1 ? 's' : ''} Detected
          </Typography>
          <Box component="ul" sx={{ margin: 0, paddingLeft: 3, mt: 1 }}>
            {overlaps.slice(0, 5).map((overlap, idx) => (
              <li key={idx}>
                <Typography variant="body2">
                  <strong>{overlap.assigneeName}</strong>: {overlap.stories.map(s => s.name).join(' & ')} 
                  ({format(parseISO(overlap.overlapStart), 'MMM dd')} - {format(parseISO(overlap.overlapEnd), 'MMM dd')})
                </Typography>
              </li>
            ))}
            {overlaps.length > 5 && (
              <Typography variant="body2" color="text.secondary">
                ... and {overlaps.length - 5} more overlap{overlaps.length - 5 > 1 ? 's' : ''}
              </Typography>
            )}
          </Box>
        </Alert>
      )}

      {/* Display View: Capacity Heatmap */}
      {displayView === 'capacity' && (
        <CapacityHeatmap
          employees={employees}
          iterations={iterations}
          selectedPI={selectedPI}
          selectedIteration={selectedIteration}
          pis={pis}
        />
      )}

      {/* Display View: Gantt Chart */}
      {displayView === 'gantt' && (
        <GanttView
          stories={filteredStories}
          epics={epics}
          employees={employees}
          iterations={iterations}
          pis={pis}
          selectedPI={selectedPI}
          selectedIteration={selectedIteration}
          onStoryDateChange={handleStoryDateChange}
          onStoryClick={(story) => handleOpen(story)}
          dependencies={dependencies}
          overlaps={overlaps}
          leaves={leaves}
          holidays={holidays}
        />
      )}

      {/* Display View: Table */}
      {displayView === 'table' && (
        <>
          <Box display="flex" alignItems="center" gap={2} mb={2}>
            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(e, newMode) => newMode && setViewMode(newMode)}
            >
              <ToggleButton value="stories">Stories Only</ToggleButton>
              <ToggleButton value="combined">Combined View</ToggleButton>
            </ToggleButtonGroup>
          </Box>
          {viewMode === 'stories' ? (
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        indeterminate={selectedStories.size > 0 && selectedStories.size < filteredStories.length}
                        checked={filteredStories.length > 0 && selectedStories.size === filteredStories.length}
                        onChange={handleSelectAll}
                      />
                    </TableCell>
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
                <TableCell sx={{ width: '100px', maxWidth: '100px' }}>Epic Priority</TableCell>
                <TableCell>
                  <TableSortLabel
                    active={sortBy === 'estimatedHours'}
                    direction={sortBy === 'estimatedHours' ? sortOrder : 'asc'}
                    onClick={() => handleSort('estimatedHours')}
                  >
                    Est (h)
                  </TableSortLabel>
                </TableCell>
                <TableCell sx={{ width: '120px', maxWidth: '120px' }}>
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
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredStories.map((story) => renderStoryRow(story))}
            </TableBody>
          </Table>
        </TableContainer>
          ) : (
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
              {epics.map((epic) => {
                const epicStories = getEpicStories(epic.id);
                const dates = getEpicDates(epic);
                const isExpanded = expandedEpics.has(epic.id);
                
                return (
                  <React.Fragment key={epic.id}>
                    <TableRow>
                      <TableCell>
                        <Box display="flex" alignItems="center" gap={1}>
                          <IconButton size="small" onClick={() => toggleEpic(epic.id)}>
                            {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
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
                          />
                          {hasManualStatusOverride(epic) && (
                            <Chip 
                              label={`Manual: ${epic.status}`} 
                              color={epicStatusColors[epic.status] || 'default'} 
                              size="small" 
                              variant="outlined"
                            />
                          )}
                          {epicStories.length > 0 && (
                            <Chip 
                              label={`${epicStories.filter(s => s.status === 'completed').length}/${epicStories.length} done`}
                              size="small"
                              variant="outlined"
                              color={epicStories.filter(s => s.status === 'completed').length === epicStories.length ? 'success' : 'default'}
                            />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>{formatEpicIteration(epic)}</TableCell>
                      <TableCell>{getYearWeekNumber(dates.startDate, dates.endDate)}</TableCell>
                      <TableCell>{getDays(dates.startDate, dates.endDate)}</TableCell>
                      <TableCell>{dates.startDate ? format(new Date(dates.startDate), 'MMM dd, yyyy') : '-'}</TableCell>
                      <TableCell>{dates.endDate ? format(new Date(dates.endDate), 'MMM dd, yyyy') : '-'}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={() => handleOpenEpicDialog(epic)}>
                          <EditIcon />
                        </IconButton>
                        <IconButton size="small" onClick={() => handleDeleteEpic(epic.id)}>
                          <DeleteIcon />
                        </IconButton>
                        <IconButton 
                          size="small" 
                          onClick={() => handleOpen(null, epic.id)}
                          color="primary"
                        >
                          <AddIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={10}>
                        <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                          <Box sx={{ margin: 2 }}>
                            <Typography variant="h6" gutterBottom>
                              Stories ({epicStories.length})
                            </Typography>
                            {epicStories.length > 0 ? (
                              <Table size="small">
                                <TableHead>
                                  <TableRow>
                                    <TableCell>Name</TableCell>
                                    <TableCell>Est (h)</TableCell>
                                    <TableCell>Priority</TableCell>
                                    <TableCell>Status</TableCell>
                                    <TableCell>Assignee</TableCell>
                                    <TableCell>Iteration</TableCell>
                                    <TableCell>Year Week</TableCell>
                                    <TableCell>Days</TableCell>
                                    <TableCell align="right">Actions</TableCell>
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {epicStories.map((story) => {
                                    const assignee = employees.find(e => e.id === story.assigneeId);
                                    const iteration = iterations.find(i => i.id === story.iterationId);
                                    
                                    return (
                                      <TableRow key={story.id}>
                                        <TableCell sx={{ fontWeight: 600 }}>{story.name}</TableCell>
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
                                        <TableCell>
                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                            <span>{assignee?.name || '-'}</span>
                                            {assignee && (
                                              <IconButton
                                                size="small"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleToggleAssigneeLock(story);
                                                }}
                                                sx={{ p: 0.25, minWidth: 'auto', width: '20px', height: '20px' }}
                                                color={story.assigneeLocked ? 'primary' : 'default'}
                                                title={story.assigneeLocked ? 'Assignee is locked' : 'Click to lock assignee'}
                                              >
                                                {story.assigneeLocked ? <LockIcon sx={{ fontSize: '14px' }} /> : <LockOpenIcon sx={{ fontSize: '14px' }} />}
                                              </IconButton>
                                            )}
                                          </Box>
                                        </TableCell>
                                        <TableCell>
                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                            <span>{formatIterationWithWeek(story, iteration)}</span>
                                            {iteration && (
                                              <IconButton
                                                size="small"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleToggleIterationLock(story);
                                                }}
                                                sx={{ p: 0.25, minWidth: 'auto', width: '20px', height: '20px' }}
                                                color={story.iterationLocked ? 'primary' : 'default'}
                                                title={story.iterationLocked ? 'Iteration is locked' : 'Click to lock iteration'}
                                              >
                                                {story.iterationLocked ? <LockIcon sx={{ fontSize: '14px' }} /> : <LockOpenIcon sx={{ fontSize: '14px' }} />}
                                              </IconButton>
                                            )}
                                          </Box>
                                        </TableCell>
                                        <TableCell>{getYearWeekNumber(story.startDate, story.endDate)}</TableCell>
                                        <TableCell sx={{ whiteSpace: 'normal', wordBreak: 'break-word', maxWidth: '200px' }}>
                                          {story.startDay && story.endDay && story.startDate && story.endDate ? (
                                            story.spansIterations && story.endIterationNumber && iteration ? (
                                              `ITR${iteration.iterationNumber} D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to ITR${story.endIterationNumber} D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                                            ) : story.spansIterations && story.endIterationNumber ? (
                                              `ITR? D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to ITR${story.endIterationNumber} D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                                            ) : (
                                              `D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                                            )
                                          ) : '-'}
                                        </TableCell>
                                        <TableCell align="right">
                                          <Box sx={{ display: 'flex', flexWrap: 'nowrap', gap: 0.5, justifyContent: 'flex-end' }}>
                                            <IconButton
                                              size="small"
                                              onClick={() => {
                                                const bothLocked = story.assigneeLocked && story.iterationLocked;
                                                if (bothLocked) {
                                                  // Unlock both
                                                  handleToggleAssigneeLock(story);
                                                  setTimeout(() => handleToggleIterationLock(story), 100);
                                                } else {
                                                  // Lock both
                                                  if (!story.assigneeLocked) handleToggleAssigneeLock(story);
                                                  if (!story.iterationLocked) handleToggleIterationLock(story);
                                                }
                                              }}
                                              color={(story.assigneeLocked && story.iterationLocked) ? 'primary' : 'default'}
                                              title={(story.assigneeLocked && story.iterationLocked) ? 'Both assignee and iteration are locked' : 'Click to lock both assignee and iteration'}
                                            >
                                              {(story.assigneeLocked && story.iterationLocked) ? <LockIcon /> : <LockOpenIcon />}
                                            </IconButton>
                                            <IconButton
                                              size="small"
                                              onClick={() => handleAutoPlan(story)}
                                              disabled={autoPlanningStoryId === story.id || story.status === 'backlog' || story.status === 'completed' || (story.assigneeLocked && story.iterationLocked)}
                                              title={
                                                story.status === 'backlog' || story.status === 'completed'
                                                  ? 'Cannot auto-plan story in this status'
                                                  : (story.assigneeLocked && story.iterationLocked)
                                                  ? 'Cannot auto-plan story with both assignee and iteration locked'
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
                                          </Box>
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            ) : (
                              <Typography variant="body2" color="text.secondary">
                                No stories assigned to this epic yet.
                              </Typography>
                            )}
                          </Box>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  </React.Fragment>
                );
              })}
            </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}

      <Dialog 
        open={open} 
        onClose={handleClose} 
        maxWidth="md" 
        fullWidth
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            handleSubmit();
          }
        }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box display="flex" alignItems="center" justifyContent="space-between">
            <Box display="flex" alignItems="center" gap={1}>
              <InfoIcon color="primary" />
              <Typography variant="h6">{editing ? 'Edit Story' : 'Add Story'}</Typography>
            </Box>
            {editing && (
              <Chip 
                label={formData.status} 
                color={storyStatusColors[formData.status] || 'default'}
                size="small"
              />
            )}
          </Box>
        </DialogTitle>
        <Divider />
        <DialogContent sx={{ p: 0 }}>
          <Tabs 
            value={storyDialogTab} 
            onChange={(e, newValue) => setStoryDialogTab(newValue)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
          >
            <Tab icon={<InfoIcon />} iconPosition="start" label="Basic Info & Planning" />
            <Tab icon={<CheckCircleOutlineIcon />} iconPosition="start" label="Readiness" />
            {editing && <Tab icon={<LinkIcon />} iconPosition="start" label="Dependencies" />}
            {editing && <Tab icon={<ArticleIcon />} iconPosition="start" label="Notes & Activity" />}
          </Tabs>
          
          <Box sx={{ p: 3, maxHeight: '60vh', overflowY: 'auto' }}>
            {/* Tab 0: Basic Info & Planning */}
            {storyDialogTab === 0 && (
              <Stack spacing={2}>
                <TextField
                  fullWidth
                  label="Name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  autoFocus
                  helperText="Enter a clear, descriptive name for this story"
                />
                <FormControl fullWidth>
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
                <Stack direction="row" spacing={2}>
                  <TextField
                    label="Priority"
                    type="number"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) || 0 })}
                    inputProps={{ min: 1 }}
                    required
                    helperText="Lower = Higher priority"
                    sx={{ width: '120px' }}
                  />
                  <TextField
                    fullWidth
                    select
                    label="Status"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <MenuItem value="backlog">Backlog</MenuItem>
                    <MenuItem value="planned">Planned</MenuItem>
                    <MenuItem value="inProgress">In Progress</MenuItem>
                    <MenuItem value="completed">Completed</MenuItem>
                  </TextField>
                  <TextField
                    fullWidth
                    select
                    label="Task Type"
                    value={formData.taskType}
                    onChange={(e) => setFormData({ ...formData, taskType: e.target.value })}
                  >
                    <MenuItem value="development">Development</MenuItem>
                    <MenuItem value="maintenance">Maintenance</MenuItem>
                    <MenuItem value="improvement">Improvement</MenuItem>
                  </TextField>
                </Stack>
                <Divider sx={{ my: 1 }} />
                <Stack direction="row" spacing={2}>
                  <FormControl fullWidth>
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
                  <FormControl fullWidth>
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
                    label="Estimated Hours"
                    type="number"
                    value={formData.estimatedHours}
                    onChange={(e) => setFormData({ ...formData, estimatedHours: e.target.value })}
                    helperText="Estimated time to complete"
                  />
                </Stack>
                
                {editing && (editing.assigneeId || editing.iterationId) && (
                  <Box sx={{ mt: 2, p: 2, bgcolor: 'action.hover', borderRadius: 1 }}>
                    <Typography variant="subtitle2" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <LockIcon fontSize="small" /> Lock Settings
                    </Typography>
                    {editing.assigneeId && (
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={editing.assigneeLocked}
                            onChange={() => {
                              const newLocked = !editing.assigneeLocked;
                              setEditing({ ...editing, assigneeLocked: newLocked });
                              handleToggleAssigneeLock({ ...editing, assigneeLocked: newLocked });
                            }}
                          />
                        }
                        label="Lock Assignee (prevent auto-assign changes)"
                        sx={{ mt: 1 }}
                      />
                    )}
                    {editing.iterationId && (
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={editing.iterationLocked}
                            onChange={() => {
                              const newLocked = !editing.iterationLocked;
                              setEditing({ ...editing, iterationLocked: newLocked });
                              handleToggleIterationLock({ ...editing, iterationLocked: newLocked });
                            }}
                          />
                        }
                        label="Lock Iteration (prevent auto-assign changes)"
                        sx={{ mt: 1 }}
                      />
                    )}
                  </Box>
                )}
                <Divider sx={{ my: 1 }} />
                <TextField
                  fullWidth
                  label="Description"
                  multiline
                  rows={4}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  helperText="Provide detailed description of the story requirements"
                />
                <TextField
                  fullWidth
                  label="Keywords"
                  value={formData.keywords || ''}
                  onChange={(e) => setFormData({ ...formData, keywords: e.target.value })}
                  helperText="Comma-separated keywords for news search (e.g., security, API, outage)"
                  placeholder="e.g., security, API, outage, holiday"
                />
              </Stack>
            )}

            {/* Tab 1: Readiness */}
            {storyDialogTab === 1 && (
              <Stack spacing={3}>
                <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>
                  <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <BuildIcon /> Task Readiness
                  </Typography>
                  <Stack spacing={1.5}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={formData.figmaReady}
                          onChange={(e) => setFormData({ ...formData, figmaReady: e.target.checked })}
                        />
                      }
                      label={
                        <Box display="flex" alignItems="center" gap={1}>
                          <DesignServicesIcon fontSize="small" />
                          <Typography>Figma Ready</Typography>
                        </Box>
                      }
                    />
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={formData.groomingComplete}
                          onChange={(e) => setFormData({ ...formData, groomingComplete: e.target.checked })}
                        />
                      }
                      label={
                        <Box display="flex" alignItems="center" gap={1}>
                          <GroupIcon fontSize="small" />
                          <Typography>Grooming Complete</Typography>
                        </Box>
                      }
                    />
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={formData.solutioningComplete}
                          onChange={(e) => setFormData({ ...formData, solutioningComplete: e.target.checked })}
                        />
                      }
                      label={
                        <Box display="flex" alignItems="center" gap={1}>
                          <BuildIcon fontSize="small" />
                          <Typography>Solutioning Complete</Typography>
                        </Box>
                      }
                    />
                  </Stack>
                </Box>
                
                <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>
                  <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <TranslateIcon /> Translation Tracking
                  </Typography>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={formData.needsTranslation}
                        onChange={(e) => {
                          const needsTranslation = e.target.checked;
                          // Calculate expected date from story end date + 2 weeks
                          let expectedDate = '';
                          if (needsTranslation && editing?.endDate) {
                            expectedDate = format(addDays(parseISO(editing.endDate), 14), 'yyyy-MM-dd');
                          } else if (needsTranslation && formData.endDate) {
                            expectedDate = format(addDays(parseISO(formData.endDate), 14), 'yyyy-MM-dd');
                          }
                          setFormData({ 
                            ...formData, 
                            needsTranslation,
                            translationRequestDate: null,
                            translationExpectedDate: expectedDate,
                          });
                        }}
                      />
                    }
                    label="Needs Translation (2 weeks lead time)"
                    sx={{ mb: 2 }}
                  />
                  {formData.needsTranslation && (
                    <Stack spacing={2}>
                      <TextField
                        fullWidth
                        label="Translation Expected Date"
                        type="date"
                        value={formData.translationExpectedDate}
                        onChange={(e) => setFormData({ ...formData, translationExpectedDate: e.target.value })}
                        InputLabelProps={{ shrink: true }}
                        size="small"
                        helperText="Auto-calculated as story end date + 2 weeks"
                        disabled={!editing?.endDate && !formData.endDate}
                      />
                      <TextField
                        fullWidth
                        label="Translation Received Date"
                        type="date"
                        value={formData.translationReceivedDate}
                        onChange={(e) => setFormData({ ...formData, translationReceivedDate: e.target.value })}
                        InputLabelProps={{ shrink: true }}
                        size="small"
                      />
                    </Stack>
                  )}
                </Box>
              </Stack>
            )}

            {/* Tab 2: Dependencies (only when editing) */}
            {storyDialogTab === 2 && editing && (
              <Stack spacing={2}>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Typography variant="subtitle1" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LinkIcon /> Dependencies
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={() => setAddDependencyOpen(true)}
                  >
                    Add Dependency
                  </Button>
                </Box>
                
                {loadingDependencies ? (
                  <CircularProgress />
                ) : (
                  <Stack spacing={2}>
                    {dependencies.stories && dependencies.stories.length > 0 && (
                      <Box>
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
                            />
                          ))}
                        </Box>
                      </Box>
                    )}
                    
                    {(!dependencies.stories || dependencies.stories.length === 0) &&
                     (!dependencies.epics || dependencies.epics.length === 0) && (
                      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic', textAlign: 'center', py: 4 }}>
                        No dependencies. This story will be planned only after its dependencies are completed.
                      </Typography>
                    )}
                  </Stack>
                )}
              </Stack>
            )}

            {/* Tab 3: Notes & Activity (only when editing) */}
            {storyDialogTab === 3 && editing && (
              <Stack spacing={3}>
                <Box>
                  <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <ArticleIcon /> Notes & Comments
                  </Typography>
                  <Stack spacing={2}>
                    <TextField
                      fullWidth
                      multiline
                      rows={3}
                      placeholder="Add a note, comment, or blocker..."
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                    />
                    <Button
                      variant="outlined"
                      onClick={handleAddNote}
                      disabled={!newNote.trim()}
                      startIcon={<AddIcon />}
                    >
                      Add Note
                    </Button>
                  </Stack>
                  
                  {loadingNotes ? (
                    <CircularProgress sx={{ mt: 2 }} />
                  ) : storyNotes.length > 0 ? (
                    <Stack spacing={1} sx={{ mt: 2 }}>
                      {storyNotes.map((note) => (
                        <Box
                          key={note.id}
                          sx={{
                            p: 2,
                            bgcolor: 'background.default',
                            borderRadius: 1,
                            border: '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          <Box display="flex" justifyContent="space-between" alignItems="start" mb={1}>
                            <Typography variant="caption" color="text.secondary">
                              {note.authorName || 'Anonymous'} • {format(parseISO(note.createdAt), 'MMM dd, yyyy HH:mm')}
                            </Typography>
                            <IconButton
                              size="small"
                              onClick={() => handleDeleteNote(note.id)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Box>
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                            {note.note}
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4, fontStyle: 'italic' }}>
                      No notes yet. Add a note to track blockers, context, or updates.
                    </Typography>
                  )}
                </Box>
                
                <Divider />
                
                <Box>
                  <Typography variant="subtitle1" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <HistoryIcon /> Activity History
                  </Typography>
                  
                  {loadingActivity ? (
                    <CircularProgress />
                  ) : activityHistory.length > 0 ? (
                    <Stack spacing={1}>
                      {activityHistory.map((activity) => (
                        <Box
                          key={activity.id}
                          sx={{
                            p: 2,
                            bgcolor: 'background.default',
                            borderRadius: 1,
                            border: '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          <Typography variant="caption" color="text.secondary" display="block" mb={0.5}>
                            {activity.userName || 'System'} • {format(parseISO(activity.createdAt), 'MMM dd, yyyy HH:mm')}
                          </Typography>
                          <Typography variant="body2">
                            <strong>{activity.action}</strong>
                            {activity.fieldName && (
                              <>
                                {' '}• <strong>{activity.fieldName}</strong>
                                {activity.oldValue && activity.newValue && (
                                  <>: "{activity.oldValue}" → "{activity.newValue}"</>
                                )}
                                {activity.oldValue && !activity.newValue && (
                                  <>: "{activity.oldValue}" → (cleared)</>
                                )}
                                {!activity.oldValue && activity.newValue && (
                                  <>: (empty) → "{activity.newValue}"</>
                                )}
                              </>
                            )}
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4, fontStyle: 'italic' }}>
                      No activity history yet.
                    </Typography>
                  )}
                </Box>
              </Stack>
            )}
          </Box>
        </DialogContent>
        <Divider />
        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
          <Typography variant="caption" color="text.secondary">
            Press Ctrl+Enter to save
          </Typography>
          <Box>
            <Button onClick={handleClose} sx={{ mr: 1 }}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} variant="contained" startIcon={editing ? <EditIcon /> : <AddIcon />}>
              {editing ? 'Update Story' : 'Create Story'}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      {/* Bulk Update Readiness Dialog */}
      <Dialog open={bulkUpdateDialogOpen} onClose={() => setBulkUpdateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk Update Readiness Status</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Updating {selectedStories.size} story/stories
            </Typography>
            <FormControlLabel
              control={
                <Checkbox
                  checked={bulkUpdateData.figmaReady === true}
                  indeterminate={bulkUpdateData.figmaReady === null}
                  onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, figmaReady: e.target.checked ? true : null })}
                />
              }
              label="Figma Ready"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={bulkUpdateData.groomingComplete === true}
                  indeterminate={bulkUpdateData.groomingComplete === null}
                  onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, groomingComplete: e.target.checked ? true : null })}
                />
              }
              label="Grooming Complete"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={bulkUpdateData.solutioningComplete === true}
                  indeterminate={bulkUpdateData.solutioningComplete === null}
                  onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, solutioningComplete: e.target.checked ? true : null })}
                />
              }
              label="Solutioning Complete"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={bulkUpdateData.needsTranslation === true}
                  indeterminate={bulkUpdateData.needsTranslation === null}
                  onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, needsTranslation: e.target.checked ? true : null })}
                />
              }
              label="Needs Translation"
            />
            <Alert severity="info" sx={{ mt: 2 }}>
              Indeterminate checkboxes will not update that field. Checked = set to true, Unchecked = leave unchanged.
            </Alert>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkUpdateDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleBulkUpdate} variant="contained">
            Update
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Auto-Assign Dialog */}
      <Dialog open={bulkAutoAssignDialogOpen} onClose={() => !bulkAutoAssigning && setBulkAutoAssignDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk Auto-Assign Stories</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="body1" gutterBottom>
              Auto-assign {selectedStories.size} selected story/stories to employees and iterations.
            </Typography>
            <Alert severity="info" sx={{ mt: 2 }}>
              <Typography variant="body2" component="div">
                <strong>How it works:</strong>
                <ul style={{ marginTop: 8, marginBottom: 0, paddingLeft: 20 }}>
                  <li>Stories will be automatically assigned to the best available employee and iteration</li>
                  <li>Respects existing assignee/iteration if already set (unless locked)</li>
                  <li>Considers capacity, priority, and dependencies</li>
                  <li>Stories in backlog/completed status will be skipped</li>
                  <li>Stories with both assignee and iteration locked will be skipped</li>
                </ul>
              </Typography>
            </Alert>
            {bulkAutoAssigning && (
              <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
                <CircularProgress size={24} />
                <Typography variant="body2" color="text.secondary">
                  Auto-assigning stories...
                </Typography>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkAutoAssignDialogOpen(false)} disabled={bulkAutoAssigning}>
            Cancel
          </Button>
          <Button onClick={handleBulkAutoAssign} variant="contained" disabled={bulkAutoAssigning} startIcon={bulkAutoAssigning ? <CircularProgress size={16} /> : <AutoAwesomeIcon />}>
            {bulkAutoAssigning ? 'Assigning...' : 'Auto-Assign'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Assign/Status Dialog */}
      <Dialog open={bulkAssignDialogOpen} onClose={() => setBulkAssignDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk Assign/Status Changes</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Updating {selectedStories.size} story/stories
            </Typography>
            <TextField
              fullWidth
              select
              label="Status"
              value={bulkUpdateData.status}
              onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, status: e.target.value })}
              margin="normal"
            >
              <MenuItem value="">Leave unchanged</MenuItem>
              <MenuItem value="backlog">Backlog</MenuItem>
              <MenuItem value="planned">Planned</MenuItem>
              <MenuItem value="inProgress">In Progress</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
            </TextField>
            <TextField
              fullWidth
              label="Priority"
              type="number"
              value={bulkUpdateData.priority}
              onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, priority: e.target.value })}
              margin="normal"
              helperText="Leave empty to keep unchanged"
            />
            <FormControl fullWidth margin="normal">
              <InputLabel>Assignee</InputLabel>
              <Select
                value={bulkUpdateData.assigneeId}
                onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, assigneeId: e.target.value })}
                label="Assignee"
              >
                <MenuItem value="">Leave unchanged</MenuItem>
                {employees.map(emp => (
                  <MenuItem key={emp.id} value={emp.id}>{emp.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl fullWidth margin="normal">
              <InputLabel>Iteration</InputLabel>
              <Select
                value={bulkUpdateData.iterationId}
                onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, iterationId: e.target.value })}
                label="Iteration"
              >
                <MenuItem value="">Leave unchanged</MenuItem>
                {iterations.map(iter => (
                  <MenuItem key={iter.id} value={iter.id}>ITR{iter.iterationNumber}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              select
              label="Task Type"
              value={bulkUpdateData.taskType}
              onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, taskType: e.target.value })}
              margin="normal"
            >
              <MenuItem value="">Leave unchanged</MenuItem>
              <MenuItem value="development">Development</MenuItem>
              <MenuItem value="maintenance">Maintenance</MenuItem>
              <MenuItem value="improvement">Improvement</MenuItem>
            </TextField>
            <TextField
              fullWidth
              label="Estimated Hours"
              type="number"
              value={bulkUpdateData.estimatedHours}
              onChange={(e) => setBulkUpdateData({ ...bulkUpdateData, estimatedHours: e.target.value })}
              margin="normal"
              helperText="Leave empty to keep unchanged"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkAssignDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleBulkUpdate} variant="contained">
            Update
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

      {/* Epic Dialog */}
      <Dialog 
        open={epicDialogOpen} 
        onClose={() => {
          setEpicDialogOpen(false);
          setEpicDialogTab(0);
        }} 
        maxWidth="md" 
        fullWidth
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            handleSubmitEpic();
          }
        }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box display="flex" alignItems="center" justifyContent="space-between">
            <Box display="flex" alignItems="center" gap={1}>
              <InfoIcon color="primary" />
              <Typography variant="h6">{editingEpic ? 'Edit Epic' : 'Add Epic'}</Typography>
            </Box>
            {editingEpic && (
              <Chip 
                label={epicFormData.status} 
                color={epicFormData.status === 'completed' ? 'success' : epicFormData.status === 'active' ? 'primary' : 'default'}
                size="small"
              />
            )}
          </Box>
        </DialogTitle>
        <Divider />
        <DialogContent sx={{ p: 0 }}>
          <Tabs 
            value={epicDialogTab} 
            onChange={(e, newValue) => setEpicDialogTab(newValue)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
          >
            <Tab icon={<InfoIcon />} iconPosition="start" label="Basic Info" />
            <Tab icon={<CalendarTodayIcon />} iconPosition="start" label="Timeline" />
            {editingEpic && <Tab icon={<LinkIcon />} iconPosition="start" label="Dependencies" />}
          </Tabs>
          
          <Box sx={{ p: 3, maxHeight: '60vh', overflowY: 'auto' }}>
            {/* Tab 0: Basic Info */}
            {epicDialogTab === 0 && (
              <Stack spacing={2}>
                <TextField
                  fullWidth
                  label="Name"
                  value={epicFormData.name}
                  onChange={(e) => setEpicFormData({ ...epicFormData, name: e.target.value })}
                  required
                  autoFocus
                  helperText="Enter a clear, descriptive name for this epic"
                />
                <TextField
                  fullWidth
                  label="Description"
                  multiline
                  rows={4}
                  value={epicFormData.description}
                  onChange={(e) => setEpicFormData({ ...epicFormData, description: e.target.value })}
                  helperText="Provide detailed description of the epic goals and scope"
                />
                <TextField
                  fullWidth
                  label="Keywords"
                  value={epicFormData.keywords || ''}
                  onChange={(e) => setEpicFormData({ ...epicFormData, keywords: e.target.value })}
                  helperText="Comma-separated keywords for news search (e.g., security, API, outage)"
                  placeholder="e.g., security, API, outage, holiday"
                />
                <Stack direction="row" spacing={2}>
                  <TextField
                    fullWidth
                    label="Priority"
                    type="number"
                    value={epicFormData.priority}
                    onChange={(e) => setEpicFormData({ ...epicFormData, priority: parseInt(e.target.value) || 0 })}
                    inputProps={{ min: 1 }}
                    required
                    helperText="Lower = Higher priority"
                  />
                  <TextField
                    fullWidth
                    select
                    label="Status"
                    value={epicFormData.status}
                    onChange={(e) => setEpicFormData({ ...epicFormData, status: e.target.value })}
                  >
                    <MenuItem value="planned">Planned</MenuItem>
                    <MenuItem value="active">Active</MenuItem>
                    <MenuItem value="completed">Completed</MenuItem>
                    <MenuItem value="onHold">On Hold</MenuItem>
                  </TextField>
                </Stack>
              </Stack>
            )}

            {/* Tab 1: Timeline */}
            {epicDialogTab === 1 && (
              <Stack spacing={2}>
                <TextField
                  fullWidth
                  label="Start Date"
                  type="date"
                  value={epicFormData.startDate}
                  onChange={(e) => setEpicFormData({ ...epicFormData, startDate: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                  helperText="Expected start date for this epic"
                />
                <TextField
                  fullWidth
                  label="End Date"
                  type="date"
                  value={epicFormData.endDate}
                  onChange={(e) => setEpicFormData({ ...epicFormData, endDate: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                  helperText="Expected completion date for this epic"
                />
              </Stack>
            )}

            {/* Tab 2: Dependencies (only when editing) */}
            {epicDialogTab === 2 && editingEpic && (
              <Stack spacing={2}>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Typography variant="subtitle1" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LinkIcon /> Dependencies
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={() => setAddEpicDependencyOpen(true)}
                  >
                    Add Dependency
                  </Button>
                </Box>
                
                {loadingEpicDependencies ? (
                  <CircularProgress />
                ) : (
                  <Box>
                    {epicDependencies && epicDependencies.length > 0 ? (
                      <Box display="flex" flexWrap="wrap" gap={1}>
                        {epicDependencies.map((dep) => (
                          <Chip
                            key={dep.id}
                            label={dep.name}
                            onDelete={() => handleRemoveEpicDependency(dep.id)}
                            deleteIcon={<CloseIcon />}
                            color="primary"
                            variant="outlined"
                          />
                        ))}
                      </Box>
                    ) : (
                      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic', textAlign: 'center', py: 4 }}>
                        No dependencies. This epic will be planned only after its dependencies are completed.
                      </Typography>
                    )}
                  </Box>
                )}
              </Stack>
            )}
          </Box>
        </DialogContent>
        <Divider />
        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
          <Typography variant="caption" color="text.secondary">
            Press Ctrl+Enter to save
          </Typography>
          <Box>
            <Button onClick={() => {
              setEpicDialogOpen(false);
              setEpicDialogTab(0);
            }} sx={{ mr: 1 }}>
              Cancel
            </Button>
            <Button onClick={handleSubmitEpic} variant="contained" startIcon={editingEpic ? <EditIcon /> : <AddIcon />}>
              {editingEpic ? 'Update Epic' : 'Create Epic'}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      {/* Add Epic Dependency Dialog */}
      <Dialog open={addEpicDependencyOpen} onClose={() => setAddEpicDependencyOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Epic Dependency</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <FormControl fullWidth margin="normal">
              <InputLabel>Depends On Epic</InputLabel>
              <Select
                value={epicDependencyTarget}
                onChange={(e) => setEpicDependencyTarget(e.target.value)}
                label="Depends On Epic"
              >
                {epics
                  .filter(e => e.id !== editingEpic?.id)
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
          <Button onClick={() => setAddEpicDependencyOpen(false)}>Cancel</Button>
          <Button onClick={handleAddEpicDependency} variant="contained" disabled={!epicDependencyTarget}>
            Add
          </Button>
        </DialogActions>
      </Dialog>

      {/* Replan Confirmation Dialog */}
      <Dialog open={replanDialogOpen} onClose={() => handleReplanDialogClose(null)}>
        <DialogTitle>Some tasks are already planned</DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ mb: 2 }}>
            There are already planned tasks in the selected {selectedPI ? 'PI' : 'Iteration'}. How would you like to proceed?
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            <strong>Plan Remaining Only:</strong> Only plan tasks that are not yet assigned. Already planned tasks (including locked ones) will be preserved.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            <strong>Replan All:</strong> Clear all existing assignments (respecting locks) and replan everything from scratch.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => handleReplanDialogClose(null)}>Cancel</Button>
          <Button onClick={() => handleReplanDialogClose(false)} variant="outlined">
            Plan Remaining Only
          </Button>
          <Button onClick={() => handleReplanDialogClose(true)} variant="contained" color="primary">
            Replan All
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Import Dialog */}
      <Dialog open={bulkImportOpen} onClose={() => setBulkImportOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Bulk Import Epics & Stories</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Alert severity="info" sx={{ mb: 2 }}>
              <Typography variant="body2" fontWeight={600} gutterBottom>
                Instructions:
              </Typography>
              <Typography variant="body2" component="div">
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  <li>Copy data from Excel (including header row)</li>
                  <li>Paste into the text area below</li>
                  <li>Required columns: <strong>Epic</strong>, <strong>Epic priority</strong>, <strong>Story</strong></li>
                  <li>Optional columns: <strong>Story priority</strong>, <strong>Estimation</strong>, <strong>Assignee</strong></li>
                  <li>If Epic column is blank, story belongs to previous row's epic</li>
                  <li><strong>Epic priority is mandatory</strong> and must be a positive integer (e.g., 1, 2, 10, 100)</li>
                  <li>Story priority defaults to 1 if not provided or invalid</li>
                  <li>If assignee exists, it will be locked automatically</li>
                  <li>Stories with estimation will be set to "planned" status (ready for auto-assignment)</li>
                  <li>Rows without mandatory fields will be skipped</li>
                </ul>
              </Typography>
            </Alert>
            
            <Alert severity="warning" sx={{ mb: 2 }}>
              <Typography variant="body2" fontWeight={600} gutterBottom>
                Sample Format:
              </Typography>
              <Box sx={{ 
                fontSize: '0.75rem', 
                backgroundColor: 'grey.100', 
                p: 1.5, 
                borderRadius: 1,
                overflow: 'auto',
                mb: 0,
              }}>
                <Table size="small" sx={{ '& td': { border: '1px solid', borderColor: 'divider', px: 1, py: 0.5, fontSize: '0.75rem' } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600, backgroundColor: 'grey.200' }}>Epic</TableCell>
                      <TableCell sx={{ fontWeight: 600, backgroundColor: 'grey.200' }}>Epic Priority</TableCell>
                      <TableCell sx={{ fontWeight: 600, backgroundColor: 'grey.200' }}>Story</TableCell>
                      <TableCell sx={{ fontWeight: 600, backgroundColor: 'grey.200' }}>Story Priority</TableCell>
                      <TableCell sx={{ fontWeight: 600, backgroundColor: 'grey.200' }}>Estimation</TableCell>
                      <TableCell sx={{ fontWeight: 600, backgroundColor: 'grey.200' }}>Assignee</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Epic name 1</TableCell>
                      <TableCell>1</TableCell>
                      <TableCell>Story name 1</TableCell>
                      <TableCell>1</TableCell>
                      <TableCell>20</TableCell>
                      <TableCell>Employee name 1</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell>Story name 2</TableCell>
                      <TableCell>2</TableCell>
                      <TableCell>24</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell>Story name 3</TableCell>
                      <TableCell>1</TableCell>
                      <TableCell>32</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Epic name 2</TableCell>
                      <TableCell>1</TableCell>
                      <TableCell>Story name 4</TableCell>
                      <TableCell>1</TableCell>
                      <TableCell>40</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell>Story name 5</TableCell>
                      <TableCell>2</TableCell>
                      <TableCell>20</TableCell>
                      <TableCell>Employee name 2</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Epic name 3</TableCell>
                      <TableCell>2</TableCell>
                      <TableCell>Story name 6</TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell></TableCell>
                      <TableCell></TableCell>
                      <TableCell>Story name 7</TableCell>
                      <TableCell>2</TableCell>
                      <TableCell>28</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
                <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
                  Note: Empty cells can be left blank. Epic name can be repeated for multiple stories under the same epic.
                </Typography>
              </Box>
            </Alert>

            <TextField
              fullWidth
              multiline
              rows={12}
              label="Paste Excel Data Here"
              value={bulkImportText}
              onChange={(e) => setBulkImportText(e.target.value)}
              placeholder="Epic	Epic priority	Story	Story priority	Estimation	Assignee&#10;Epic name 1	1	Story name 1	1	20	Employee name 1&#10;		Story name 2	2	24	"
              sx={{ mt: 2 }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setBulkImportOpen(false); setBulkImportText(''); }}>Cancel</Button>
          <Button 
            onClick={handleBulkImportPaste} 
            variant="contained" 
            disabled={!bulkImportText.trim()}
          >
            Process & Upload
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Import Confirmation Dialog */}
      <Dialog open={bulkImportConfirmOpen} onClose={() => setBulkImportConfirmOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Confirm Bulk Import</DialogTitle>
        <DialogContent>
          {bulkImportConfirmData && (
            <Box>
              <Typography variant="body1" fontWeight={600} gutterBottom>
                Import Summary:
              </Typography>
              <Box component="ul" sx={{ margin: 0, paddingLeft: 3, mb: 2 }}>
                <li>
                  <Typography variant="body2">
                    <strong>{bulkImportConfirmData.totalEpics}</strong> epic(s) 
                    ({bulkImportConfirmData.newEpics} new, {bulkImportConfirmData.existingEpics.length} existing)
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <strong>{bulkImportConfirmData.totalStories}</strong> story/stories
                  </Typography>
                </li>
                {bulkImportConfirmData.storiesWithDefaults.length > 0 && (
                  <li>
                    <Typography variant="body2" color="warning.main">
                      <strong>{bulkImportConfirmData.storiesWithDefaults.length}</strong> story/stories will use default priority (1)
                    </Typography>
                  </li>
                )}
                {bulkImportConfirmData.storiesWithAssignee > 0 && (
                  <li>
                    <Typography variant="body2">
                      <strong>{bulkImportConfirmData.storiesWithAssignee}</strong> story/stories with assignee (will be locked)
                    </Typography>
                  </li>
                )}
                {bulkImportConfirmData.storiesWithEstimation > 0 && (
                  <li>
                    <Typography variant="body2">
                      <strong>{bulkImportConfirmData.storiesWithEstimation}</strong> story/stories with estimation (will be set to "planned")
                    </Typography>
                  </li>
                )}
              </Box>
              {bulkImportConfirmData.existingEpics.length > 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    Existing Epics (stories will be added to these):
                  </Typography>
                  <Typography variant="body2">
                    {bulkImportConfirmData.existingEpics.join(', ')}
                  </Typography>
                </Alert>
              )}
              {bulkImportConfirmData.storiesWithDefaults.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    Stories with default priority (1):
                  </Typography>
                  <Typography variant="body2" sx={{ maxHeight: 100, overflow: 'auto' }}>
                    {bulkImportConfirmData.storiesWithDefaults.slice(0, 10).join(', ')}
                    {bulkImportConfirmData.storiesWithDefaults.length > 10 && ` ... and ${bulkImportConfirmData.storiesWithDefaults.length - 10} more`}
                  </Typography>
                </Alert>
              )}
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                Are you sure you want to proceed with the import?
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkImportConfirmOpen(false)}>Cancel</Button>
          <Button onClick={handleBulkImportConfirm} variant="contained" color="primary">
            Confirm & Import
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Import Results Dialog */}
      <Dialog open={bulkImportResultsOpen} onClose={() => setBulkImportResultsOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          {bulkImportResults?.success ? 'Import Successful' : 'Import Completed with Issues'}
        </DialogTitle>
        <DialogContent>
          {bulkImportResults && (
            <Box>
              {bulkImportResults.success ? (
                <Alert severity="success" sx={{ mb: 2 }}>
                  <Typography variant="body1" fontWeight={600}>
                    Successfully created {bulkImportResults.created} stories
                    {bulkImportResults.createdEpics > 0 && ` and ${bulkImportResults.createdEpics} epics`}
                  </Typography>
                </Alert>
              ) : (
                <Alert severity="error" sx={{ mb: 2 }}>
                  <Typography variant="body1" fontWeight={600}>
                    {bulkImportResults.error || 'Import failed'}
                  </Typography>
                </Alert>
              )}

              {bulkImportResults.existingEpics && bulkImportResults.existingEpics.length > 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    Existing Epics (stories added to these):
                  </Typography>
                  <Typography variant="body2">
                    {bulkImportResults.existingEpics.join(', ')}
                  </Typography>
                </Alert>
              )}

              {bulkImportResults.warnings && bulkImportResults.warnings.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    Warnings:
                  </Typography>
                  <Box component="ul" sx={{ margin: 0, paddingLeft: 3 }}>
                    {bulkImportResults.warnings.map((warning, idx) => (
                      <li key={idx}>
                        <Typography variant="body2">{warning}</Typography>
                      </li>
                    ))}
                  </Box>
                </Alert>
              )}

              {bulkImportResults.errors && bulkImportResults.errors.length > 0 && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    Errors:
                  </Typography>
                  <Box component="ul" sx={{ margin: 0, paddingLeft: 3 }}>
                    {bulkImportResults.errors.map((error, idx) => (
                      <li key={idx}>
                        <Typography variant="body2">{error}</Typography>
                      </li>
                    ))}
                  </Box>
                </Alert>
              )}

              {bulkImportResults.success && bulkImportResults.created > 0 && (
                <Alert severity="info">
                  <Typography variant="body2">
                    Default priority (1) was assigned to stories without priority specified.
                  </Typography>
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBulkImportResultsOpen(false)} variant="contained">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Processing Dialog */}
      <Dialog open={processingBulkImport} disableEscapeKeyDown>
        <DialogContent>
          <Box display="flex" alignItems="center" gap={2}>
            <CircularProgress size={24} />
            <Typography>Processing bulk import...</Typography>
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

export default AdvancedPlanningPage;

