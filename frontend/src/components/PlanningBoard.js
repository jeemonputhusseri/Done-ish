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
        p: 2,
        minHeight: '600px',
        backgroundColor: isOver ? 'action.hover' : 'background.paper',
        border: isOver ? '2px dashed' : '1px solid',
        borderColor: isOver ? 'primary.main' : 'divider',
      }}
    >
      <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={1}>
        <Box>
          <Typography variant="h6" gutterBottom>
            ITR{iteration.iterationNumber}
          </Typography>
          <Typography variant="body2" color="textSecondary" gutterBottom>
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
        <Box sx={{ my: 2 }}>
          <Box display="flex" justifyContent="space-between" mb={1}>
            <Typography variant="caption">
              Capacity Utilization
            </Typography>
            <Typography variant="caption" fontWeight="bold">
              {utilization.toFixed(1)}%
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={Math.min(utilization, 100)}
            color={utilization > 100 ? 'error' : utilization > 80 ? 'warning' : 'primary'}
            sx={{ height: 8, borderRadius: 4 }}
          />
          {utilization > 100 && (
            <Alert severity="error" sx={{ mt: 1 }} size="small">
              Over-allocated!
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

function UnassignedStoriesSection({ stories, onStoryUpdate }) {
  const [{ isOver }, drop] = useDrop({
    accept: 'story',
    drop: (item, monitor) => {
      const draggedStory = stories.find(s => s.id === item.id);
      // Only update if the story is currently assigned to an iteration
      if (draggedStory && (draggedStory.iterationId || item.iterationId)) {
        // Clear iteration assignment to make it unassigned
        onStoryUpdate(item.id, { 
          iterationId: null,
          startDate: null,
          endDate: null,
          startDay: null,
          endDay: null,
          spansIterations: 0,
          endIterationNumber: null
        });
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  });

  const unassignedStories = stories.filter(s => !s.iterationId);

  if (unassignedStories.length === 0 && !isOver) {
    return null;
  }

  return (
    <Paper 
      ref={drop}
      sx={{ 
        p: 2, 
        mb: 3, 
        bgcolor: isOver ? 'action.hover' : 'grey.100',
        border: isOver ? '2px dashed' : '1px solid',
        borderColor: isOver ? 'primary.main' : 'divider',
        minHeight: isOver ? '100px' : 'auto'
      }}
    >
      <Typography variant="h6" gutterBottom>
        Unassigned Stories ({unassignedStories.length})
      </Typography>
      {unassignedStories.length > 0 ? (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {unassignedStories.map(story => (
            <StoryCard key={story.id} story={story} onUpdate={onStoryUpdate} />
          ))}
        </Box>
      ) : isOver ? (
        <Typography variant="body2" color="textSecondary" sx={{ py: 2, textAlign: 'center' }}>
          Drop story here to unassign
        </Typography>
      ) : null}
    </Paper>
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

      <UnassignedStoriesSection stories={stories} onStoryUpdate={onStoryUpdate} />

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

