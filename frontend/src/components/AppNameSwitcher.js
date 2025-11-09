import React, { useState } from 'react';
import { Box, Button, ButtonGroup, Typography, Paper } from '@mui/material';

// Name options
const SUBTLE_NAMES = [
  { name: 'Done-ish', description: 'Current - Perfect balance' },
  { name: 'Plan-ish', description: 'Planning that\'s sort of a plan' },
  { name: 'Velocity-ish', description: 'Velocity that\'s sort of velocity' },
  { name: 'Agile-ish', description: 'Agile that\'s sort of agile' },
  { name: 'On Track-ish', description: 'On track, but not really' },
];

const OBVIOUS_NAMES = [
  { name: 'The Optimist', description: 'Because all plans are optimistic' },
  { name: 'Reality Check', description: 'Where plans meet reality' },
  { name: 'Wishful Planning', description: 'Planning based on wishes, not facts' },
  { name: 'Velocity Theater', description: 'Where velocity is performative' },
  { name: 'The Planning Paradox', description: 'Plans that change constantly' },
  { name: 'Scope Creep Central', description: 'Where scope goes to creep' },
  { name: 'Capacity Fiction', description: 'Because capacity is fictional' },
  { name: 'The Replanning App', description: 'Because you\'ll be replanning' },
];

/**
 * App Name Switcher Component
 * 
 * This is a demo component to showcase different sarcastic app names.
 * To use a name, update the Layout.js component with your chosen name.
 * 
 * Usage: Just for reference - remove this component in production
 */
function AppNameSwitcher() {
  const [selectedCategory, setSelectedCategory] = useState('subtle');

  return (
    <Paper sx={{ p: 3, m: 2, maxWidth: 800 }}>
      <Typography variant="h5" gutterBottom>
        App Name Suggestions
      </Typography>
      
      <ButtonGroup sx={{ mb: 3 }}>
        <Button 
          variant={selectedCategory === 'subtle' ? 'contained' : 'outlined'}
          onClick={() => setSelectedCategory('subtle')}
        >
          🎭 Subtle Irony
        </Button>
        <Button 
          variant={selectedCategory === 'obvious' ? 'contained' : 'outlined'}
          onClick={() => setSelectedCategory('obvious')}
        >
          🔥 Obvious Sarcasm
        </Button>
      </ButtonGroup>

      <Box>
        {(selectedCategory === 'subtle' ? SUBTLE_NAMES : OBVIOUS_NAMES).map((option, index) => (
          <Box 
            key={index} 
            sx={{ 
              p: 2, 
              mb: 1, 
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              '&:hover': { bgcolor: 'action.hover' }
            }}
          >
            <Typography variant="h6" sx={{ fontStyle: 'italic', mb: 0.5 }}>
              {option.name}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              {option.description}
            </Typography>
          </Box>
        ))}
      </Box>

      <Typography variant="caption" color="textSecondary" sx={{ mt: 2, display: 'block' }}>
        💡 To change the app name, update the Layout.js component
      </Typography>
    </Paper>
  );
}

export default AppNameSwitcher;

