import React, { useState, useRef, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Tooltip,
  Chip,
  LinearProgress,
  IconButton,
} from '@mui/material';
import {
  DragIndicator,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  ErrorOutline as ErrorOutlineIcon,
  ThumbUp as ThumbUpIcon,
  ThumbDown as ThumbDownIcon,
  Dangerous as DangerousIcon,
} from '@mui/icons-material';
import { format, parseISO, eachDayOfInterval, differenceInDays, addDays, isWithinInterval, isWeekend, startOfDay } from 'date-fns';
import { useDrag, useDrop } from 'react-dnd';

const ITEM_TYPE = 'STORY_BAR';

// Drop zone for timeline
function TimelineDropZone({ day, onDrop, dayIndex, dayWidth }) {
  const [{ isOver, canDrop }, drop] = useDrop({
    accept: ITEM_TYPE,
    drop: (item, monitor) => {
      if (onDrop && monitor.canDrop()) {
        onDrop(item.story.id, day);
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
      canDrop: monitor.canDrop(),
    }),
  });

  return (
    <Box
      ref={drop}
      sx={{
        position: 'absolute',
        left: dayIndex * dayWidth,
        top: 0,
        bottom: 0,
        width: dayWidth,
        bgcolor: isOver && canDrop ? 'primary.light' : 'transparent',
        opacity: isOver && canDrop ? 0.3 : 0,
        transition: 'opacity 0.2s',
        // Drop zones need to accept drops - react-dnd handles this even when story bars are on top
        pointerEvents: 'all',
        zIndex: 1, // Below story bars (which are z-index 10+)
        border: isOver && canDrop ? '2px dashed primary.main' : 'none',
      }}
    />
  );
}

