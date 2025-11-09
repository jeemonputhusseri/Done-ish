import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Typography,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  CircularProgress,
  Alert,
  Checkbox,
  FormControlLabel,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { leavesAPI, holidaysAPI, employeesAPI } from '../services/api';
import { format } from 'date-fns';

function LeavesHolidaysPage() {
  const [tab, setTab] = useState(0);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [holidayDialogOpen, setHolidayDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);
  const [leaveFormData, setLeaveFormData] = useState({
    employeeId: '',
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
    type: 'vacation',
  });
  const [holidayFormData, setHolidayFormData] = useState({
    name: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    recurring: false,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [leavesRes, holidaysRes, employeesRes] = await Promise.all([
        leavesAPI.getAll(),
        holidaysAPI.getAll(),
        employeesAPI.getAll(),
      ]);
      setLeaves(leavesRes.data);
      setHolidays(holidaysRes.data);
      setEmployees(employeesRes.data);
    } catch (error) {
      setError('Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveOpen = (leave = null) => {
    if (leave) {
      setEditing(leave);
      setLeaveFormData({
        employeeId: leave.employeeId,
        startDate: leave.startDate,
        endDate: leave.endDate,
        type: leave.type,
      });
    } else {
      setEditing(null);
      setLeaveFormData({
        employeeId: '',
        startDate: format(new Date(), 'yyyy-MM-dd'),
        endDate: format(new Date(), 'yyyy-MM-dd'),
        type: 'vacation',
      });
    }
    setLeaveDialogOpen(true);
  };

  const handleHolidayOpen = (holiday = null) => {
    if (holiday) {
      setEditing(holiday);
      setHolidayFormData({
        name: holiday.name,
        date: holiday.date,
        recurring: holiday.recurring === 1,
      });
    } else {
      setEditing(null);
      setHolidayFormData({
        name: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        recurring: false,
      });
    }
    setHolidayDialogOpen(true);
  };

  const handleLeaveSubmit = async () => {
    try {
      setError(null);
      if (editing) {
        await leavesAPI.update(editing.id, leaveFormData);
      } else {
        await leavesAPI.create(leaveFormData);
      }
      setLeaveDialogOpen(false);
      fetchData();
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to save leave');
    }
  };

  const handleHolidaySubmit = async () => {
    try {
      setError(null);
      if (editing) {
        await holidaysAPI.update(editing.id, holidayFormData);
      } else {
        await holidaysAPI.create(holidayFormData);
      }
      setHolidayDialogOpen(false);
      fetchData();
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to save holiday');
    }
  };

  const handleDeleteLeave = async (id) => {
    if (window.confirm('Are you sure you want to delete this leave?')) {
      try {
        await leavesAPI.delete(id);
        fetchData();
      } catch (error) {
        setError('Failed to delete leave');
      }
    }
  };

  const handleDeleteHoliday = async (id) => {
    if (window.confirm('Are you sure you want to delete this holiday?')) {
      try {
        await holidaysAPI.delete(id);
        fetchData();
      } catch (error) {
        setError('Failed to delete holiday');
      }
    }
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
        Leaves & Holidays
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Tabs value={tab} onChange={(e, newValue) => setTab(newValue)} sx={{ mb: 3 }}>
        <Tab label="Leaves" />
        <Tab label="Holidays" />
      </Tabs>

      {tab === 0 && (
        <Box>
          <Box display="flex" justifyContent="flex-end" mb={2}>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleLeaveOpen()}>
              Add Leave
            </Button>
          </Box>
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Start Date</TableCell>
                  <TableCell>End Date</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {leaves.map((leave) => {
                  const employee = employees.find(e => e.id === leave.employeeId);
                  return (
                    <TableRow key={leave.id}>
                      <TableCell>{employee?.name || 'Unknown'}</TableCell>
                      <TableCell>{format(new Date(leave.startDate), 'MMM dd, yyyy')}</TableCell>
                      <TableCell>{format(new Date(leave.endDate), 'MMM dd, yyyy')}</TableCell>
                      <TableCell>{leave.type}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={() => handleLeaveOpen(leave)}>
                          <EditIcon />
                        </IconButton>
                        <IconButton size="small" onClick={() => handleDeleteLeave(leave.id)}>
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <Dialog open={leaveDialogOpen} onClose={() => setLeaveDialogOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>{editing ? 'Edit Leave' : 'Add Leave'}</DialogTitle>
            <DialogContent>
              <Box sx={{ pt: 2 }}>
                <FormControl fullWidth margin="normal">
                  <InputLabel>Employee</InputLabel>
                  <Select
                    value={leaveFormData.employeeId}
                    onChange={(e) => setLeaveFormData({ ...leaveFormData, employeeId: e.target.value })}
                    label="Employee"
                  >
                    {employees.map(emp => (
                      <MenuItem key={emp.id} value={emp.id}>{emp.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  fullWidth
                  label="Start Date"
                  type="date"
                  value={leaveFormData.startDate}
                  onChange={(e) => setLeaveFormData({ ...leaveFormData, startDate: e.target.value })}
                  margin="normal"
                  InputLabelProps={{ shrink: true }}
                  required
                />
                <TextField
                  fullWidth
                  label="End Date"
                  type="date"
                  value={leaveFormData.endDate}
                  onChange={(e) => setLeaveFormData({ ...leaveFormData, endDate: e.target.value })}
                  margin="normal"
                  InputLabelProps={{ shrink: true }}
                  required
                />
                <TextField
                  fullWidth
                  select
                  label="Type"
                  value={leaveFormData.type}
                  onChange={(e) => setLeaveFormData({ ...leaveFormData, type: e.target.value })}
                  margin="normal"
                >
                  <MenuItem value="vacation">Vacation</MenuItem>
                  <MenuItem value="sick">Sick Leave</MenuItem>
                  <MenuItem value="other">Other</MenuItem>
                </TextField>
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setLeaveDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleLeaveSubmit} variant="contained">
                {editing ? 'Update' : 'Create'}
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      )}

      {tab === 1 && (
        <Box>
          <Box display="flex" justifyContent="flex-end" mb={2}>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => handleHolidayOpen()}>
              Add Holiday
            </Button>
          </Box>
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Recurring</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {holidays.map((holiday) => (
                  <TableRow key={holiday.id}>
                    <TableCell>{holiday.name}</TableCell>
                    <TableCell>{format(new Date(holiday.date), 'MMM dd, yyyy')}</TableCell>
                    <TableCell>{holiday.recurring ? 'Yes' : 'No'}</TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={() => handleHolidayOpen(holiday)}>
                        <EditIcon />
                      </IconButton>
                      <IconButton size="small" onClick={() => handleDeleteHoliday(holiday.id)}>
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                  ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Dialog open={holidayDialogOpen} onClose={() => setHolidayDialogOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle>{editing ? 'Edit Holiday' : 'Add Holiday'}</DialogTitle>
            <DialogContent>
              <Box sx={{ pt: 2 }}>
                <TextField
                  fullWidth
                  label="Name"
                  value={holidayFormData.name}
                  onChange={(e) => setHolidayFormData({ ...holidayFormData, name: e.target.value })}
                  margin="normal"
                  required
                />
                <TextField
                  fullWidth
                  label="Date"
                  type="date"
                  value={holidayFormData.date}
                  onChange={(e) => setHolidayFormData({ ...holidayFormData, date: e.target.value })}
                  margin="normal"
                  InputLabelProps={{ shrink: true }}
                  required
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={holidayFormData.recurring}
                      onChange={(e) => setHolidayFormData({ ...holidayFormData, recurring: e.target.checked })}
                    />
                  }
                  label="Recurring annually"
                  sx={{ mt: 2 }}
                />
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setHolidayDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleHolidaySubmit} variant="contained">
                {editing ? 'Update' : 'Create'}
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      )}
    </Box>
  );
}

export default LeavesHolidaysPage;

