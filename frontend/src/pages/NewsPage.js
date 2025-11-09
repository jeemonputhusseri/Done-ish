import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Chip,
  Avatar,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Divider,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Work as WorkIcon,
  TrendingUp as TrendingUpIcon,
} from '@mui/icons-material';
import { format, isAfter, differenceInDays, parseISO, startOfDay, isBefore } from 'date-fns';
import { storiesAPI, epicsAPI, pisAPI, iterationsAPI } from '../services/api';

function NewsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [recentCompletions, setRecentCompletions] = useState([]);
  const [newEpics, setNewEpics] = useState([]);
  const [currentPI, setCurrentPI] = useState(null);
  const [currentIteration, setCurrentIteration] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const today = startOfDay(new Date());

      // Fetch all data
      const [storiesRes, epicsRes, pisRes] = await Promise.all([
        storiesAPI.getAll({ status: 'completed' }),
        epicsAPI.getAll(),
        pisAPI.getAll(),
      ]);

      const completedStories = storiesRes.data || [];
      const epics = epicsRes.data || [];
      const pis = pisRes.data || [];

      // Find current/active PI
      const activePI = pis.find(pi => {
        const startDate = parseISO(pi.startDate);
        const endDate = parseISO(pi.endDate);
        return isAfter(today, startDate) && isBefore(today, endDate);
      }) || pis.sort((a, b) => new Date(b.startDate) - new Date(a.startDate))[0];

      setCurrentPI(activePI);

      // Get current iteration if PI exists
      if (activePI) {
        try {
          const iterationsRes = await iterationsAPI.getAll(activePI.id);
          const iterations = iterationsRes.data || [];
          const currentIter = iterations.find(iter => {
            const startDate = parseISO(iter.startDate);
            const endDate = parseISO(iter.endDate);
            return isAfter(today, startDate) && isBefore(today, endDate);
          }) || iterations.sort((a, b) => new Date(b.startDate) - new Date(a.startDate))[0];
          setCurrentIteration(currentIter);
        } catch (err) {
          console.error('Failed to fetch iterations:', err);
        }
      }

      // Get recently completed stories (last 7 days)
      const recentCompletionsList = completedStories
        .filter(story => {
          if (!story.endDate) return false;
          const completionDate = parseISO(story.endDate);
          return isAfter(today, completionDate) && differenceInDays(today, completionDate) <= 7;
        })
        .sort((a, b) => new Date(b.endDate) - new Date(a.endDate))
        .slice(0, 10);

      setRecentCompletions(recentCompletionsList);

      // Get recently created epics (last 14 days)
      const newEpicsList = epics
        .filter(epic => {
          if (!epic.createdAt) return false;
          const createdDate = parseISO(epic.createdAt);
          return isAfter(today, createdDate) && differenceInDays(today, createdDate) <= 14;
        })
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5);

      setNewEpics(newEpicsList);

    } catch (err) {
      console.error('Failed to fetch news data:', err);
      setError('Failed to load news');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box>
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
      </Box>
    );
  }

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" fontWeight={700}>
          News & Updates
        </Typography>
      </Box>

      <Grid container spacing={3}>
        {/* Recent Completions */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <CheckCircleIcon color="success" />
                <Typography variant="h6" fontWeight={600}>
                  Recently Completed Stories (Last 7 Days)
                </Typography>
              </Box>
              {recentCompletions.length > 0 ? (
                <List>
                  {recentCompletions.map((story, index) => (
                    <React.Fragment key={story.id}>
                      <ListItem>
                        <ListItemAvatar>
                          <Avatar sx={{ bgcolor: 'success.main' }}>
                            <CheckCircleIcon />
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={
                            <Typography variant="subtitle1" fontWeight={600}>
                              {story.name}
                            </Typography>
                          }
                          secondary={
                            <Typography variant="body2" color="text.secondary">
                              Completed on {format(parseISO(story.endDate), 'MMM dd, yyyy')}
                              {story.estimatedHours && ` • ${story.estimatedHours}h`}
                            </Typography>
                          }
                        />
                      </ListItem>
                      {index < recentCompletions.length - 1 && <Divider variant="inset" component="li" />}
                    </React.Fragment>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No stories completed in the last 7 days
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* New Epics */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <WorkIcon color="info" />
                <Typography variant="h6" fontWeight={600}>
                  New Epics (Last 14 Days)
                </Typography>
              </Box>
              {newEpics.length > 0 ? (
                <List>
                  {newEpics.map((epic, index) => (
                    <React.Fragment key={epic.id}>
                      <ListItem>
                        <ListItemAvatar>
                          <Avatar sx={{ bgcolor: 'info.main' }}>
                            <WorkIcon />
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={
                            <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                              <Typography variant="subtitle1" fontWeight={600}>
                                {epic.name}
                              </Typography>
                              {epic.priority && (
                                <Chip label={`P${epic.priority}`} size="small" color="primary" variant="outlined" />
                              )}
                            </Box>
                          }
                          secondary={
                            <Typography variant="body2" color="text.secondary">
                              Created on {format(parseISO(epic.createdAt), 'MMM dd, yyyy')}
                              {epic.description && ` • ${epic.description.substring(0, 50)}${epic.description.length > 50 ? '...' : ''}`}
                            </Typography>
                          }
                        />
                      </ListItem>
                      {index < newEpics.length - 1 && <Divider variant="inset" component="li" />}
                    </React.Fragment>
                  ))}
                </List>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No new epics created in the last 14 days
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Current PI & Iteration Status */}
        {currentPI && (
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={1} mb={2}>
                  <TrendingUpIcon color="primary" />
                  <Typography variant="h6" fontWeight={600}>
                    Current PI Status
                  </Typography>
                </Box>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <Box>
                      <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                        {currentPI.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {format(parseISO(currentPI.startDate), 'MMM dd, yyyy')} - {format(parseISO(currentPI.endDate), 'MMM dd, yyyy')}
                      </Typography>
                    </Box>
                  </Grid>
                  {currentIteration && (
                    <Grid item xs={12} md={6}>
                      <Box>
                        <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                          Current Iteration: ITR{currentIteration.iterationNumber}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {format(parseISO(currentIteration.startDate), 'MMM dd')} - {format(parseISO(currentIteration.endDate), 'MMM dd, yyyy')}
                        </Typography>
                        {currentIteration.goal && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            Goal: {currentIteration.goal}
                          </Typography>
                        )}
                      </Box>
                    </Grid>
                  )}
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </Box>
  );
}

export default NewsPage;

