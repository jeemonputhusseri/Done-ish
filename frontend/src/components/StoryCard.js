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
        mb: 2,
        cursor: story.status !== 'completed' ? 'grab' : 'default',
        opacity: isDragging ? 0.4 : 1,
        userSelect: 'none',
        border: '1px solid',
        borderColor: 'rgba(15, 23, 42, 0.08)',
        borderRadius: 3,
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'relative',
        overflow: 'hidden',
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          width: '4px',
          height: '100%',
          background: story.status === 'completed' 
            ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)'
            : 'linear-gradient(180deg, #6366f1 0%, #8b5cf6 100%)',
          opacity: 0.6,
          transition: 'opacity 0.3s ease',
        },
        '&:hover': {
          boxShadow: '0 12px 24px -6px rgba(15, 23, 42, 0.12), 0 6px 12px -3px rgba(15, 23, 42, 0.08)',
          transform: story.status !== 'completed' ? 'translateY(-4px) scale(1.01)' : 'translateY(-2px)',
          borderColor: story.status !== 'completed' ? 'rgba(99, 102, 241, 0.3)' : 'rgba(15, 23, 42, 0.12)',
          '&::before': {
            opacity: 1,
          },
        },
        '&:active': {
          cursor: story.status !== 'completed' ? 'grabbing' : 'default',
          transform: story.status !== 'completed' ? 'scale(0.98) translateY(-2px)' : 'scale(0.99)',
        },
      }}
    >
      <CardContent sx={{ p: 2.5, pl: 3, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="subtitle2" fontWeight={600} color="text.primary" gutterBottom sx={{ mb: 1.5 }}>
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

