import React from 'react';
import { useDrag } from 'react-dnd';
import {
  Card,
  CardContent,
  Typography,
  Chip,
  Box,
} from '@mui/material';

function StoryCard({ story, onUpdate }) {
  const [{ isDragging }, drag] = useDrag({
    type: 'story',
    item: () => ({ id: story.id, iterationId: story.iterationId }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
    canDrag: () => story.status !== 'completed', // Prevent dragging completed stories
  });

  const priorityColors = {
    1: 'error',
    2: 'warning',
    3: 'info',
    4: 'default',
    5: 'default',
  };

  const statusColors = {
    backlog: 'default',
    planned: 'warning',
    inProgress: 'primary',
    completed: 'success',
  };

  return (
    <Card
      ref={drag}
      sx={{
        mb: 1,
        cursor: story.status !== 'completed' ? 'grab' : 'default',
        opacity: isDragging ? 0.5 : 1,
        userSelect: 'none',
        '&:hover': {
          boxShadow: 3,
        },
        '&:active': {
          cursor: story.status !== 'completed' ? 'grabbing' : 'default',
        },
      }}
    >
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
          {story.name}
        </Typography>
        {story.description && (
          <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>
            {story.description.substring(0, 100)}
            {story.description.length > 100 ? '...' : ''}
          </Typography>
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
          {story.storyPoints && (
            <Chip label={`${story.storyPoints} SP`} size="small" />
          )}
          {story.isSpanned && story.iterationHours !== undefined ? (
            <Chip 
              label={`${story.iterationHours}h / ${story.totalHours}h`} 
              size="small" 
              variant="outlined"
              color="info"
              title={`${story.iterationHours}h in this iteration, ${story.totalHours}h total`}
            />
          ) : story.estimatedHours ? (
            <Chip label={`${story.estimatedHours}h`} size="small" variant="outlined" />
          ) : null}
          <Chip
            label={`P${story.priority}`}
            size="small"
            color={priorityColors[story.priority]}
          />
          <Chip label={story.taskType} size="small" variant="outlined" />
          {story.status && (
            <Chip
              label={story.status}
              size="small"
              color={statusColors[story.status] || 'default'}
            />
          )}
          {story.spansIterations && story.endIterationNumber ? (
            <Chip 
              label={
                story.isSpanned && story.currentIterationNumber && story.startIterationNumber && story.endIterationNumber
                  ? story.currentIterationNumber === story.startIterationNumber
                    ? `ITR${story.startIterationNumber} D${story.startDay || '?'} → ITR${story.endIterationNumber} D${story.endDay || '?'}`
                    : story.currentIterationNumber === story.endIterationNumber
                    ? `ITR${story.startIterationNumber} D${story.startDay || '?'} → ITR${story.endIterationNumber} D${story.endDay || '?'}`
                    : `ITR${story.startIterationNumber} → ITR${story.endIterationNumber} (in ITR${story.currentIterationNumber})`
                  : `ITR${story.startIterationNumber || story.currentIterationNumber || '?'} D${story.startDay || '?'} → ITR${story.endIterationNumber} D${story.endDay || '?'}`
              }
              size="small" 
              color="info"
              variant="outlined"
              title={`Story spans from ITR${story.startIterationNumber || '?'} to ITR${story.endIterationNumber}`}
            />
          ) : story.startDay && story.endDay && story.startDate && story.endDate ? (
            <Chip 
              label={`D${story.startDay} (${new Date(story.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) to D${story.endDay} (${new Date(story.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`} 
              size="small" 
              color="primary"
              variant="outlined"
            />
          ) : null}
        </Box>
      </CardContent>
    </Card>
  );
}

export default StoryCard;

