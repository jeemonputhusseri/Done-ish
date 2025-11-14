import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  FormControlLabel,
  FormGroup,
  Alert,
  CircularProgress,
  Chip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { configAPI } from '../services/api';

function SettingsPage() {
  const [config, setConfig] = useState({
    weekendDays: [0, 6],
    iterationLengthDays: 14,
    defaultDailyCapacity: 8,
    locations: [],
  });
  const [newLocation, setNewLocation] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const response = await configAPI.getAll();
      const configData = {
        ...response.data,
        locations: response.data.locations || [],
      };
      setConfig(configData);
    } catch (error) {
      console.error('Failed to fetch config:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMessage(null);
      
      await Promise.all([
        configAPI.update('weekendDays', config.weekendDays),
        configAPI.update('iterationLengthDays', config.iterationLengthDays),
        configAPI.update('defaultDailyCapacity', config.defaultDailyCapacity),
        configAPI.update('locations', config.locations || []),
      ]);
      
      setMessage({ type: 'success', text: 'Settings saved successfully' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddLocation = () => {
    if (newLocation.trim() && !(config.locations || []).includes(newLocation.trim())) {
      setConfig({
        ...config,
        locations: [...(config.locations || []), newLocation.trim()],
      });
      setNewLocation('');
    }
  };

  const handleRemoveLocation = (locationToRemove) => {
    setConfig({
      ...config,
      locations: (config.locations || []).filter(loc => loc !== locationToRemove),
    });
  };

  const toggleWeekendDay = (day) => {
    const days = config.weekendDays || [];
    if (days.includes(day)) {
      setConfig({ ...config, weekendDays: days.filter(d => d !== day) });
    } else {
      setConfig({ ...config, weekendDays: [...days, day] });
    }
  };

  const dayLabels = {
    0: 'Sunday',
    1: 'Monday',
    2: 'Tuesday',
    3: 'Wednesday',
    4: 'Thursday',
    5: 'Friday',
    6: 'Saturday',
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
      <Typography variant="h4" gutterBottom>
        Settings
      </Typography>

      {message && (
        <Alert severity={message.type} sx={{ mb: 2 }} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Paper sx={{ p: 3, maxWidth: 600 }}>
        <Typography variant="h6" gutterBottom>
          General Configuration
        </Typography>

        <TextField
          fullWidth
          label="Iteration Length (days)"
          type="number"
          value={config.iterationLengthDays || 14}
          onChange={(e) => setConfig({ ...config, iterationLengthDays: parseInt(e.target.value) })}
          margin="normal"
          inputProps={{ min: 1, max: 30 }}
        />

        <TextField
          fullWidth
          label="Default Daily Capacity (hours)"
          type="number"
          value={config.defaultDailyCapacity || 8}
          onChange={(e) => setConfig({ ...config, defaultDailyCapacity: parseFloat(e.target.value) })}
          margin="normal"
          inputProps={{ min: 1, max: 24, step: 0.5 }}
        />

        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle1" gutterBottom>
            Weekend Days
          </Typography>
          <FormGroup>
            {[0, 1, 2, 3, 4, 5, 6].map(day => (
              <FormControlLabel
                key={day}
                control={
                  <Checkbox
                    checked={(config.weekendDays || []).includes(day)}
                    onChange={() => toggleWeekendDay(day)}
                  />
                }
                label={dayLabels[day]}
              />
            ))}
          </FormGroup>
        </Box>

        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle1" gutterBottom>
            Locations (for news filtering)
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Add locations to filter news relevant to your team's geographic areas
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
            <TextField
              fullWidth
              label="Add Location"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleAddLocation();
                }
              }}
              placeholder="e.g., New York, London, Tokyo"
              size="small"
            />
            <Button
              variant="outlined"
              onClick={handleAddLocation}
              startIcon={<AddIcon />}
              disabled={!newLocation.trim()}
            >
              Add
            </Button>
          </Box>
          {(config.locations || []).length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {(config.locations || []).map((location, index) => (
                <Chip
                  key={index}
                  label={location}
                  onDelete={() => handleRemoveLocation(location)}
                  color="primary"
                  variant="outlined"
                />
              ))}
            </Box>
          )}
        </Box>

        <Box sx={{ mt: 3 }}>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </Box>
      </Paper>
    </Box>
  );
}

export default SettingsPage;

