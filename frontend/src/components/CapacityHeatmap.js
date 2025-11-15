import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Tooltip,
  Chip,
  LinearProgress,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import {
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
} from '@mui/icons-material';
import { format, parseISO } from 'date-fns';
import { capacityAPI, analyticsAPI } from '../services/api';

function CapacityHeatmap({ employees, iterations, selectedPI, selectedIteration, pis }) {
  const [capacityData, setCapacityData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (selectedPI) {
      loadPICapacity();
    } else if (selectedIteration) {
      loadIterationCapacity();
    } else {
      setCapacityData([]);
    }
  }, [selectedPI, selectedIteration, employees, iterations]);

  const loadPICapacity = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await analyticsAPI.getPICapacity(selectedPI);
      setCapacityData(response.data || []);
    } catch (err) {
      setError('Failed to load capacity data');
      console.error('Error loading PI capacity:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadIterationCapacity = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await capacityAPI.getAllForIteration(selectedIteration);
      
      // Transform to match the expected format
      const transformed = employees.map(emp => {
        const empCapacity = response.data?.find(c => c.employeeId === emp.id);
        return {
          employeeId: emp.id,
          employeeName: emp.name,
          ...(empCapacity || {
            availableHours: 0,
            allocatedHours: 0,
            remainingHours: 0,
            utilizationPercentage: 0,
          }),
        };
      });

      setCapacityData([{
        iteration: iterations.find(i => i.id === selectedIteration),
        employees: transformed,
      }]);
    } catch (err) {
      setError('Failed to load capacity data');
      console.error('Error loading iteration capacity:', err);
    } finally {
      setLoading(false);
    }
  };

  const getCapacityColor = (utilization) => {
    if (utilization >= 100) return '#f44336'; // Red - over capacity
    if (utilization >= 90) return '#ff9800'; // Orange - near capacity
    if (utilization >= 70) return '#ffc107'; // Yellow - moderate
    return '#4caf50'; // Green - good
  };

  const getCapacityStatus = (utilization) => {
    if (utilization >= 100) return { icon: <ErrorIcon />, text: 'Over Capacity', severity: 'error' };
    if (utilization >= 90) return { icon: <WarningIcon />, text: 'Near Capacity', severity: 'warning' };
    if (utilization >= 70) return { icon: <WarningIcon />, text: 'Moderate', severity: 'info' };
    return { icon: <CheckCircleIcon />, text: 'Good', severity: 'success' };
  };

  if (!selectedPI && !selectedIteration) {
    return (
      <Paper sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="text.secondary">
          Select a PI or Iteration to view capacity heatmap
        </Typography>
      </Paper>
    );
  }

  if (loading) {
    return (
      <Paper sx={{ p: 3, textAlign: 'center' }}>
        <Typography>Loading capacity data...</Typography>
      </Paper>
    );
  }

  if (error) {
    return (
      <Alert severity="error">{error}</Alert>
    );
  }

  if (capacityData.length === 0) {
    return (
      <Paper sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="text.secondary">No capacity data available</Typography>
      </Paper>
    );
  }

  // Calculate summary statistics
  const allEmployees = capacityData.flatMap(iter => iter.employees || []);
  const overCapacityCount = allEmployees.filter(emp => emp.utilizationPercentage >= 100).length;
  const nearCapacityCount = allEmployees.filter(emp => emp.utilizationPercentage >= 90 && emp.utilizationPercentage < 100).length;
  const totalAllocated = allEmployees.reduce((sum, emp) => sum + (emp.allocatedHours || 0), 0);
  const totalAvailable = allEmployees.reduce((sum, emp) => sum + (emp.availableHours || 0), 0);
  const overallUtilization = totalAvailable > 0 ? (totalAllocated / totalAvailable) * 100 : 0;

  return (
    <Box>
      {/* Summary Cards */}
      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Paper sx={{ p: 2, flex: 1, minWidth: 200 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Overall Utilization
          </Typography>
          <Typography variant="h5" fontWeight={600} sx={{ color: getCapacityColor(overallUtilization) }}>
            {overallUtilization.toFixed(1)}%
          </Typography>
          <LinearProgress
            variant="determinate"
            value={Math.min(overallUtilization, 100)}
            sx={{
              mt: 1,
              height: 8,
              borderRadius: 1,
              bgcolor: 'grey.200',
              '& .MuiLinearProgress-bar': {
                bgcolor: getCapacityColor(overallUtilization),
              },
            }}
          />
        </Paper>
        <Paper sx={{ p: 2, flex: 1, minWidth: 200 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Over Capacity
          </Typography>
          <Typography variant="h5" fontWeight={600} color="error">
            {overCapacityCount}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {allEmployees.length > 0 ? `${((overCapacityCount / allEmployees.length) * 100).toFixed(1)}% of team` : 'N/A'}
          </Typography>
        </Paper>
        <Paper sx={{ p: 2, flex: 1, minWidth: 200 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Near Capacity (90%+)
          </Typography>
          <Typography variant="h5" fontWeight={600} color="warning.main">
            {nearCapacityCount}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {allEmployees.length > 0 ? `${((nearCapacityCount / allEmployees.length) * 100).toFixed(1)}% of team` : 'N/A'}
          </Typography>
        </Paper>
      </Box>

      {/* Warnings */}
      {overCapacityCount > 0 && (
        <Alert severity="error" sx={{ mb: 2 }} icon={<ErrorIcon />}>
          <Typography variant="body2" fontWeight={600}>
            {overCapacityCount} employee{overCapacityCount > 1 ? 's are' : ' is'} over capacity!
          </Typography>
          <Typography variant="body2">
            Consider redistributing work or adjusting timelines.
          </Typography>
        </Alert>
      )}

      {nearCapacityCount > 0 && overCapacityCount === 0 && (
        <Alert severity="warning" sx={{ mb: 2 }} icon={<WarningIcon />}>
          <Typography variant="body2" fontWeight={600}>
            {nearCapacityCount} employee{nearCapacityCount > 1 ? 's are' : ' is'} near capacity (90%+)
          </Typography>
          <Typography variant="body2">
            Monitor these employees closely and consider workload adjustments.
          </Typography>
        </Alert>
      )}

      {/* Capacity Table */}
      {capacityData.map((iterationData, idx) => (
        <TableContainer key={idx} component={Paper} sx={{ mb: 2 }}>
          <Box sx={{ p: 2, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
            <Typography variant="h6" fontWeight={600}>
              {iterationData.iteration
                ? `Iteration ${iterationData.iteration.iterationNumber} (ITR${iterationData.iteration.iterationNumber})`
                : 'Capacity Overview'}
            </Typography>
            {iterationData.iteration && (
              <Typography variant="body2">
                {format(parseISO(iterationData.iteration.startDate), 'MMM dd')} -{' '}
                {format(parseISO(iterationData.iteration.endDate), 'MMM dd, yyyy')}
              </Typography>
            )}
          </Box>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>Employee</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Available (h)</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Allocated (h)</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>Remaining (h)</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Utilization</TableCell>
                <TableCell align="center" sx={{ fontWeight: 600 }}>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {iterationData.employees?.map((emp) => {
                const status = getCapacityStatus(emp.utilizationPercentage || 0);
                return (
                  <TableRow
                    key={emp.employeeId}
                    sx={{
                      bgcolor: (emp.utilizationPercentage || 0) >= 100 ? 'error.light' : 'transparent',
                      '&:hover': {
                        bgcolor: (emp.utilizationPercentage || 0) >= 100 ? 'error.main' : 'action.hover',
                      },
                    }}
                  >
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {emp.employeeName}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        {emp.availableHours?.toFixed(1) || '0.0'}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight={600}>
                        {emp.allocatedHours?.toFixed(1) || '0.0'}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography
                        variant="body2"
                        color={emp.remainingHours < 0 ? 'error' : 'text.primary'}
                        fontWeight={emp.remainingHours < 0 ? 600 : 'normal'}
                      >
                        {emp.remainingHours?.toFixed(1) || '0.0'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <LinearProgress
                          variant="determinate"
                          value={Math.min(emp.utilizationPercentage || 0, 100)}
                          sx={{
                            flex: 1,
                            height: 8,
                            borderRadius: 1,
                            bgcolor: 'grey.200',
                            '& .MuiLinearProgress-bar': {
                              bgcolor: getCapacityColor(emp.utilizationPercentage || 0),
                            },
                          }}
                        />
                        <Typography
                          variant="body2"
                          sx={{
                            minWidth: 50,
                            textAlign: 'right',
                            fontWeight: 600,
                            color: getCapacityColor(emp.utilizationPercentage || 0),
                          }}
                        >
                          {(emp.utilizationPercentage || 0).toFixed(1)}%
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title={status.text}>
                        <Chip
                          icon={status.icon}
                          label={status.text}
                          size="small"
                          color={status.severity}
                          variant="outlined"
                        />
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      ))}
    </Box>
  );
}

export default CapacityHeatmap;

