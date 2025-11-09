import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Typography,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PlanningBoard from '../components/PlanningBoard';
import { pisAPI, iterationsAPI, storiesAPI, capacityAPI } from '../services/api';
import { format } from 'date-fns';

function PIPlanningPage() {
  const [pis, setPis] = useState([]);
  const [selectedPI, setSelectedPI] = useState(null);
  const [iterations, setIterations] = useState([]);
  const [stories, setStories] = useState([]);
  const [capacities, setCapacities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [piDialogOpen, setPiDialogOpen] = useState(false);
  const [iterationDialogOpen, setIterationDialogOpen] = useState(false);
  const [editingPI, setEditingPI] = useState(null);
  const [editingIteration, setEditingIteration] = useState(null);
  const [piFormData, setPiFormData] = useState({
    name: '',
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: '',
    objectives: '',
    status: 'planned',
  });
  const [iterationFormData, setIterationFormData] = useState({
    iterationNumber: '',
    startDate: '',
    endDate: '',
    goal: '',
  });

  useEffect(() => {
    fetchPIs();
  }, []);

  useEffect(() => {
    if (selectedPI) {
      fetchIterations();
      fetchStories();
    } else {
      // Clear iterations and stories when no PI is selected
      setIterations([]);
      setStories([]);
      setCapacities([]);
    }
  }, [selectedPI]);

  useEffect(() => {
    if (selectedPI && iterations.length > 0) {
      fetchCapacities();
    }
  }, [selectedPI, iterations]);

  const fetchPIs = async () => {
    try {
      setLoading(true);
      const response = await pisAPI.getAll();
      setPis(response.data);
      if (response.data.length > 0 && !selectedPI) {
        setSelectedPI(response.data[0].id);
      }
    } catch (error) {
      setError('Failed to fetch PIs');
    } finally {
      setLoading(false);
    }
  };

  const fetchIterations = async () => {
    try {
      const response = await iterationsAPI.getAll(selectedPI);
      setIterations(response.data);
    } catch (error) {
      console.error('Failed to fetch iterations:', error);
    }
  };

  const fetchStories = async () => {
    try {
      const response = await storiesAPI.getAll();
      setStories(response.data);
    } catch (error) {
      console.error('Failed to fetch stories:', error);
    }
  };

  const fetchCapacities = async () => {
    try {
      const capacitiesData = [];
      for (const iteration of iterations) {
        const response = await capacityAPI.getAllForIteration(iteration.id);
        const totalCapacity = response.data.reduce((sum, cap) => sum + (cap.availableHours || 0), 0);
        const totalAllocated = response.data.reduce((sum, cap) => sum + (cap.allocatedHours || 0), 0);
        capacitiesData.push({
          iterationId: iteration.id,
          availableHours: totalCapacity,
          allocatedHours: totalAllocated,
          utilizationPercentage: totalCapacity > 0 ? (totalAllocated / totalCapacity) * 100 : 0,
        });
      }
      setCapacities(capacitiesData);
    } catch (error) {
      console.error('Failed to fetch capacities:', error);
    }
  };

  const handleStoryUpdate = async (storyId, updates) => {
    try {
      await storiesAPI.update(storyId, updates);
      fetchStories();
      fetchCapacities();
    } catch (error) {
      setError('Failed to update story');
    }
  };

  const handleOpenPIDialog = (pi = null) => {
    if (pi) {
      setEditingPI(pi);
      setPiFormData({
        name: pi.name,
        startDate: pi.startDate,
        endDate: pi.endDate,
        objectives: pi.objectives || '',
        status: pi.status,
      });
    } else {
      setEditingPI(null);
      setPiFormData({
        name: '',
        startDate: format(new Date(), 'yyyy-MM-dd'),
        endDate: '',
        objectives: '',
        status: 'planned',
      });
    }
    setPiDialogOpen(true);
  };

  const handleSavePI = async () => {
    try {
      setError(null);
      if (editingPI) {
        // Update existing PI
        await pisAPI.update(editingPI.id, piFormData);
        setPiDialogOpen(false);
        setEditingPI(null);
        fetchPIs();
        // Refresh iterations if dates changed
        if (selectedPI === editingPI.id) {
          fetchIterations();
        }
      } else {
        // Create new PI
        const response = await pisAPI.create(piFormData);
        setSelectedPI(response.data.id);
        setPiDialogOpen(false);
        fetchPIs();
        
        // Auto-generate 5 iterations by default
        await iterationsAPI.generate(response.data.id, { numberOfIterations: 5 });
        fetchIterations();
      }
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to save PI');
    }
  };

  const handleEditIteration = (iteration) => {
    setEditingIteration(iteration);
    setIterationFormData({
      iterationNumber: iteration.iterationNumber,
      startDate: iteration.startDate,
      endDate: iteration.endDate,
      goal: iteration.goal || '',
    });
    setIterationDialogOpen(true);
  };

  const handleUpdateIteration = async () => {
    try {
      setError(null);
      await iterationsAPI.update(editingIteration.id, iterationFormData);
      setIterationDialogOpen(false);
      setEditingIteration(null);
      fetchIterations();
      fetchCapacities();
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to update iteration');
    }
  };

  const handleDeletePI = async () => {
    const piToDelete = pis.find(p => p.id === selectedPI);
    if (!piToDelete) return;
    
    const confirmMessage = `Are you sure you want to delete "${piToDelete.name}"?\n\nThis will also delete all associated iterations, stories, and bugs. This action cannot be undone.`;
    
    if (window.confirm(confirmMessage)) {
      try {
        setError(null);
        await pisAPI.delete(piToDelete.id);
        
        // Clear iterations and related data immediately
        setIterations([]);
        setStories([]);
        setCapacities([]);
        
        // Select a different PI if available
        const remainingPIs = pis.filter(p => p.id !== piToDelete.id);
        if (remainingPIs.length > 0) {
          setSelectedPI(remainingPIs[0].id);
        } else {
          setSelectedPI(null);
        }
        
        // Refresh PI list
        await fetchPIs();
      } catch (error) {
        setError(error.response?.data?.error || 'Failed to delete PI');
      }
    }
  };

  const currentPI = pis.find(p => p.id === selectedPI);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <FormControl sx={{ minWidth: 200 }}>
            <InputLabel>Select PI</InputLabel>
            <Select
              value={selectedPI || ''}
              onChange={(e) => setSelectedPI(e.target.value)}
              label="Select PI"
            >
              {pis.map(pi => (
                <MenuItem key={pi.id} value={pi.id}>{pi.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          {currentPI && (
            <>
              <Button
                variant="outlined"
                startIcon={<EditIcon />}
                onClick={() => handleOpenPIDialog(currentPI)}
              >
                Edit PI
              </Button>
              <Button
                variant="outlined"
                color="error"
                startIcon={<DeleteIcon />}
                onClick={handleDeletePI}
              >
                Delete PI
              </Button>
            </>
          )}
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleOpenPIDialog()}>
            New PI
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {currentPI && iterations.length > 0 ? (
        <PlanningBoard
          pi={currentPI}
          iterations={iterations}
          stories={stories}
          capacities={capacities}
          onStoryUpdate={handleStoryUpdate}
          onIterationEdit={handleEditIteration}
        />
      ) : currentPI ? (
        <Alert severity="info">
          No iterations found. Generate iterations for this PI.
        </Alert>
      ) : (
        <Alert severity="info">
          Please create a PI to start planning.
        </Alert>
      )}

      <Dialog open={piDialogOpen} onClose={() => setPiDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingPI ? 'Edit Program Increment' : 'Create New Program Increment'}</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="PI Name"
              value={piFormData.name}
              onChange={(e) => setPiFormData({ ...piFormData, name: e.target.value })}
              margin="normal"
              required
            />
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={piFormData.startDate}
              onChange={(e) => setPiFormData({ ...piFormData, startDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
              required
            />
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={piFormData.endDate}
              onChange={(e) => setPiFormData({ ...piFormData, endDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
              required
            />
            <TextField
              fullWidth
              label="Objectives"
              multiline
              rows={3}
              value={piFormData.objectives}
              onChange={(e) => setPiFormData({ ...piFormData, objectives: e.target.value })}
              margin="normal"
            />
            <TextField
              fullWidth
              select
              label="Status"
              value={piFormData.status}
              onChange={(e) => setPiFormData({ ...piFormData, status: e.target.value })}
              margin="normal"
            >
              <MenuItem value="planned">Planned</MenuItem>
              <MenuItem value="active">Active</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
            </TextField>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setPiDialogOpen(false);
            setEditingPI(null);
          }}>Cancel</Button>
          <Button onClick={handleSavePI} variant="contained">
            {editingPI ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={iterationDialogOpen} onClose={() => setIterationDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit ITR{editingIteration?.iterationNumber}</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="ITR Number"
              type="number"
              value={iterationFormData.iterationNumber}
              onChange={(e) => setIterationFormData({ ...iterationFormData, iterationNumber: parseInt(e.target.value) })}
              margin="normal"
              required
              inputProps={{ min: 1 }}
            />
            <TextField
              fullWidth
              label="Start Date"
              type="date"
              value={iterationFormData.startDate}
              onChange={(e) => setIterationFormData({ ...iterationFormData, startDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
              required
            />
            <TextField
              fullWidth
              label="End Date"
              type="date"
              value={iterationFormData.endDate}
              onChange={(e) => setIterationFormData({ ...iterationFormData, endDate: e.target.value })}
              margin="normal"
              InputLabelProps={{ shrink: true }}
              required
            />
            <TextField
              fullWidth
              label="Goal"
              multiline
              rows={3}
              value={iterationFormData.goal}
              onChange={(e) => setIterationFormData({ ...iterationFormData, goal: e.target.value })}
              margin="normal"
              placeholder="Enter iteration goal..."
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIterationDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleUpdateIteration} variant="contained">
            Update
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default PIPlanningPage;