// Utility function to check if a date is a working day
const isWorkingDay = (date, holidays = [], leaves = [], employeeId = null) => {
  const dateStr = format(date, 'yyyy-MM-dd');
  
  // Check if weekend
  if (isWeekend(date)) {
    return false;
  }
  
  // Check if holiday
  const isHoliday = holidays.some(h => {
    const hDate = parseISO(h.date);
    if (h.recurring) {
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

// Calculate working days between two dates
const calculateWorkingDays = (startDate, endDate, holidays = [], leaves = [], employeeId = null) => {
  const start = startOfDay(parseISO(startDate));
  const end = startOfDay(parseISO(endDate));
  const allDays = eachDayOfInterval({ start, end });
  
  return allDays.filter(day => isWorkingDay(day, holidays, leaves, employeeId)).length;
};

// Story bar component with drag support
function StoryBar({ story, epic, assignee, iteration, startDate, endDate, onDateChange, dependencies, allStories, epics, employees, iterations, overlaps, onStoryClick, holidays = [], leaves = [], dayWidth = 30 }) {
  const [{ isDragging }, drag, preview] = useDrag({
    type: ITEM_TYPE,
    item: () => {
      // Save scroll position when drag starts (item function is called when drag begins)
      if (typeof window !== 'undefined') {
        window.__ganttScrollTop = window.pageYOffset || document.documentElement.scrollTop;
        window.__ganttScrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
      }
      return { story, startDate, endDate };
    },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
    end: (item, monitor) => {
      // Check if the item actually moved (was dragged) or just clicked
      const delta = monitor.getDifferenceFromInitialOffset();
      const didMove = delta && (Math.abs(delta.x) > 5 || Math.abs(delta.y) > 5);
      
      // If it didn't move, treat as click
      if (!didMove && !monitor.didDrop() && onStoryClick) {
        // Use setTimeout to ensure drag handlers have finished
        setTimeout(() => {
          onStoryClick(story);
        }, 10);
      }
      
      // Restore scroll position after a short delay
      if (typeof window !== 'undefined' && (window.__ganttScrollTop !== undefined || window.__ganttScrollLeft !== undefined)) {
        setTimeout(() => {
          if (window.__ganttScrollTop !== undefined) {
            window.scrollTo(window.__ganttScrollLeft || 0, window.__ganttScrollTop || 0);
          }
        }, 100);
      }
    },
  });
  
  const handleClick = (e) => {
    // Only handle click if not dragging and drag didn't actually happen
    // The end handler will handle clicks that didn't result in drag
    // This is just a fallback
    if (!isDragging && onStoryClick) {
      e.stopPropagation();
      // Don't prevent default to allow drag to work
    }
  };
  
  const handleMouseDown = (e) => {
    // Don't prevent default - let react-dnd handle the drag
    // Only stop propagation to prevent parent handlers
    e.stopPropagation();
  };

  const hasOverlap = overlaps && overlaps.some(ov => ov.stories.some(s => s.id === story.id));
  const isReady = !!(story.figmaReady && story.groomingComplete && story.solutioningComplete);
  const onlyFigmaNotReady = !story.figmaReady && story.groomingComplete && story.solutioningComplete;
  
  // Calculate readiness level for planned stories
  const readinessCount = [story.figmaReady, story.groomingComplete, story.solutioningComplete].filter(Boolean).length;
  const isPartiallyReady = readinessCount > 0 && readinessCount < 3;
  const isFullyReady = readinessCount === 3;
  const isNotReady = readinessCount === 0;
  
  // Priority order: Overlap > Completed > Status > Prerequisites check (for icon only)
  // Use darker shades for better white text readability
  const barColor = hasOverlap 
    ? '#c62828' // Dark red for overlaps - most urgent
    : story.status === 'completed' 
      ? '#2e7d32' // Dark green for completed - always green with tick
      : story.status === 'planned' 
        ? isFullyReady
          ? '#f57c00' // Standard amber for fully ready
          : isPartiallyReady
            ? '#e65100' // Dark amber for partially ready
            : '#616161' // Grey for not ready
        : story.status === 'inProgress' 
          ? '#1976d2' // Dark blue for in progress
          : '#616161'; // Dark grey for backlog

  // Calculate calendar days for bar width (actual span including weekends/holidays/leaves)
  // This shows the real timeline span, not just working days
  const calendarDays = differenceInDays(parseISO(endDate), parseISO(startDate)) + 1;
  const width = Math.max(calendarDays * dayWidth, 60); // Minimum 60px width, uses dayWidth per day

  return (
    <Box
      ref={(node) => {
        drag(node);
        preview(node);
      }}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onDoubleClick={(e) => {
        // Double-click also opens the story
        e.preventDefault();
        e.stopPropagation();
        if (onStoryClick) {
          onStoryClick(story);
        }
      }}
      sx={{
        position: 'relative',
        height: 40,
        minWidth: width,
        width: width,
        bgcolor: barColor,
        borderRadius: 1,
        display: 'flex',
        alignItems: 'center',
        px: 1,
        cursor: isDragging ? 'grabbing' : 'grab',
        opacity: isDragging ? 0.5 : 1,
        border: hasOverlap ? '2px solid #b71c1c' : '1px solid rgba(0,0,0,0.2)',
        boxShadow: isDragging ? 3 : 1,
        zIndex: isDragging ? 20 : 10,
        pointerEvents: 'auto',
        userSelect: 'none',
        touchAction: 'none', // Prevent touch scrolling on mobile
        '&:hover': {
          boxShadow: 3,
          zIndex: 15,
          cursor: 'grab',
        },
        '&:active': {
          cursor: 'grabbing',
        },
      }}
    >
      <DragIndicator sx={{ fontSize: 18, color: 'white', mr: 0.5, pointerEvents: 'none' }} />
      <Tooltip
        title={
          <Box>
            <Typography variant="subtitle2" fontWeight={600}>{story.name}</Typography>
            <Typography variant="caption">Epic: {epic?.name || 'None'}</Typography>
            <br />
            <Typography variant="caption">Assignee: {assignee?.name || 'Unassigned'}</Typography>
            <br />
            <Typography variant="caption">Iteration: {iteration ? `ITR${iteration.iterationNumber}` : 'None'}</Typography>
            <br />
            <Typography variant="caption">Estimated Hours: {story.estimatedHours || 'Not set'}</Typography>
            {hasOverlap && (
              <>
                <br />
                <Typography variant="caption" color="error">⚠ Overlap detected</Typography>
              </>
            )}
          </Box>
        }
      >
        <Typography
          variant="body2"
          onClick={(e) => {
            e.stopPropagation();
            if (onStoryClick) {
              onStoryClick(story);
            }
          }}
          sx={{
            color: 'white',
            fontWeight: 600,
            fontSize: '0.875rem',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
            cursor: 'pointer',
            '&:hover': {
              textDecoration: 'underline',
            },
          }}
        >
          {story.name}
        </Typography>
      </Tooltip>
      {hasOverlap ? (
        <WarningIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
      ) : story.status === 'completed' ? (
        <CheckCircleIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
      ) : story.status === 'planned' ? (
        isFullyReady ? (
          <ThumbUpIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
        ) : isPartiallyReady ? (
          <WarningIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
        ) : (
          <ThumbDownIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
        )
      ) : !isReady ? (
        onlyFigmaNotReady ? (
          <WarningIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
        ) : (
          <DangerousIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
        )
      ) : (
        <ThumbUpIcon sx={{ fontSize: 16, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
      )}
    </Box>
  );
}

// Dependency arrow component
function DependencyArrow({ fromX, fromY, toX, toY, fromStory, toStory }) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  const length = Math.sqrt(dx * dx + dy * dy);

  return (
    <Box
      sx={{
        position: 'absolute',
        left: fromX,
        top: fromY,
        width: length,
        height: 2,
        bgcolor: '#ff9800',
        transformOrigin: 'left center',
        transform: `rotate(${angle}deg)`,
        zIndex: 1,
        pointerEvents: 'none',
        '&::after': {
          content: '""',
          position: 'absolute',
          right: 0,
          top: -4,
          width: 0,
          height: 0,
          borderLeft: '8px solid #ff9800',
          borderTop: '4px solid transparent',
          borderBottom: '4px solid transparent',
        },
      }}
    />
  );
}

// Main Gantt View Component
function GanttView({
  stories,
  epics,
  employees,
  iterations,
  pis,
  selectedPI,
  selectedIteration,
  onStoryDateChange,
  onStoryClick,
  dependencies,
  overlaps,
  leaves = [],
  holidays = [],
}) {
  const [timeScale, setTimeScale] = useState('day'); // 'day', 'week', 'month'
  const [groupBy, setGroupBy] = useState('employee'); // 'employee', 'epic', 'iteration'
  const [dateRange, setDateRange] = useState(null);
  const containerRef = useRef(null);

  // Color palette for iterations - matching calendar view but with lighter tints for background
  const iterationColors = [
    '#DBEAFE', // Light blue (from #2563eb)
    '#D1FAE5', // Light green (from #10b981)
    '#FEF3C7', // Light orange (from #f59e0b)
    '#EDE9FE', // Light purple (from #8b5cf6)
    '#FEE2E2', // Light red (from #ef4444)
    '#CFFAFE', // Light cyan (from #06b6d4)
    '#FCE7F3', // Light pink (from #ec4899)
    '#ECFCCB', // Light lime (from #84cc16)
    '#FFEDD5', // Light orange-red (from #f97316)
    '#E0E7FF', // Light indigo (from #6366f1)
  ];

  // Get color for an iteration - using same logic as calendar
  const getIterationColor = (iterationId) => {
    if (!iterationId) return 'transparent';
    const iteration = iterations.find(i => i.id === iterationId);
    if (!iteration) return 'transparent';
    // Use iteration number to get a consistent color (same as calendar)
    const index = (iteration.iterationNumber - 1) % iterationColors.length;
    return iterationColors[index];
  };

  // Get iteration for a specific date
  const getIterationForDate = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const dateObj = parseISO(dateStr);
    
    return iterations.find(iter => {
      if (!iter.startDate || !iter.endDate) return false;
      const iterStart = parseISO(iter.startDate);
      const iterEnd = parseISO(iter.endDate);
      return dateObj >= iterStart && dateObj <= iterEnd;
    });
  };

  // Check if a date is a holiday
  const isHolidayDate = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return holidays.some(h => {
      const hDate = parseISO(h.date);
      if (h.recurring) {
        return format(hDate, 'MM-dd') === format(date, 'MM-dd');
      }
      return format(hDate, 'yyyy-MM-dd') === dateStr;
    });
  };

  // Get holiday name for a date
  const getHolidayName = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const holiday = holidays.find(h => {
      const hDate = parseISO(h.date);
      if (h.recurring) {
        return format(hDate, 'MM-dd') === format(date, 'MM-dd');
      }
      return format(hDate, 'yyyy-MM-dd') === dateStr;
    });
    return holiday ? holiday.name : null;
  };

  // Check if a date has any employee on leave
  const hasLeaveOnDate = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const dateObj = parseISO(dateStr);
    return leaves.some(leave => {
      const leaveStart = parseISO(leave.startDate);
      const leaveEnd = parseISO(leave.endDate);
      return dateObj >= startOfDay(leaveStart) && dateObj <= startOfDay(leaveEnd);
    });
  };

  // Filter stories based on selected PI/Iteration - must be called unconditionally
  const filteredStories = React.useMemo(() => {
    let filtered = stories;
    
    if (selectedPI) {
      filtered = filtered.filter(story => {
        const iteration = iterations.find(i => i.id === story.iterationId);
        return iteration && iteration.piId === selectedPI;
      });
    }
    
    if (selectedIteration) {
      filtered = filtered.filter(story => story.iterationId === selectedIteration);
    }
    
    return filtered;
  }, [stories, selectedPI, selectedIteration, iterations]);

  // Calculate date range from filtered stories and iterations
  useEffect(() => {
    const dates = [];
    
    // Add dates from stories
    const storiesWithDates = filteredStories.filter(s => s.startDate && s.endDate);
    storiesWithDates.forEach(s => {
      if (s.startDate) dates.push(parseISO(s.startDate));
      if (s.endDate) dates.push(parseISO(s.endDate));
    });
    
    // Add dates from iterations (especially important when PI/Iteration is selected)
    let relevantIterations = iterations;
    if (selectedPI) {
      relevantIterations = iterations.filter(iter => iter.piId === selectedPI);
    } else if (selectedIteration) {
      relevantIterations = iterations.filter(iter => iter.id === selectedIteration);
    }
    
    relevantIterations.forEach(iter => {
      if (iter.startDate) dates.push(parseISO(iter.startDate));
      if (iter.endDate) dates.push(parseISO(iter.endDate));
    });
    
    if (dates.length === 0) {
      setDateRange(null);
      return;
    }

    const minDate = new Date(Math.min(...dates));
    const maxDate = new Date(Math.max(...dates));

    // Add padding
    const paddedStart = addDays(minDate, -7);
    const paddedEnd = addDays(maxDate, 7);

    setDateRange({ start: paddedStart, end: paddedEnd });
  }, [filteredStories, iterations, selectedPI, selectedIteration]);

  // Group stories by selected grouping - must be called unconditionally
  const groupedStories = React.useMemo(() => {
    if (groupBy === 'employee') {
      const groups = {};
      filteredStories.forEach(story => {
        const key = story.assigneeId || 'unassigned';
        if (!groups[key]) groups[key] = [];
        groups[key].push(story);
      });
      return groups;
    } else if (groupBy === 'epic') {
      const groups = {};
      filteredStories.forEach(story => {
        const key = story.epicId || 'no-epic';
        if (!groups[key]) groups[key] = [];
        groups[key].push(story);
      });
      return groups;
    } else if (groupBy === 'iteration') {
      const groups = {};
      filteredStories.forEach(story => {
        const key = story.iterationId || 'no-iteration';
        if (!groups[key]) groups[key] = [];
        groups[key].push(story);
      });
      return groups;
    }
    return {};
  }, [filteredStories, groupBy]);


  // Early return after all hooks
  if (!dateRange) {
    return (
      <Paper sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="text.secondary">
          No stories with dates to display. Please assign dates to stories to view the Gantt chart.
        </Typography>
      </Paper>
    );
  }

  const days = eachDayOfInterval({ start: dateRange.start, end: dateRange.end });
  const dayWidth = 30; // 1.5x of original 20px

  const getGroupLabel = (groupId) => {
    if (groupBy === 'employee') {
      const emp = employees.find(e => e.id === groupId);
      return emp ? emp.name : 'Unassigned';
    } else if (groupBy === 'epic') {
      const epic = epics.find(e => e.id === groupId);
      return epic ? epic.name : 'No Epic';
    } else if (groupBy === 'iteration') {
      const iter = iterations.find(i => i.id === groupId);
      return iter ? `ITR${iter.iterationNumber}` : 'No Iteration';
    }
    return groupId;
  };

  const getStoryPosition = (story) => {
    if (!story.startDate || !story.endDate) return null;
    
    const start = parseISO(story.startDate);
    const end = parseISO(story.endDate);
    
    const startIndex = differenceInDays(start, dateRange.start);
    const left = startIndex * dayWidth;
    
    return { left, start, end };
  };

  // Calculate vertical positions for stories to avoid overlaps
  const calculateStoryLayers = (stories) => {
    if (stories.length === 0) return [];
    
    const storyPositions = stories.map(story => {
      const pos = getStoryPosition(story);
      if (!pos) return null;
      return {
        story,
        start: pos.start,
        end: pos.end,
        left: pos.left,
      };
    }).filter(Boolean);

    // Sort by start date
    storyPositions.sort((a, b) => a.start.getTime() - b.start.getTime());

    // Assign layers (rows) to avoid overlaps
    const layers = [];
    
    storyPositions.forEach(storyPos => {
      let assignedLayer = -1;
      
      // Find the first layer where this story doesn't overlap
      for (let layerIndex = 0; layerIndex < layers.length; layerIndex++) {
        const layer = layers[layerIndex];
        const hasOverlap = layer.some(existing => {
          const existingStart = existing.start.getTime();
          const existingEnd = existing.end.getTime();
          const storyStart = storyPos.start.getTime();
          const storyEnd = storyPos.end.getTime();
          
          // Check if dates overlap
          return !(storyEnd < existingStart || storyStart > existingEnd);
        });
        
        if (!hasOverlap) {
          assignedLayer = layerIndex;
          break;
        }
      }
      
      // If no layer found, create a new one
      if (assignedLayer === -1) {
        assignedLayer = layers.length;
        layers.push([]);
      }
      
      layers[assignedLayer].push(storyPos);
      storyPos.layer = assignedLayer;
    });
    
    return storyPositions;
  };

  // Find next working day
  const findNextWorkingDay = (date, employeeId = null, maxDays = 30) => {
    let currentDate = startOfDay(date);
    let daysChecked = 0;
    
    while (daysChecked < maxDays) {
      if (isWorkingDay(currentDate, holidays, leaves, employeeId)) {
        return currentDate;
      }
      currentDate = addDays(currentDate, 1);
      daysChecked++;
    }
    
    return date; // Fallback to original date
  };

  const handleStoryDrop = (storyId, dropDate) => {
    const story = filteredStories.find(s => s.id === storyId);
    if (!story) {
      console.error('Story not found for drop:', storyId);
      return;
    }
    
    // Ensure drop date is a working day
    let adjustedDropDate = dropDate;
    if (!isWorkingDay(dropDate, holidays, leaves, story.assigneeId)) {
      adjustedDropDate = findNextWorkingDay(dropDate, story.assigneeId);
    }
    
    // Calculate working days needed based on estimated hours or existing duration
    let workingDaysNeeded = 5; // Default
    if (story.estimatedHours && story.assigneeId) {
      const employee = employees.find(e => e.id === story.assigneeId);
      const dailyCapacity = employee?.dailyCapacity || 8;
      workingDaysNeeded = Math.ceil(story.estimatedHours / dailyCapacity);
    } else if (story.startDate && story.endDate) {
      // Use existing working days
      try {
        workingDaysNeeded = calculateWorkingDays(story.startDate, story.endDate, holidays, leaves, story.assigneeId);
        if (workingDaysNeeded < 1) workingDaysNeeded = 1;
      } catch (error) {
        console.error('Error calculating working days:', error);
        workingDaysNeeded = 5;
      }
    }
    
    // Calculate end date by counting working days
    let currentDate = startOfDay(adjustedDropDate);
    let workingDaysCounted = 1; // Start date counts as day 1
    let endDate = currentDate;
    
    while (workingDaysCounted < workingDaysNeeded) {
      currentDate = addDays(currentDate, 1);
      if (isWorkingDay(currentDate, holidays, leaves, story.assigneeId)) {
        workingDaysCounted++;
        endDate = currentDate;
      }
    }
    
    // Ensure end date is a working day
    while (!isWorkingDay(endDate, holidays, leaves, story.assigneeId)) {
      endDate = addDays(endDate, 1);
    }
    
    const newStartDate = format(adjustedDropDate, 'yyyy-MM-dd');
    const newEndDate = format(endDate, 'yyyy-MM-dd');
    
    console.log('Story drop:', { storyId, dropDate, newStartDate, newEndDate, workingDaysNeeded });
    
    if (onStoryDateChange) {
      onStoryDateChange(storyId, newStartDate, newEndDate);
    } else {
      console.error('onStoryDateChange handler not provided');
    }
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {/* Header Controls */}
      <Box sx={{ mb: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
        <Chip
          label={`Group by: ${groupBy}`}
          onClick={() => {
            const options = ['employee', 'epic', 'iteration'];
            const currentIndex = options.indexOf(groupBy);
            setGroupBy(options[(currentIndex + 1) % options.length]);
          }}
          clickable
          color="primary"
          variant="outlined"
        />
        <Typography variant="body2" color="text.secondary">
          {format(dateRange.start, 'MMM dd, yyyy')} - {format(dateRange.end, 'MMM dd, yyyy')}
        </Typography>
      </Box>

      {/* Scrollable Container for Header and Content */}
      <Box sx={{ overflowX: 'auto', overflowY: 'auto', flex: 1, position: 'relative' }}>
        {/* Timeline Header - Sticky at top */}
        <Box sx={{ position: 'sticky', top: 0, zIndex: 100, bgcolor: 'background.paper', boxShadow: 2, width: '100%' }}>
          <Box sx={{ minWidth: 200 + days.length * dayWidth }}>
            <Paper sx={{ mb: 1, overflow: 'visible' }}>
            {/* Month Row */}
            <Box sx={{ display: 'flex', borderBottom: '1px solid', borderColor: 'divider', width: 200 + days.length * dayWidth, minWidth: 200 + days.length * dayWidth, overflow: 'visible' }}>
              <Box sx={{ width: 200, minWidth: 200, p: 0.5, borderRight: '1px solid', borderColor: 'divider', bgcolor: 'grey.100', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'sticky', left: 0, zIndex: 101 }}>
                <Typography variant="caption" fontWeight={600} color="text.secondary">
                  Month
                </Typography>
              </Box>
              <Box sx={{ width: days.length * dayWidth, minWidth: days.length * dayWidth, display: 'flex', position: 'relative' }}>
                {(() => {
                  const monthBlocks = [];
                  let currentMonth = null;
                  let startIndex = 0;
                  
                  days.forEach((day, index) => {
                    const monthForDay = format(day, 'MMM yyyy');
                    
                    if (monthForDay !== currentMonth) {
                      if (currentMonth !== null && startIndex < index) {
                        monthBlocks.push({
                          startIndex,
                          span: index - startIndex,
                          month: currentMonth,
                        });
                      }
                      currentMonth = monthForDay;
                      startIndex = index;
                    }
                  });
                  
                  if (currentMonth !== null && startIndex < days.length) {
                    monthBlocks.push({
                      startIndex,
                      span: days.length - startIndex,
                      month: currentMonth,
                    });
                  }
                  
                  const rendered = [];
                  let lastEndIndex = 0;
                  
                  monthBlocks.forEach((block) => {
                    if (block.startIndex > lastEndIndex) {
                      for (let i = lastEndIndex; i < block.startIndex; i++) {
                        rendered.push(
                          <Box
                            key={`month-empty-${i}`}
                            sx={{
                              width: dayWidth,
                              minWidth: dayWidth,
                              p: 0.5,
                              borderRight: '1px solid',
                              borderColor: 'divider',
                              bgcolor: 'background.paper',
                              minHeight: 24,
                            }}
                          />
                        );
                      }
                    }
                    
                    rendered.push(
                      <Box
                        key={`month-${block.startIndex}`}
                        sx={{
                          width: block.span * dayWidth,
                          minWidth: block.span * dayWidth,
                          p: 0.5,
                          borderRight: '1px solid',
                          borderColor: 'divider',
                          bgcolor: 'background.paper',
                          textAlign: 'center',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          minHeight: 24,
                        }}
                      >
                        <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: 'text.primary' }}>
                          {block.month}
                        </Typography>
                      </Box>
                    );
                    
                    lastEndIndex = block.startIndex + block.span;
                  });
                  
                  if (lastEndIndex < days.length) {
                    for (let i = lastEndIndex; i < days.length; i++) {
                      rendered.push(
                        <Box
                          key={`month-empty-${i}`}
                          sx={{
                            width: dayWidth,
                            minWidth: dayWidth,
                            p: 0.5,
                            borderRight: '1px solid',
                            borderColor: 'divider',
                            bgcolor: 'background.paper',
                            minHeight: 24,
                          }}
                        />
                      );
                    }
                  }
                  
                  return rendered;
                })()}
              </Box>
            </Box>
            
            {/* Iteration Row */}
            <Box sx={{ display: 'flex', borderBottom: '1px solid', borderColor: 'divider', width: 200 + days.length * dayWidth, minWidth: 200 + days.length * dayWidth, overflow: 'visible' }}>
              <Box sx={{ width: 200, minWidth: 200, p: 0.5, borderRight: '1px solid', borderColor: 'divider', bgcolor: 'grey.100', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'sticky', left: 0, zIndex: 101 }}>
                <Typography variant="caption" fontWeight={600} color="text.secondary">
                  Iteration
                </Typography>
              </Box>
              <Box sx={{ width: days.length * dayWidth, minWidth: days.length * dayWidth, display: 'flex', position: 'relative' }}>
                {(() => {
                  const iterationBlocks = [];
                  let currentIteration = null;
                  let startIndex = 0;
                  
                  days.forEach((day, index) => {
                    const iterationForDay = getIterationForDate(day);
                    const iterationId = iterationForDay ? iterationForDay.id : null;
                    
                    if (iterationId !== currentIteration) {
                      if (currentIteration !== null && startIndex < index) {
                        const prevIteration = getIterationForDate(days[startIndex]);
                        iterationBlocks.push({
                          startIndex,
                          span: index - startIndex,
                          iteration: prevIteration,
                        });
                      }
                      currentIteration = iterationId;
                      startIndex = index;
                    }
                  });
                  
                  if (currentIteration !== null && startIndex < days.length) {
                    const lastIteration = getIterationForDate(days[startIndex]);
                    iterationBlocks.push({
                      startIndex,
                      span: days.length - startIndex,
                      iteration: lastIteration,
                    });
                  }
                  
                  const rendered = [];
                  let lastEndIndex = 0;
                  
                  iterationBlocks.forEach((block) => {
                    if (block.startIndex > lastEndIndex) {
                      for (let i = lastEndIndex; i < block.startIndex; i++) {
                        rendered.push(
                          <Box
                            key={`iteration-empty-${i}`}
                            sx={{
                              width: dayWidth,
                              minWidth: dayWidth,
                              p: 0.5,
                              borderRight: '1px solid',
                              borderColor: 'divider',
                              bgcolor: 'background.paper',
                              minHeight: 28,
                            }}
                          />
                        );
                      }
                    }
                    
                    const iterationBgColor = block.iteration ? getIterationColor(block.iteration.id) : 'background.paper';
                    
                    rendered.push(
                      <Box
                        key={`iteration-${block.startIndex}`}
                        sx={{
                          width: block.span * dayWidth,
                          minWidth: block.span * dayWidth,
                          p: 0.5,
                          borderRight: '1px solid',
                          borderColor: 'divider',
                          bgcolor: iterationBgColor,
                          textAlign: 'center',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          minHeight: 28,
                        }}
                      >
                        {block.iteration && (
                          <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: 'text.primary' }}>
                            ITR{block.iteration.iterationNumber}
                          </Typography>
                        )}
                      </Box>
                    );
                    
                    lastEndIndex = block.startIndex + block.span;
                  });
                  
                  if (lastEndIndex < days.length) {
                    for (let i = lastEndIndex; i < days.length; i++) {
                      rendered.push(
                        <Box
                          key={`iteration-empty-${i}`}
                          sx={{
                            width: dayWidth,
                            minWidth: dayWidth,
                            p: 0.5,
                            borderRight: '1px solid',
                            borderColor: 'divider',
                            bgcolor: 'background.paper',
                            minHeight: 28,
                          }}
                        />
                      );
                    }
                  }
                  
                  return rendered;
                })()}
              </Box>
            </Box>
            
            {/* Date Row */}
            <Box sx={{ display: 'flex', borderBottom: '2px solid', borderColor: 'divider', width: 200 + days.length * dayWidth, minWidth: 200 + days.length * dayWidth, overflow: 'visible' }}>
              <Box sx={{ width: 200, minWidth: 200, p: 1, borderRight: '1px solid', borderColor: 'divider', bgcolor: 'grey.100', flexShrink: 0, position: 'sticky', left: 0, zIndex: 101 }}>
                <Typography variant="subtitle2" fontWeight={600}>
                  {groupBy === 'employee' ? 'Employee' : groupBy === 'epic' ? 'Epic' : 'Iteration'}
                </Typography>
              </Box>
              <Box sx={{ width: days.length * dayWidth, minWidth: days.length * dayWidth, display: 'flex', position: 'relative' }}>
                {days.map((day, index) => {
                  const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                  const iterationForDay = getIterationForDate(day);
                  const iterationBgColor = iterationForDay ? getIterationColor(iterationForDay.id) : 'transparent';
                  const isHoliday = isHolidayDate(day);
                  const holidayName = isHoliday ? getHolidayName(day) : null;
                  const hasLeave = hasLeaveOnDate(day);
                  
                  // Determine background color for date label (priority: holiday > weekend > iteration)
                  let dateBgColor = 'background.paper';
                  let tooltipText = '';
                  
                  if (isHoliday) {
                    dateBgColor = '#67e8f9'; // Darker cyan/blue background for holidays (similar to pattern line)
                    tooltipText = holidayName ? `Holiday: ${holidayName}` : 'Holiday';
                  } else if (isWeekend) {
                    dateBgColor = '#f3f4f6'; // Light grey background for weekends
                    tooltipText = 'Weekend';
                  } else if (iterationBgColor !== 'transparent') {
                    dateBgColor = iterationBgColor;
                  }
                  
                  const dateCell = (
                    <Box
                      key={`date-${day.toISOString()}`}
                      sx={{
                        width: dayWidth,
                        minWidth: dayWidth,
                        p: 0.5,
                        borderRight: '1px solid',
                        borderColor: 'divider',
                        bgcolor: dateBgColor,
                        textAlign: 'center',
                        position: 'relative',
                      }}
                    >
                      <Typography 
                        variant="caption" 
                        color={isWeekend ? 'text.disabled' : 'text.secondary'}
                        sx={{ opacity: isWeekend ? 0.6 : 1 }}
                      >
                        {format(day, 'd')}
                      </Typography>
                    </Box>
                  );
                  
                  // Wrap with tooltip if it's a holiday or weekend
                  if (tooltipText) {
                    return (
                      <Tooltip key={`date-tooltip-${day.toISOString()}`} title={tooltipText} arrow>
                        {dateCell}
                      </Tooltip>
                    );
                  }
                  
                  return dateCell;
                })}
              </Box>
            </Box>
          </Paper>
          </Box>
        </Box>
        
        <Box sx={{ minWidth: 'max-content' }}>
          {Object.entries(groupedStories).map(([groupId, groupStories], groupIndex) => {
            const groupLabel = getGroupLabel(groupId);
            const rowStories = groupStories.filter(s => s.startDate && s.endDate);
            
            if (rowStories.length === 0) return null;

            const storyLayers = calculateStoryLayers(rowStories);
            const maxLayers = storyLayers.length > 0 
              ? Math.max(...storyLayers.map(s => s.layer || 0), 0) + 1 
              : 1;
            const rowHeight = Math.max(60, maxLayers * 60);
            
            return (
              <Paper key={groupId} sx={{ mb: 1, overflow: 'visible', minWidth: 'max-content' }}>
                <Box sx={{ display: 'flex', position: 'relative' }}>
                  {/* Group Label */}
                  <Box
                    sx={{
                      width: 200,
                      minWidth: 200,
                      p: 1,
                      borderRight: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'grey.50',
                      display: 'flex',
                      alignItems: 'flex-start',
                      flexShrink: 0,
                      position: 'sticky',
                      left: 0,
                      zIndex: 10,
                      minHeight: rowHeight,
                    }}
                  >
                    <Typography variant="body2" fontWeight={600}>
                      {groupLabel}
                    </Typography>
                  </Box>

                  {/* Timeline Area */}
                  <Box
                    sx={{
                      position: 'relative',
                      bgcolor: 'background.paper',
                      width: days.length * dayWidth,
                      minWidth: days.length * dayWidth,
                    }}
                  >
                    {/* Drop zones for drag-and-drop - rendered first so they're below story bars */}
                    {days.map((day, index) => (
                      <TimelineDropZone
                        key={`drop-${day.toISOString()}`}
                        day={day}
                        dayIndex={index}
                        dayWidth={dayWidth}
                        onDrop={handleStoryDrop}
                      />
                    ))}

                    {/* Iteration background shading */}
                    {days.map((day, index) => {
                      const iterationForDay = getIterationForDate(day);
                      const iterationBgColor = iterationForDay ? getIterationColor(iterationForDay.id) : 'transparent';
                      
                      if (iterationBgColor === 'transparent') return null;
                      
                      return (
                        <Box
                          key={`iteration-bg-${day.toISOString()}`}
                          sx={{
                            position: 'absolute',
                            left: index * dayWidth,
                            top: 0,
                            height: rowHeight,
                            width: dayWidth,
                            bgcolor: iterationBgColor,
                            opacity: 1,
                            pointerEvents: 'none',
                            zIndex: 0,
                          }}
                        />
                      );
                    })}
                    
                    {/* Weekend/Holiday/Leave background patterns - individual columns */}
                    {days.map((day, index) => {
                      const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                      const isHoliday = isHolidayDate(day);
                      
                      // For employee mode, check if this specific employee has a leave
                      let hasLeave = false;
                      if (groupBy === 'employee' && groupId && groupId !== 'unassigned') {
                        // Convert groupId to string for comparison (in case of type mismatch)
                        const employeeId = String(groupId);
                        const dateStr = format(day, 'yyyy-MM-dd');
                        const dateObj = parseISO(dateStr);
                        
                        hasLeave = leaves.some(leave => {
                          // Convert leave.employeeId to string for comparison
                          const leaveEmployeeId = String(leave.employeeId || '');
                          if (leaveEmployeeId !== employeeId) return false;
                          
                          if (!leave.startDate || !leave.endDate) return false;
                          const leaveStart = parseISO(leave.startDate);
                          const leaveEnd = parseISO(leave.endDate);
                          
                          // Check if date falls within leave range
                          return dateObj >= startOfDay(leaveStart) && dateObj <= startOfDay(leaveEnd);
                        });
                      } else {
                        // For other modes (epic/iteration), check if any employee has a leave
                        hasLeave = hasLeaveOnDate(day);
                      }
                      
                      // Determine pattern color and style (priority: holiday > weekend > leave on weekdays only)
                      let patternColor = null;
                      let backgroundColor = null;
                      let isWeekendPattern = false;
                      
                      if (isHoliday) {
                        patternColor = '#06b6d4'; // Blue for holidays
                        backgroundColor = '#cffafe'; // Light cyan/blue background
                      } else if (isWeekend) {
                        patternColor = '#6b7280'; // Darker grey for weekends - more visible
                        backgroundColor = '#f3f4f6'; // Light grey background for weekends
                        isWeekendPattern = true;
                      } else if (hasLeave) {
                        // Only show leave patterns on weekdays (not weekends)
                        patternColor = '#dc2626'; // Red for leaves
                        backgroundColor = '#fee2e2'; // Light red/pink background
                      }
                      
                      if (!patternColor) return null;
                      
                      // Convert hex to rgba for opacity control
                      const hexToRgba = (hex, alpha) => {
                        const r = parseInt(hex.slice(1, 3), 16);
                        const g = parseInt(hex.slice(3, 5), 16);
                        const b = parseInt(hex.slice(5, 7), 16);
                        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
                      };
                      
                      // Different pattern styles for weekends vs holidays/leaves
                      const patternStyle = isWeekendPattern 
                        ? {
                            // Weekend: Vertical stripes with distinct background color
                            backgroundColor: backgroundColor,
                            backgroundImage: `repeating-linear-gradient(
                              90deg,
                              transparent,
                              transparent 3px,
                              ${hexToRgba(patternColor, 0.25)} 3px,
                              ${hexToRgba(patternColor, 0.25)} 4px
                            )`,
                          }
                        : {
                            // Holidays/Leaves: Diagonal pattern (45deg) with solid light background
                            backgroundColor: backgroundColor,
                            backgroundImage: `repeating-linear-gradient(
                              45deg,
                              ${hexToRgba(patternColor, 0.25)},
                              ${hexToRgba(patternColor, 0.25)} 2px,
                              ${hexToRgba(patternColor, 0.7)} 2px,
                              ${hexToRgba(patternColor, 0.7)} 4px,
                              ${hexToRgba(patternColor, 0.25)} 4px,
                              ${hexToRgba(patternColor, 0.25)} 6px
                            )`,
                          };
                      
                      return (
                        <Box
                          key={`pattern-${day.toISOString()}`}
                          sx={{
                            position: 'absolute',
                            left: index * dayWidth,
                            top: 0,
                            height: rowHeight,
                            width: dayWidth,
                            ...patternStyle,
                            pointerEvents: 'none',
                            zIndex: 5, // Higher z-index to be above iteration background and grid, but below story bars
                          }}
                        />
                      );
                    })}
                    
                    {/* Drop zones for drag-and-drop - rendered after patterns but before story bars */}
                    {days.map((day, index) => (
                      <TimelineDropZone
                        key={`drop-${day.toISOString()}`}
                        day={day}
                        dayIndex={index}
                        dayWidth={dayWidth}
                        onDrop={handleStoryDrop}
                      />
                    ))}

                    {/* Grid lines - extend to full row height */}
                    {days.map((day, index) => {
                      const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                      
                      return (
                        <Box
                          key={`grid-${day.toISOString()}`}
                          sx={{
                            position: 'absolute',
                            left: index * dayWidth,
                            top: 0,
                            height: rowHeight,
                            width: 1,
                            bgcolor: isWeekend ? 'grey.200' : 'divider',
                            pointerEvents: 'none',
                            zIndex: 2,
                          }}
                        />
                      );
                    })}
                    
                    {/* Dependency Arrows */}
                    {dependencies && dependencies.stories && dependencies.stories
                      .filter(dep => {
                        // Only show dependencies for stories in this group
                        const fromStory = filteredStories.find(s => s.id === dep.fromStoryId);
                        const toStory = filteredStories.find(s => s.id === dep.toStoryId);
                        return fromStory && toStory && 
                               groupStories.some(s => s.id === fromStory.id || s.id === toStory.id);
                      })
                      .map((dep) => {
                        const fromStory = filteredStories.find(s => s.id === dep.fromStoryId);
                        const toStory = filteredStories.find(s => s.id === dep.toStoryId);
                        
                        if (!fromStory || !toStory || !fromStory.startDate || !toStory.endDate || 
                            !toStory.startDate || !toStory.endDate) return null;
                        
                        const fromPos = getStoryPosition(fromStory);
                        const toPos = getStoryPosition(toStory);
                        
                        if (!fromPos || !toPos) return null;
                        
                        // Find the layer for each story
                        const fromLayer = storyLayers.find(sp => sp.story.id === fromStory.id)?.layer || 0;
                        const toLayer = storyLayers.find(sp => sp.story.id === toStory.id)?.layer || 0;
                        
                        const fromX = fromPos.left + (differenceInDays(parseISO(fromStory.endDate), parseISO(fromStory.startDate)) + 1) * dayWidth;
                        const fromY = 8 + (fromLayer || 0) * 52 + 20; // Center of story bar
                        const toX = toPos.left;
                        const toY = 8 + (toLayer || 0) * 52 + 20; // Center of story bar
                        
                        return (
                          <DependencyArrow
                            key={`dep-${dep.fromStoryId}-${dep.toStoryId}`}
                            fromX={fromX}
                            fromY={fromY}
                            toX={toX}
                            toY={toY}
                            fromStory={fromStory}
                            toStory={toStory}
                          />
                        );
                      })}
                    
                    {/* Story Bars - with overlap handling */}
                    {storyLayers.map((storyPos) => {
                      const { story, left, layer } = storyPos;
                      if (left === undefined || left === null) return null;

                      const epic = epics.find(e => e.id === story.epicId);
                      const assignee = employees.find(e => e.id === story.assigneeId);
                      const iteration = iterations.find(i => i.id === story.iterationId);

                      return (
                        <Box
                          key={story.id}
                          sx={{
                            position: 'absolute',
                            left: left,
                            top: 8 + (layer || 0) * 52,
                            zIndex: 10,
                            pointerEvents: 'auto',
                          }}
                        >
                          <StoryBar
                            story={story}
                            epic={epic}
                            assignee={assignee}
                            iteration={iteration}
                            startDate={story.startDate}
                            endDate={story.endDate}
                            onDateChange={onStoryDateChange}
                            dependencies={dependencies}
                            allStories={filteredStories}
                            epics={epics}
                            employees={employees}
                            iterations={iterations}
                            overlaps={overlaps}
                            onStoryClick={onStoryClick}
                            holidays={holidays}
                            leaves={leaves}
                            dayWidth={dayWidth}
                          />
                        </Box>
                      );
                    })}
                    {/* Spacer to set row height */}
                    <Box
                      sx={{
                        height: rowHeight,
                        width: '100%',
                        pointerEvents: 'none',
                      }}
                    />
                  </Box>
                </Box>
              </Paper>
            );
          })}
        </Box>
      </Box>

      {/* Legend */}
      <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1, flexShrink: 0 }}>
        <Typography variant="subtitle2" fontWeight={600} gutterBottom>
          Legend
        </Typography>
        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#2e7d32', borderRadius: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircleIcon sx={{ fontSize: 12, color: 'white' }} />
            </Box>
            <Typography variant="caption">Completed</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#f57c00', borderRadius: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ThumbUpIcon sx={{ fontSize: 12, color: 'white' }} />
            </Box>
            <Typography variant="caption">Planned (Fully Ready)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#e65100', borderRadius: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <WarningIcon sx={{ fontSize: 12, color: 'white' }} />
            </Box>
            <Typography variant="caption">Planned (Partially Ready)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#616161', borderRadius: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ThumbDownIcon sx={{ fontSize: 12, color: 'white' }} />
            </Box>
            <Typography variant="caption">Planned (Not Ready)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#1976d2', borderRadius: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ThumbUpIcon sx={{ fontSize: 12, color: 'white' }} />
            </Box>
            <Typography variant="caption">In Progress</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#c62828', borderRadius: 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #b71c1c' }}>
              <WarningIcon sx={{ fontSize: 12, color: 'white' }} />
            </Box>
            <Typography variant="caption">Overlap Detected</Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

export default GanttView;

