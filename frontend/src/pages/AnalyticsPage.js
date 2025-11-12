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
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Resource Allocation Heatmap
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ padding: '6px 8px', border: '1px solid #ddd', fontSize: '0.875rem' }}>Employee</th>
                      {Array.from(new Set(heatmapData.map(d => d.iterationNumber))).sort().map(iterNum => {
                        const iterationData = heatmapData.filter(d => d.iterationNumber === iterNum);
                        const totalAvailableHours = iterationData.length > 0 
                          ? iterationData.reduce((sum, d) => sum + (d.availableHours || 0), 0)
                          : 0;
                        return (
                          <th key={iterNum} style={{ padding: '6px 8px', border: '1px solid #ddd', fontSize: '0.875rem' }}>
                            ITR{iterNum} <span style={{ fontSize: '0.7em', fontWeight: 'normal', color: '#666' }}>({totalAvailableHours.toFixed(0)}h)</span>
                          </th>
                        );
                      })}
                      <th style={{ padding: '6px 8px', border: '1px solid #ddd', fontWeight: 'bold', fontSize: '0.875rem' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(heatmapData.map(d => d.employeeId))).map(empId => {
                      const emp = heatmapData.find(d => d.employeeId === empId);
                      const employeeData = heatmapData.filter(d => d.employeeId === empId);
                      const totalUtilization = employeeData.reduce((sum, d) => sum + (d.utilization || 0), 0);
                      const totalHours = employeeData.reduce((sum, d) => sum + (d.allocatedHours || 0), 0);
                      const totalAvailableHours = employeeData.reduce((sum, d) => sum + (d.availableHours || 0), 0);
                      const avgUtilization = employeeData.length > 0 ? totalUtilization / employeeData.length : 0;
                      
                      return (
                        <tr key={empId}>
                          <td style={{ padding: '6px 8px', border: '1px solid #ddd', fontSize: '0.875rem', fontWeight: 'bold' }}>
                            {emp.employeeName} <span style={{ fontSize: '0.7em', color: '#666', fontWeight: 'normal' }}>({totalAvailableHours.toFixed(0)}h)</span>
                          </td>
                          {Array.from(new Set(heatmapData.map(d => d.iterationNumber))).sort().map(iterNum => {
                            const data = heatmapData.find(d => d.employeeId === empId && d.iterationNumber === iterNum);
                            return (
                              <td
                                key={iterNum}
                                style={{
                                  padding: '6px 8px',
                                  border: '1px solid #ddd',
                                  backgroundColor: data ? getHeatmapColor(data.utilization) : '#fff',
                                  textAlign: 'center',
                                  fontSize: '0.875rem',
                                }}
                              >
                                {data ? `${data.utilization.toFixed(0)}%` : '-'}
                              </td>
                            );
                          })}
                          <td
                            style={{
                              padding: '6px 8px',
                              border: '1px solid #ddd',
                              textAlign: 'center',
                              fontWeight: 'bold',
                              fontSize: '0.875rem',
                            }}
                          >
                            {avgUtilization.toFixed(0)}% ({totalHours.toFixed(0)}h)
                          </td>
                        </tr>
                      );
                    })}
                    {/* Total row */}
                    <tr style={{ backgroundColor: '#f5f5f5', fontWeight: 'bold' }}>
                      <td style={{ padding: '6px 8px', border: '1px solid #ddd', fontSize: '0.875rem' }}>
                        Total <span style={{ fontSize: '0.7em', fontWeight: 'normal', color: '#666' }}>
                          ({heatmapData.reduce((sum, d) => sum + (d.availableHours || 0), 0).toFixed(0)}h)
                        </span>
                      </td>
                      {Array.from(new Set(heatmapData.map(d => d.iterationNumber))).sort().map(iterNum => {
                        const iterationData = heatmapData.filter(d => d.iterationNumber === iterNum);
                        const totalUtilization = iterationData.reduce((sum, d) => sum + (d.utilization || 0), 0);
                        const totalHours = iterationData.reduce((sum, d) => sum + (d.allocatedHours || 0), 0);
                        const avgUtilization = iterationData.length > 0 ? totalUtilization / iterationData.length : 0;
                        
                        return (
                          <td
                            key={iterNum}
                            style={{
                              padding: '6px 8px',
                              border: '1px solid #ddd',
                              textAlign: 'center',
                              fontSize: '0.875rem',
                            }}
                          >
                            {avgUtilization.toFixed(0)}% ({totalHours.toFixed(0)}h)
                          </td>
                        );
                      })}
                      <td
                        style={{
                          padding: '6px 8px',
                          border: '1px solid #ddd',
                          textAlign: 'center',
                          fontSize: '0.875rem',
                        }}
                      >
                        {(() => {
                          const allData = heatmapData;
                          const totalUtilization = allData.reduce((sum, d) => sum + (d.utilization || 0), 0);
                          const totalHours = allData.reduce((sum, d) => sum + (d.allocatedHours || 0), 0);
                          const avgUtilization = allData.length > 0 ? totalUtilization / allData.length : 0;
                          return `${avgUtilization.toFixed(0)}% (${totalHours.toFixed(0)}h)`;
                        })()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </Box>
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
        </Grid>
      )}
    </Box>
  );
}

export default AnalyticsPage;

