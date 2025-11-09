import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Paper,
  Grid,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { pisAPI, analyticsAPI } from '../services/api';

function AnalyticsPage() {
  const [pis, setPis] = useState([]);
  const [selectedPI, setSelectedPI] = useState(null);
  const [capacityData, setCapacityData] = useState([]);
  const [velocityData, setVelocityData] = useState([]);
  const [heatmapData, setHeatmapData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPIs();
  }, []);

  useEffect(() => {
    if (selectedPI) {
      fetchAnalytics();
    }
  }, [selectedPI]);

  const fetchPIs = async () => {
    try {
      const response = await pisAPI.getAll();
      setPis(response.data);
      if (response.data.length > 0) {
        setSelectedPI(response.data[0].id);
      }
    } catch (error) {
      console.error('Failed to fetch PIs:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const [capacityRes, velocityRes, heatmapRes] = await Promise.all([
        analyticsAPI.getPICapacity(selectedPI),
        analyticsAPI.getVelocity({ piId: selectedPI }),
        analyticsAPI.getHeatmap(selectedPI),
      ]);

      setCapacityData(capacityRes.data);
      setVelocityData(velocityRes.data);
      setHeatmapData(heatmapRes.data);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const getHeatmapColor = (utilization) => {
    if (utilization > 100) return '#ff4444';
    if (utilization > 80) return '#ffaa00';
    if (utilization > 50) return '#ffdd44';
    return '#44ff44';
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
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Analytics</Typography>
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
      </Box>

      {!selectedPI ? (
        <Alert severity="info">Please select a PI to view analytics</Alert>
      ) : (
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Velocity Trend
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={velocityData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="iterationNumber" label={{ value: 'ITR', position: 'insideBottom', offset: -5 }} />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="completedStories" stroke="#8884d8" name="Completed Stories" />
                  <Line type="monotone" dataKey="completedStoryPoints" stroke="#82ca9d" name="Story Points" />
                </LineChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Capacity Utilization by Iteration
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={capacityData.map(d => ({
                  iteration: `ITR${d.iteration.iterationNumber}`,
                  utilization: d.employees.reduce((sum, emp) => sum + (emp.utilizationPercentage || 0), 0) / d.employees.length,
                }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="iteration" />
                  <YAxis label={{ value: 'Utilization %', angle: -90, position: 'insideLeft' }} />
                  <Tooltip />
                  <Bar dataKey="utilization" fill="#8884d8" name="Average Utilization %">
                    {capacityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getHeatmapColor(entry.employees.reduce((sum, emp) => sum + (emp.utilizationPercentage || 0), 0) / entry.employees.length)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Resource Allocation Heatmap
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ padding: '8px', border: '1px solid #ddd' }}>Employee</th>
                      {Array.from(new Set(heatmapData.map(d => d.iterationNumber))).sort().map(iterNum => (
                        <th key={iterNum} style={{ padding: '8px', border: '1px solid #ddd' }}>
                          ITR{iterNum}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(heatmapData.map(d => d.employeeId))).map(empId => {
                      const emp = heatmapData.find(d => d.employeeId === empId);
                      return (
                        <tr key={empId}>
                          <td style={{ padding: '8px', border: '1px solid #ddd' }}>{emp.employeeName}</td>
                          {Array.from(new Set(heatmapData.map(d => d.iterationNumber))).sort().map(iterNum => {
                            const data = heatmapData.find(d => d.employeeId === empId && d.iterationNumber === iterNum);
                            return (
                              <td
                                key={iterNum}
                                style={{
                                  padding: '8px',
                                  border: '1px solid #ddd',
                                  backgroundColor: data ? getHeatmapColor(data.utilization) : '#fff',
                                  textAlign: 'center',
                                }}
                              >
                                {data ? `${data.utilization.toFixed(0)}%` : '-'}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Box>
            </Paper>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}

export default AnalyticsPage;

