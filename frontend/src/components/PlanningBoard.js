import React from 'react';
import { useDrop } from 'react-dnd';
import {
  Box,
  Paper,
  Typography,
  LinearProgress,
  Alert,
  IconButton,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import InboxIcon from '@mui/icons-material/Inbox';
import FolderIcon from '@mui/icons-material/Folder';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import Collapse from '@mui/material/Collapse';
import StoryCard from './StoryCard';

function IterationColumn({ iteration, iterations, stories, capacities, onStoryUpdate, onEdit }) {
  const [{ isOver }, drop] = useDrop({
    accept: 'story',
    drop: (item, monitor) => {
      // Find the story in the stories array to get full details
      const draggedStory = stories.find(s => s.id === item.id);
      if (draggedStory) {
        const currentIterationId = draggedStory.iterationId || null;
        const targetIterationId = iteration.id;
        
        // Only update if moving to a different iteration (or from unassigned)
        if (currentIterationId !== targetIterationId) {
          // Clear day information when moving to different iteration
          onStoryUpdate(item.id, { 
            iterationId: targetIterationId,
            startDate: null,
            endDate: null,
            startDay: null,
            endDay: null,
            spansIterations: 0,
            endIterationNumber: null
          });
        }
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  });

  const iterationCapacity = capacities.find(c => c.iterationId === iteration.id);
  const utilization = iterationCapacity?.utilizationPercentage || 0;

  return (
    <Paper
      ref={drop}
      sx={{
        p: 3.5,
        minHeight: '600px',
        backgroundColor: isOver ? 'rgba(99, 102, 241, 0.06)' : 'background.paper',
        border: '2px solid',
        borderColor: isOver ? 'primary.main' : 'rgba(15, 23, 42, 0.08)',
        borderRadius: 4,
        transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'relative',
        boxShadow: isOver 
          ? '0 12px 24px -6px rgba(99, 102, 241, 0.2), 0 6px 12px -3px rgba(99, 102, 241, 0.1)'
          : '0 2px 8px 0 rgba(15, 23, 42, 0.06), 0 1px 4px 0 rgba(15, 23, 42, 0.04)',
        '&::before': isOver ? {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '5px',
          background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
          borderRadius: '16px 16px 0 0',
          boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)',
        } : {},
        '&:hover': {
          borderColor: 'rgba(99, 102, 241, 0.2)',
          boxShadow: '0 8px 16px -4px rgba(15, 23, 42, 0.1), 0 4px 8px -2px rgba(15, 23, 42, 0.08)',
        },
      }}
    >
      <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2}>
        <Box>
          <Typography variant="h6" fontWeight={700} color="text.primary" gutterBottom>
            ITR{iteration.iterationNumber}
          </Typography>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {new Date(iteration.startDate).toLocaleDateString()} - {new Date(iteration.endDate).toLocaleDateString()}
          </Typography>
          {iteration.goal && (
            <Typography variant="caption" color="textSecondary" sx={{ display: 'block', mt: 0.5 }}>
              Goal: {iteration.goal}
            </Typography>
          )}
        </Box>
        {onEdit && (
          <IconButton size="small" onClick={() => onEdit(iteration)}>
            <EditIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
      
      {iterationCapacity && (
        <Box sx={{ my: 2.5, p: 2, bgcolor: 'grey.50', borderRadius: 2 }}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
            <Typography variant="body2" fontWeight={600} color="text.primary">
              Capacity Utilization
            </Typography>
            <Typography 
              variant="body2" 
              fontWeight={700}
              color={utilization > 100 ? 'error.main' : utilization > 80 ? 'warning.main' : 'success.main'}
            >
              {utilization.toFixed(1)}%
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={Math.min(utilization, 100)}
            color={utilization > 100 ? 'error' : utilization > 80 ? 'warning' : 'success'}
            sx={{ 
              height: 10, 
              borderRadius: 5,
              backgroundColor: 'grey.200',
              '& .MuiLinearProgress-bar': {
                borderRadius: 5,
              },
            }}
          />
          {utilization > 100 && (
            <Alert 
              severity="error" 
              sx={{ 
                mt: 1.5,
                borderRadius: 2,
                '& .MuiAlert-icon': {
                  alignItems: 'center',
                },
              }} 
              size="small"
            >
              Over-allocated! Consider redistributing work.
            </Alert>
          )}
        </Box>
      )}

      <Box sx={{ mt: 2 }}>
        {stories
          .filter(story => {
            // Show story if:
            // 1. It's assigned to this iteration (regular task)
            // 2. OR it spans iterations and this iteration is between start and end (inclusive)
            if (story.iterationId === iteration.id) {
              return true;
            }
            if (story.spansIterations && story.endIterationNumber) {
              // Find the start iteration to get its number
              const startIteration = iterations.find(i => i.id === story.iterationId);
              if (startIteration) {
                const startIterNum = startIteration.iterationNumber;
                const endIterNum = story.endIterationNumber;
                const currentIterNum = iteration.iterationNumber;
                
                // Show in all iterations from start to end (inclusive)
                // Handle both ascending (start < end) and descending (start > end) cases
                const minIter = Math.min(startIterNum, endIterNum);
                const maxIter = Math.max(startIterNum, endIterNum);
                
                if (currentIterNum >= minIter && currentIterNum <= maxIter) {
                  return true;
                }
              }
            }
            return false;
          })
          .map(story => {
            // For spanned stories, calculate iteration-specific hours
            let displayStory = { ...story };
            
            // Check if this is a spanned story
            const isSpanned = story.spansIterations && story.endIterationNumber;
            if (isSpanned) {
              const startIteration = iterations.find(i => i.id === story.iterationId);
              
              if (startIteration) {
                const startIterNum = startIteration.iterationNumber;
                const endIterNum = story.endIterationNumber;
                const currentIterNum = iteration.iterationNumber;
                
                // Set basic spanning info
                displayStory = {
                  ...story,
                  isSpanned: true,
                  currentIterationNumber: currentIterNum,
                  startIterationNumber: startIterNum,
                  totalHours: story.estimatedHours
                };
                
                // Calculate iteration-specific hours if we have dates
                if (story.startDate && story.endDate && story.estimatedHours) {
                  const storyStart = new Date(story.startDate);
                  const storyEnd = new Date(story.endDate);
                  const iterStart = new Date(iteration.startDate);
                  const iterEnd = new Date(iteration.endDate);
                  
                  // Calculate working days in story period that fall within this iteration
                  let iterationWorkingDays = 0;
                  let totalWorkingDays = 0;
                  
                  // Iterate through all days in the story period
                  for (let d = new Date(storyStart); d <= storyEnd; d.setDate(d.getDate() + 1)) {
                    const dayOfWeek = d.getDay();
                    // Skip weekends (0 = Sunday, 6 = Saturday)
                    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
                      totalWorkingDays++;
                      // Check if this day falls within the current iteration's date range
                      if (d >= iterStart && d <= iterEnd) {
                        iterationWorkingDays++;
                      }
                    }
                  }
                  
                  // Calculate proportional hours for this iteration
                  if (totalWorkingDays > 0 && iterationWorkingDays > 0) {
                    const iterationHours = (iterationWorkingDays / totalWorkingDays) * story.estimatedHours;
                    displayStory.iterationHours = Math.round(iterationHours * 10) / 10; // Round to 1 decimal
                  } else if (iterationWorkingDays === 0 && totalWorkingDays > 0) {
                    // Story spans through this iteration but has 0 working days (shouldn't happen, but handle gracefully)
                    displayStory.iterationHours = 0;
                  }
                }
              }
            }
            
            return <StoryCard key={`${story.id}-${iteration.id}`} story={displayStory} onUpdate={onStoryUpdate} />;
          })}
      </Box>
    </Paper>
  );
}

function StorySection({ title, stories, onStoryUpdate, status, icon, color }) {
  // Keep sections collapsed by default
  const [expanded, setExpanded] = React.useState(false);
  const [{ isOver }, drop] = useDrop({
    accept: 'story',
    drop: (item, monitor) => {
      const draggedStory = stories.find(s => s.id === item.id);
      if (draggedStory) {
        // Update story based on section
        if (status === 'unassigned') {
          // Clear iteration assignment to make it unassigned
          onStoryUpdate(item.id, { 
            iterationId: null,
            startDate: null,
            endDate: null,
            startDay: null,
            endDay: null,
            spansIterations: 0,
            endIterationNumber: null,
            status: 'planned'
          });
        } else if (status === 'completed') {
          // Mark as completed
          onStoryUpdate(item.id, { 
            status: 'completed'
          });
        } else if (status === 'backlog') {
          // Move to backlog
          onStoryUpdate(item.id, { 
            iterationId: null,
            startDate: null,
            endDate: null,
            startDay: null,
            endDay: null,
            spansIterations: 0,
            endIterationNumber: null,
            status: 'backlog'
          });
        }
      }
      // Auto-expand when dropping a story
      if (!expanded) {
        setExpanded(true);
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  });

  // Always show the section if it has stories or if something is being dragged over it
  const shouldShow = stories.length > 0 || isOver;
  
  if (!shouldShow) {
    return null;
  }

  return (
    <Paper 
      ref={drop}
      sx={{ 
        p: 3, 
        mb: 3,
        background: isOver 
          ? `linear-gradient(135deg, ${color}15 0%, ${color}08 100%)`
          : 'background.paper',
        border: '2px solid',
        borderColor: isOver ? color : 'divider',
        borderRadius: 3,
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'relative',
        minHeight: isOver ? '120px' : 'auto',
        '&::before': isOver ? {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '4px',
          background: `linear-gradient(90deg, ${color} 0%, ${color}dd 100%)`,
          borderRadius: '12px 12px 0 0',
        } : {},
      }}
    >
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={expanded ? 2 : 0}>
        <Box display="flex" alignItems="center" flex={1}>
          {icon && (
            <Box
              sx={{
                p: 1,
                borderRadius: 1.5,
                backgroundColor: `${color}20`,
                color: color,
                mr: 1.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {icon}
            </Box>
          )}
          <Typography variant="h6" fontWeight={700} color="text.primary">
            {title} ({stories.length})
          </Typography>
        </Box>
        <IconButton
          onClick={() => setExpanded(!expanded)}
          size="small"
          sx={{
            color: 'text.secondary',
            '&:hover': {
              backgroundColor: 'action.hover',
              color: color,
            },
            transition: 'all 0.2s ease',
          }}
        >
          {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        </IconButton>
      </Box>
      <Collapse in={expanded} timeout="auto" unmountOnExit>
        {stories.length > 0 ? (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            {stories.map(story => (
              <StoryCard key={story.id} story={story} onUpdate={onStoryUpdate} />
            ))}
          </Box>
        ) : isOver ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center', fontStyle: 'italic' }}>
            Drop story here to move to {title.toLowerCase()}
          </Typography>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center', fontStyle: 'italic' }}>
            No stories in this section
          </Typography>
        )}
      </Collapse>
    </Paper>
  );
}

function StoriesSections({ stories, onStoryUpdate }) {
  const unassignedStories = stories.filter(s => !s.iterationId && s.status !== 'completed' && s.status !== 'backlog');
  const completedStories = stories.filter(s => s.status === 'completed');
  const backlogStories = stories.filter(s => s.status === 'backlog');

  return (
    <Box>
      <StorySection
        title="Unassigned Stories"
        stories={unassignedStories}
        onStoryUpdate={onStoryUpdate}
        status="unassigned"
        color="#6366f1"
        icon={<InboxIcon sx={{ fontSize: 20 }} />}
      />
      <StorySection
        title="Backlog Stories"
        stories={backlogStories}
        onStoryUpdate={onStoryUpdate}
        status="backlog"
        color="#64748b"
        icon={<FolderIcon sx={{ fontSize: 20 }} />}
      />
      <StorySection
        title="Completed Stories"
        stories={completedStories}
        onStoryUpdate={onStoryUpdate}
        status="completed"
        color="#10b981"
        icon={<CheckCircleIcon sx={{ fontSize: 20 }} />}
      />
    </Box>
  );
}

function PlanningBoard({ pi, iterations, stories, capacities, onStoryUpdate, onIterationEdit }) {
  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" gutterBottom>
          {pi.name}
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {new Date(pi.startDate).toLocaleDateString()} - {new Date(pi.endDate).toLocaleDateString()}
        </Typography>
      </Box>

      <StoriesSections stories={stories} onStoryUpdate={onStoryUpdate} />

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 2 }}>
        {iterations.map(iteration => (
          <IterationColumn
            key={iteration.id}
            iteration={iteration}
            iterations={iterations}
            stories={stories}
            capacities={capacities}
            onStoryUpdate={onStoryUpdate}
            onEdit={onIterationEdit}
          />
        ))}
      </Box>
    </Box>
  );
}

export default PlanningBoard;

