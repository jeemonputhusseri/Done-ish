import React, { useEffect, useState, useMemo } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Chip,
  CircularProgress,
  Alert,
  Link,
  Button,
  TextField,
  InputAdornment,
  Paper,
  Divider,
  List,
  ListItem,
  ListItemText,
  Collapse,
  IconButton,
  Autocomplete,
} from '@mui/material';
import {
  Article as ArticleIcon,
  OpenInNew as OpenInNewIcon,
  Refresh as RefreshIcon,
  CalendarToday as CalendarIcon,
  LocationOn as LocationIcon,
  Search as SearchIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Summarize as SummarizeIcon,
  FilterList as FilterListIcon,
} from '@mui/icons-material';
import { format, parseISO } from 'date-fns';
import { newsAPI, configAPI } from '../services/api';

function NewsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [news, setNews] = useState([]);
  const [briefing, setBriefing] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSources, setSelectedSources] = useState(new Set());
  const [locationFilter, setLocationFilter] = useState('');
  const [keywordFilter, setKeywordFilter] = useState('');
  const [newsTypeFilter, setNewsTypeFilter] = useState('all');
  const [locations, setLocations] = useState([]);
  const [briefingExpanded, setBriefingExpanded] = useState(true);
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  useEffect(() => {
    fetchNews();
    fetchBriefing();
    fetchLocations();
  }, []);

  useEffect(() => {
    // Refetch when filters change
    fetchNews();
  }, [locationFilter, keywordFilter, newsTypeFilter]);

  const fetchLocations = async () => {
    try {
      const response = await configAPI.getAll();
      setLocations(response.data.locations || []);
    } catch (err) {
      console.error('Failed to fetch locations:', err);
    }
  };

  const fetchNews = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (locationFilter) params.location = locationFilter;
      if (keywordFilter) params.keywords = keywordFilter;
      if (newsTypeFilter && newsTypeFilter !== 'all') params.newsType = newsTypeFilter;
      const response = await newsAPI.getAll(params);
      setNews(response.data || []);
    } catch (err) {
      console.error('Failed to fetch news:', err);
      setError('Failed to load news. Please try again later.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchBriefing = async () => {
    try {
      const response = await newsAPI.getBriefing();
      setBriefing(response.data);
    } catch (err) {
      console.error('Failed to fetch briefing:', err);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchNews(), fetchBriefing()]);
  };

  // Get unique sources from news
  const uniqueSources = useMemo(() => {
    const sources = new Set();
    news.forEach(item => {
      if (item.source) {
        sources.add(item.source);
      }
    });
    return Array.from(sources).sort();
  }, [news]);

  // Toggle source filter
  const handleSourceToggle = (source) => {
    setSelectedSources(prev => {
      const newSet = new Set(prev);
      if (newSet.has(source)) {
        newSet.delete(source);
      } else {
        newSet.add(source);
      }
      return newSet;
    });
  };

  // Clear all filters
  const handleClearFilters = () => {
    setSelectedSources(new Set());
    setLocationFilter('');
    setKeywordFilter('');
    setNewsTypeFilter('all');
  };

  // Filter news based on selected sources
  const filteredNews = useMemo(() => {
    let result = news;
    if (selectedSources.size > 0) {
      result = result.filter(item => selectedSources.has(item.source));
    }
    return result;
  }, [news, selectedSources]);

  const getSourceColor = (source) => {
    if (source?.includes('Internal Planning')) return 'primary';
    if (source?.includes('Dev.to')) return 'info';
    if (source?.includes('Hacker News')) return 'warning';
    if (source?.includes('NewsAPI')) return 'success';
    if (source?.includes('Reddit')) return 'error';
    if (source?.includes('Medium')) return 'secondary';
    if (source?.includes('TechCrunch')) return 'info';
    if (source?.includes('InfoQ')) return 'primary';
    return 'default';
  };

  const getCategoryColor = (category) => {
    switch (category) {
      case 'Planning':
        return 'primary';
      case 'Development':
        return 'info';
      case 'Technology':
        return 'secondary';
      case 'Security & Threats':
        return 'error';
      case 'Infrastructure & Outages':
        return 'warning';
      case 'Holidays & Events':
        return 'success';
      default:
        return 'default';
    }
  };

  if (loading && !briefing) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h4" fontWeight={700}>
          News & Updates
        </Typography>
        <Button
          variant="outlined"
          size="small"
          startIcon={<RefreshIcon />}
          onClick={handleRefresh}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Briefing Section */}
      {briefing && (
        <Card sx={{ mb: 3, bgcolor: 'primary.50', border: '1px solid', borderColor: 'primary.200' }}>
          <CardContent>
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
              <Box display="flex" alignItems="center" gap={1}>
                <SummarizeIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary.main">
                  Daily Briefing
                </Typography>
              </Box>
              <IconButton size="small" onClick={() => setBriefingExpanded(!briefingExpanded)}>
                {briefingExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              </IconButton>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {briefing.summary}
            </Typography>
            <Collapse in={briefingExpanded}>
              <Box>
                {Object.entries(briefing.byCategory || {}).map(([category, items]) => (
                  <Box key={category} sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
                      {category}
                    </Typography>
                    <List dense sx={{ py: 0 }}>
                      {items.map((item, idx) => (
                        <ListItem key={idx} sx={{ py: 0.5, px: 0 }}>
                          <ListItemText
                            primary={
                              <Link
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                sx={{ textDecoration: 'none', color: 'text.primary', fontWeight: 500 }}
                              >
                                {item.title}
                              </Link>
                            }
                            secondary={
                              <Box display="flex" gap={1} alignItems="center" mt={0.5}>
                                <Chip label={item.source} size="small" sx={{ height: 20, fontSize: '0.7rem' }} />
                                {item.publishedAt && (
                                  <Typography variant="caption" color="text.secondary">
                                    {format(parseISO(item.publishedAt), 'MMM dd')}
                                  </Typography>
                                )}
                              </Box>
                            }
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                ))}
              </Box>
            </Collapse>
          </CardContent>
        </Card>
      )}

      {/* Filters Section */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.5}>
          <Box display="flex" alignItems="center" gap={1}>
            <FilterListIcon fontSize="small" />
            <Typography variant="subtitle1" fontWeight={600}>
              Filters
            </Typography>
          </Box>
          <IconButton size="small" onClick={() => setFiltersExpanded(!filtersExpanded)}>
            {filtersExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
        </Box>
        <Collapse in={filtersExpanded}>
          <Box>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={6}>
                <Autocomplete
                  freeSolo
                  options={locations}
                  value={locationFilter}
                  onChange={(e, newValue) => setLocationFilter(newValue || '')}
                  onInputChange={(e, newInputValue) => setLocationFilter(newInputValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Filter by Location"
                      size="small"
                      InputProps={{
                        ...params.InputProps,
                        startAdornment: (
                          <>
                            <InputAdornment position="start">
                              <LocationIcon fontSize="small" />
                            </InputAdornment>
                            {params.InputProps.startAdornment}
                          </>
                        ),
                      }}
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Filter by Keywords"
                  size="small"
                  value={keywordFilter}
                  onChange={(e) => setKeywordFilter(e.target.value)}
                  placeholder="e.g., security, outage, holiday"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
            </Grid>

            {/* News Type Filter Chips */}
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
                News Type:
              </Typography>
              <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                {['all', 'public', 'international', 'local'].map((type) => {
                  const isSelected = newsTypeFilter === type;
                  const label = type.charAt(0).toUpperCase() + type.slice(1);
                  return (
                    <Chip
                      key={type}
                      label={label}
                      onClick={() => setNewsTypeFilter(type)}
                      color={isSelected ? 'primary' : 'default'}
                      variant={isSelected ? 'filled' : 'outlined'}
                      size="small"
                      sx={{ cursor: 'pointer' }}
                    />
                  );
                })}
              </Box>
            </Box>

            {/* Source Filter Chips */}
            {uniqueSources.length > 0 && (
              <Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
                  Filter by source:
                </Typography>
                <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                  <Chip
                    label="All"
                    onClick={() => setSelectedSources(new Set())}
                    color={selectedSources.size === 0 ? 'primary' : 'default'}
                    variant={selectedSources.size === 0 ? 'filled' : 'outlined'}
                    size="small"
                    sx={{ cursor: 'pointer' }}
                  />
                  {uniqueSources.map((source) => {
                    const isSelected = selectedSources.has(source);
                    return (
                      <Chip
                        key={source}
                        label={source}
                        onClick={() => handleSourceToggle(source)}
                        color={getSourceColor(source)}
                        variant={isSelected ? 'filled' : 'outlined'}
                        size="small"
                        sx={{ cursor: 'pointer' }}
                      />
                    );
                  })}
                </Box>
              </Box>
            )}

            {(locationFilter || keywordFilter || selectedSources.size > 0 || newsTypeFilter !== 'all') && (
              <Box mt={2}>
                <Button size="small" onClick={handleClearFilters}>
                  Clear All Filters
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ ml: 2 }}>
                  Showing {filteredNews.length} of {news.length} articles
                </Typography>
              </Box>
            )}
          </Box>
        </Collapse>
      </Paper>

      {/* Compact News Grid */}
      {filteredNews.length === 0 && !loading ? (
        <Card>
          <CardContent>
            <Typography variant="body1" color="text.secondary" align="center" sx={{ py: 4 }}>
              {selectedSources.size > 0 || locationFilter || keywordFilter || newsTypeFilter !== 'all'
                ? 'No news found for the selected filters. Try adjusting your filters.'
                : 'No news available at the moment. Try refreshing or check back later.'}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={2}>
          {filteredNews.map((item, index) => (
            <Grid item xs={12} sm={6} md={4} key={index}>
              <Card
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.2s ease',
                  '&:hover': {
                    boxShadow: 3,
                    transform: 'translateY(-2px)',
                  },
                }}
              >
                {item.imageUrl && (
                  <Box
                    component="img"
                    src={item.imageUrl}
                    alt={item.title}
                    sx={{
                      width: '100%',
                      height: 120,
                      objectFit: 'cover',
                      backgroundColor: 'grey.200',
                      display: 'block',
                    }}
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                )}
                <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: 1.5 }}>
                  <Box display="flex" gap={0.5} flexWrap="wrap" mb={1}>
                    <Chip
                      label={item.source}
                      size="small"
                      color={getSourceColor(item.source)}
                      sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                    />
                    {item.newsType && (
                      <Chip
                        label={item.newsType.charAt(0).toUpperCase() + item.newsType.slice(1)}
                        size="small"
                        variant="outlined"
                        color={item.newsType === 'local' ? 'success' : item.newsType === 'international' ? 'info' : 'default'}
                        sx={{ height: 20, fontSize: '0.7rem' }}
                      />
                    )}
                    {item.category && (
                      <Chip
                        label={item.category}
                        size="small"
                        variant="outlined"
                        color={getCategoryColor(item.category)}
                        sx={{ height: 20, fontSize: '0.7rem' }}
                      />
                    )}
                  </Box>

                  <Typography
                    variant="subtitle2"
                    fontWeight={600}
                    sx={{
                      mb: 1,
                      lineHeight: 1.3,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      fontSize: '0.875rem',
                    }}
                  >
                    {item.title}
                  </Typography>

                  {item.description && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        mb: 1.5,
                        flex: 1,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        lineHeight: 1.4,
                      }}
                    >
                      {item.description}
                    </Typography>
                  )}

                  <Box display="flex" justifyContent="space-between" alignItems="center" mt="auto">
                    <Typography variant="caption" color="text.secondary">
                      {item.publishedAt ? format(parseISO(item.publishedAt), 'MMM dd') : ''}
                    </Typography>
                    {item.url && (
                      <Link
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                          textDecoration: 'none',
                          color: 'primary.main',
                          fontSize: '0.75rem',
                          '&:hover': {
                            textDecoration: 'underline',
                          },
                        }}
                      >
                        Read
                        <OpenInNewIcon sx={{ fontSize: 12 }} />
                      </Link>
                    )}
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Box>
  );
}

export default NewsPage;
