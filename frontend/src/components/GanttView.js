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
} from '@mui/icons-material';
import { format, parseISO, eachDayOfInterval, differenceInDays, addDays, isWithinInterval } from 'date-fns';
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

// Story bar component with drag support
function StoryBar({ story, epic, assignee, iteration, startDate, endDate, onDateChange, dependencies, allStories, epics, employees, iterations, overlaps, onStoryClick }) {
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
  
  // Priority order: Overlap > Completed > Prerequisites check > Status
  const barColor = hasOverlap 
    ? '#d32f2f' // Dark red for overlaps - most urgent
    : story.status === 'completed' 
      ? '#2e7d32' // Dark green for completed - distinct from ready
      : !isReady 
        ? '#ffa726' // Amber/orange for prerequisites not complete - check BEFORE status
        : story.status === 'planned' 
          ? '#1976d2' // Bright blue for planned (only if prerequisites are complete)
          : story.status === 'inProgress' 
            ? '#f57c00' // Dark orange for in progress
            : '#757575'; // Medium gray for backlog

  const days = differenceInDays(parseISO(endDate), parseISO(startDate)) + 1;
  const width = Math.max(days * 20, 60); // Minimum 60px width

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
        height: 32,
        minWidth: width,
        width: width,
        bgcolor: barColor,
        borderRadius: 1,
        display: 'flex',
        alignItems: 'center',
        px: 1,
        cursor: isDragging ? 'grabbing' : 'grab',
        opacity: isDragging ? 0.5 : 1,
        border: hasOverlap ? '2px solid #d32f2f' : '1px solid rgba(0,0,0,0.2)',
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
      <DragIndicator sx={{ fontSize: 16, color: 'white', mr: 0.5, pointerEvents: 'none' }} />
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
          variant="caption"
          onClick={(e) => {
            e.stopPropagation();
            if (onStoryClick) {
              onStoryClick(story);
            }
          }}
          sx={{
            color: 'white',
            fontWeight: 600,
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
        <WarningIcon sx={{ fontSize: 14, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
      ) : !isReady ? (
        <ErrorOutlineIcon sx={{ fontSize: 14, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
      ) : (
        <CheckCircleIcon sx={{ fontSize: 14, color: 'white', ml: 0.5, pointerEvents: 'none' }} />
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
}) {
  const [timeScale, setTimeScale] = useState('day'); // 'day', 'week', 'month'
  const [groupBy, setGroupBy] = useState('employee'); // 'employee', 'epic', 'iteration'
  const [dateRange, setDateRange] = useState(null);
  const containerRef = useRef(null);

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

  // Calculate date range from filtered stories
  useEffect(() => {
    const storiesWithDates = filteredStories.filter(s => s.startDate && s.endDate);
    
    if (storiesWithDates.length === 0) {
      setDateRange(null);
      return;
    }

    const dates = storiesWithDates
      .flatMap(s => [parseISO(s.startDate), parseISO(s.endDate)])
      .filter(Boolean);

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
  }, [filteredStories]);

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
  const dayWidth = 20;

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

  const handleStoryDrop = (storyId, dropDate) => {
    const story = filteredStories.find(s => s.id === storyId);
    if (!story) {
      console.error('Story not found for drop:', storyId);
      return;
    }
    
    // If story doesn't have dates, use a default duration of 5 days
    let duration = 5;
    if (story.startDate && story.endDate) {
      try {
        const currentStart = parseISO(story.startDate);
        const currentEnd = parseISO(story.endDate);
        duration = differenceInDays(currentEnd, currentStart);
        if (duration < 1) duration = 1; // Ensure at least 1 day
      } catch (error) {
        console.error('Error parsing story dates:', error);
        duration = 5; // Default to 5 days if parsing fails
      }
    }
    
    const newStartDate = format(dropDate, 'yyyy-MM-dd');
    const newEndDate = format(addDays(dropDate, duration), 'yyyy-MM-dd');
    
    console.log('Story drop:', { storyId, dropDate, newStartDate, newEndDate, duration });
    
    if (onStoryDateChange) {
      onStoryDateChange(storyId, newStartDate, newEndDate);
    } else {
      console.error('onStoryDateChange handler not provided');
    }
  };

  return (
    <Box sx={{ width: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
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

      {/* Timeline Header */}
      <Paper sx={{ mb: 1, overflow: 'hidden', flexShrink: 0 }}>
        <Box sx={{ display: 'flex', borderBottom: '2px solid', borderColor: 'divider', minWidth: 'max-content' }}>
          <Box sx={{ width: 200, minWidth: 200, p: 1, borderRight: '1px solid', borderColor: 'divider', bgcolor: 'grey.100', flexShrink: 0 }}>
            <Typography variant="subtitle2" fontWeight={600}>
              {groupBy === 'employee' ? 'Employee' : groupBy === 'epic' ? 'Epic' : 'Iteration'}
            </Typography>
          </Box>
          <Box sx={{ flex: 1, display: 'flex', position: 'relative', overflowX: 'auto', minWidth: days.length * dayWidth }}>
            {days.map((day, index) => {
              const isWeekend = day.getDay() === 0 || day.getDay() === 6;
              const isFirstOfMonth = day.getDate() === 1;
              
              return (
                <Box
                  key={day.toISOString()}
                  sx={{
                    width: dayWidth,
                    minWidth: dayWidth,
                    p: 0.5,
                    borderRight: '1px solid',
                    borderColor: 'divider',
                    bgcolor: isWeekend ? 'grey.50' : 'background.paper',
                    textAlign: 'center',
                  }}
                >
                  {isFirstOfMonth || index === 0 ? (
                    <Typography variant="caption" fontWeight={600}>
                      {format(day, 'MMM dd')}
                    </Typography>
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      {format(day, 'd')}
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Box>
        </Box>
      </Paper>

      {/* Gantt Rows - Scrollable Container */}
      <Box sx={{ overflowX: 'auto', overflowY: 'visible', flex: 1 }}>
        <Box sx={{ minWidth: 'max-content' }}>
          {Object.entries(groupedStories).map(([groupId, groupStories], groupIndex) => {
            const groupLabel = getGroupLabel(groupId);
            const rowStories = groupStories.filter(s => s.startDate && s.endDate);
            
            if (rowStories.length === 0) return null;

            const storyLayers = calculateStoryLayers(rowStories);
            const maxLayers = storyLayers.length > 0 
              ? Math.max(...storyLayers.map(s => s.layer || 0), 0) + 1 
              : 1;
            const rowHeight = Math.max(60, maxLayers * 42);
            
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
                            zIndex: 0,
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
                        const fromY = 8 + (fromLayer || 0) * 40 + 16; // Center of story bar
                        const toX = toPos.left;
                        const toY = 8 + (toLayer || 0) * 40 + 16; // Center of story bar
                        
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
                            top: 8 + (layer || 0) * 40,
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
            <Box sx={{ width: 24, height: 16, bgcolor: '#2e7d32', borderRadius: 0.5 }} />
            <Typography variant="caption">Completed</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#1976d2', borderRadius: 0.5 }} />
            <Typography variant="caption">Planned</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#f57c00', borderRadius: 0.5 }} />
            <Typography variant="caption">In Progress</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#66bb6a', borderRadius: 0.5 }} />
            <Typography variant="caption">Ready (All prerequisites complete)</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#ffa726', borderRadius: 0.5 }} />
            <Typography variant="caption">Prerequisites Not Complete</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#757575', borderRadius: 0.5 }} />
            <Typography variant="caption">Backlog</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 24, height: 16, bgcolor: '#d32f2f', borderRadius: 0.5, border: '2px solid #b71c1c' }} />
            <Typography variant="caption">Overlap Detected</Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

export default GanttView;

