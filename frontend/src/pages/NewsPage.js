import React, { useEffect, useState, useMemo } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  CardMedia,
  Grid,
  Chip,
  CircularProgress,
  Alert,
  Link,
  IconButton,
  Button,
} from '@mui/material';
import {
  Article as ArticleIcon,
  OpenInNew as OpenInNewIcon,
  Refresh as RefreshIcon,
  CalendarToday as CalendarIcon,
} from '@mui/icons-material';
import { format, parseISO } from 'date-fns';
import { newsAPI } from '../services/api';

function NewsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [news, setNews] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSources, setSelectedSources] = useState(new Set());

  useEffect(() => {
    fetchNews();
  }, []);

  const fetchNews = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await newsAPI.getAll();
      setNews(response.data || []);
    } catch (err) {
      console.error('Failed to fetch news:', err);
      setError('Failed to load news. Please try again later.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchNews();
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
  };

  // Filter news based on selected sources
  const filteredNews = useMemo(() => {
    if (selectedSources.size === 0) {
      return news;
    }
    return news.filter(item => selectedSources.has(item.source));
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
      default:
        return 'default';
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
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" fontWeight={700}>
          News & Updates
        </Typography>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={handleRefresh}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Source Filter Buttons */}
      {uniqueSources.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
            <Typography variant="body2" color="text.secondary" sx={{ mr: 1, fontWeight: 600 }}>
              Filter by source:
            </Typography>
            <Chip
              label="All"
              onClick={handleClearFilters}
              color={selectedSources.size === 0 ? 'primary' : 'default'}
              variant={selectedSources.size === 0 ? 'filled' : 'outlined'}
              sx={{
                cursor: 'pointer',
                fontWeight: selectedSources.size === 0 ? 600 : 500,
                '&:hover': {
                  backgroundColor: selectedSources.size === 0 ? 'primary.dark' : 'action.hover',
                },
              }}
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
                  sx={{
                    cursor: 'pointer',
                    fontWeight: isSelected ? 600 : 500,
                    '&:hover': {
                      opacity: 0.8,
                    },
                  }}
                />
              );
            })}
          </Box>
          {selectedSources.size > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Showing {filteredNews.length} of {news.length} articles
            </Typography>
          )}
        </Box>
      )}

      {filteredNews.length === 0 && !loading ? (
        <Card>
          <CardContent>
            <Typography variant="body1" color="text.secondary" align="center" sx={{ py: 4 }}>
              {selectedSources.size > 0
                ? 'No news found for the selected sources. Try selecting different sources.'
                : 'No news available at the moment. Try refreshing or check back later.'}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={3}>
          {filteredNews.map((item, index) => (
            <Grid item xs={12} md={6} key={index}>
              <Card
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.2s ease',
                  '&:hover': {
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                    transform: 'translateY(-2px)',
                  },
                }}
              >
                {item.imageUrl && (
                  <CardMedia
                    component="img"
                    height="200"
                    image={item.imageUrl}
                    alt={item.title}
                    sx={{
                      objectFit: 'cover',
                      backgroundColor: 'grey.200',
                    }}
                    onError={(e) => {
                      // Hide image if it fails to load
                      e.target.style.display = 'none';
                    }}
                  />
                )}
                <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: 2.5 }}>
                  <Box display="flex" alignItems="flex-start" justifyContent="space-between" mb={1.5}>
                    <Box display="flex" gap={1} flexWrap="wrap" alignItems="center">
                      <Chip
                        label={item.source}
                        size="small"
                        color={getSourceColor(item.source)}
                        sx={{ fontWeight: 600 }}
                      />
                      {item.category && (
                        <Chip
                          label={item.category}
                          size="small"
                          variant="outlined"
                          color={getCategoryColor(item.category)}
                        />
                      )}
                    </Box>
                    {item.isInternal && (
                      <Chip
                        icon={<CalendarIcon />}
                        label="Planning"
                        size="small"
                        color="primary"
                        variant="outlined"
                      />
                    )}
                  </Box>

                  <Typography
                    variant="h6"
                    fontWeight={600}
                    sx={{
                      mb: 1.5,
                      lineHeight: 1.4,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {item.title}
                  </Typography>

                  {item.description && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{
                        mb: 2,
                        flex: 1,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        lineHeight: 1.6,
                      }}
                    >
                      {item.description}
                    </Typography>
                  )}

                  <Box display="flex" justifyContent="space-between" alignItems="center" mt="auto">
                    <Box>
                      {item.publishedAt && (
                        <Typography variant="caption" color="text.secondary">
                          {format(parseISO(item.publishedAt), 'MMM dd, yyyy')}
                        </Typography>
                      )}
                      {item.author && (
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                          • {item.author}
                        </Typography>
                      )}
                    </Box>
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
                          '&:hover': {
                            textDecoration: 'underline',
                          },
                        }}
                      >
                        <Typography variant="caption" fontWeight={600}>
                          Read more
                        </Typography>
                        <OpenInNewIcon sx={{ fontSize: 14 }} />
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
