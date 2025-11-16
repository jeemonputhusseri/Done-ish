const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../database/init');
const { parseISO, format, isAfter, isBefore, addDays, startOfDay, differenceInDays } = require('date-fns');
const logger = require('../utils/logger');

// Keywords for news that could impact planning, features, or team availability
// This is a general list - users can add specific keywords via stories/epics
const RELEVANT_KEYWORDS = [
  // Holidays & Public Events
  'public holiday',
  'national holiday',
  'government holiday',
  'bank holiday',
  'festival',
  'celebration',
  'observance',
  
  // Disasters & Emergencies
  'natural disaster',
  'earthquake',
  'flood',
  'hurricane',
  'typhoon',
  'cyclone',
  'wildfire',
  'pandemic',
  'outbreak',
  'emergency',
  'evacuation',
  'alert',
  'warning',
  
  // Security & Cyber
  'security breach',
  'data breach',
  'cyber attack',
  'vulnerability',
  'zero-day',
  
  // Service Disruptions
  'outage',
  'downtime',
  'service disruption',
  'cloud outage',
  
  // Technology Changes
  'API change',
  'deprecation',
  'breaking change',
  'major update',
  'release',
  'launch',
  
  // Industry & Business
  'layoff',
  'hiring freeze',
  'acquisition',
  'merger',
  'partnership',
  'regulation',
  'compliance',
  'GDPR',
  'privacy law',
  'economic',
  'market',
  'trade',
  'tariff',
  
  // Infrastructure & Services
  'AWS',
  'Azure',
  'Google Cloud',
  'GitHub',
  'GitLab',
  'npm',
  'package',
  'dependency',
  
  // Work & Leave Related
  'remote work',
  'work from home',
  'office closure',
  'strike',
  'labor',
  'union',
  
  // General Business & Economy
  'business news',
  'economic news',
  'market news',
  'industry news',
];

// Helper function to get locations from config
function getLocationsFromConfig(db) {
  return new Promise((resolve) => {
    if (!db) {
      resolve([]);
      return;
    }
    
    db.get("SELECT value FROM config WHERE key = ?", ['locations'], (err, row) => {
      if (err) {
        logger.error('Error fetching locations from config:', err);
        resolve([]);
        return;
      }
      
      if (!row || !row.value) {
        resolve([]);
        return;
      }
      
      try {
        const locations = JSON.parse(row.value);
        resolve(Array.isArray(locations) ? locations : []);
      } catch (e) {
        logger.error('Error parsing locations from config:', e);
        resolve([]);
      }
    });
  });
}

// Get keywords from stories and epics for news search
async function getKeywordsFromStoriesAndEpics(db) {
  return new Promise((resolve) => {
    if (!db) {
      resolve([]);
      return;
    }
    
    const keywords = new Set();
    
    // Get keywords from stories
    db.all("SELECT keywords FROM stories WHERE keywords IS NOT NULL AND keywords != ''", [], (err, stories) => {
      if (!err && stories) {
        stories.forEach(story => {
          if (story.keywords) {
            // Split by comma, semicolon, or newline
            const storyKeywords = story.keywords.split(/[,;\n]/).map(k => k.trim()).filter(k => k.length > 0);
            storyKeywords.forEach(k => keywords.add(k.toLowerCase()));
          }
        });
      }
      
      // Get keywords from epics
      db.all("SELECT keywords FROM epics WHERE keywords IS NOT NULL AND keywords != ''", [], (epicErr, epics) => {
        if (!epicErr && epics) {
          epics.forEach(epic => {
            if (epic.keywords) {
              const epicKeywords = epic.keywords.split(/[,;\n]/).map(k => k.trim()).filter(k => k.length > 0);
              epicKeywords.forEach(k => keywords.add(k.toLowerCase()));
            }
          });
        }
        
        const keywordArray = Array.from(keywords);
        logger.info(`Found ${keywordArray.length} unique keywords from stories/epics:`, keywordArray.slice(0, 10));
        resolve(keywordArray);
      });
    });
  });
}

// News sources configuration
const NEWS_SOURCES = [
  {
    name: 'NewsAPI',
    enabled: process.env.NEWS_API_KEY ? true : false,
    fetch: async (locations = [], keywords = [], userKeywords = [], newsType = 'all') => {
      if (!process.env.NEWS_API_KEY) return [];
      
      try {
        const allArticles = [];
        
        // Public News - General interest news from top headlines
        if (newsType === 'all' || newsType === 'public') {
          try {
            const headlinesResponse = await axios.get('https://newsapi.org/v2/top-headlines', {
              params: {
                language: 'en',
                pageSize: 20,
                apiKey: process.env.NEWS_API_KEY,
              },
              timeout: 5000,
            });
            
            if (headlinesResponse.data && headlinesResponse.data.articles) {
              allArticles.push(...headlinesResponse.data.articles.map(article => ({
                title: article.title,
                description: article.description,
                url: article.url,
                publishedAt: article.publishedAt,
                source: 'NewsAPI',
                author: article.author || article.source?.name || 'Unknown',
                imageUrl: article.urlToImage || article.image || null,
                category: getNewsCategory(article.title + ' ' + (article.description || '')),
                relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || ''), userKeywords),
                newsType: 'public',
              })));
            }
          } catch (err) {
            logger.error('Error fetching public headlines:', err.message);
          }
        }
        
        // International News - News from around the world
        if (newsType === 'all' || newsType === 'international') {
          try {
            const intlResponse = await axios.get('https://newsapi.org/v2/top-headlines', {
              params: {
                language: 'en',
                country: 'us', // Use US as base, but will get international coverage
                pageSize: 15,
                apiKey: process.env.NEWS_API_KEY,
              },
              timeout: 5000,
            });
            
            if (intlResponse.data && intlResponse.data.articles) {
              // Filter for international topics (not US-specific)
              const intlArticles = intlResponse.data.articles
                .filter(article => {
                  const text = `${article.title} ${article.description || ''}`.toLowerCase();
                  // Exclude US-specific news, include global topics
                  return !text.includes('united states') && !text.includes('u.s.') && 
                         (text.includes('international') || text.includes('global') || 
                          text.includes('world') || text.includes('europe') || 
                          text.includes('asia') || text.includes('africa') ||
                          text.includes('middle east') || text.includes('latin america'));
                })
                .map(article => ({
                  title: article.title,
                  description: article.description,
                  url: article.url,
                  publishedAt: article.publishedAt,
                  source: 'NewsAPI',
                  author: article.author || article.source?.name || 'Unknown',
                  imageUrl: article.urlToImage || article.image || null,
                  category: getNewsCategory(article.title + ' ' + (article.description || '')),
                  relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || ''), userKeywords),
                  newsType: 'international',
                }));
              allArticles.push(...intlArticles);
            }
          } catch (err) {
            logger.error('Error fetching international news:', err.message);
          }
        }
        
        // Local News - Location-specific news
        if (newsType === 'all' || newsType === 'local') {
          const localQueries = [];
          
          // Add location-specific queries if locations are configured
          if (locations && locations.length > 0) {
            locations.forEach(location => {
              localQueries.push(`${location} news`);
              localQueries.push(`${location} business`);
              localQueries.push(`${location} economy`);
              localQueries.push(`${location} technology`);
              localQueries.push(`${location} holiday`);
              localQueries.push(`${location} disaster`);
              localQueries.push(`${location} outage`);
            });
          } else {
            // If no locations configured, use general local news queries
            localQueries.push('local news', 'community news', 'regional news');
          }
          
          // Add keyword-specific queries for local news (limit to top 5 to avoid too many API calls)
          if (keywords && keywords.length > 0) {
            const topKeywords = keywords.slice(0, 5);
            topKeywords.forEach(keyword => {
              if (keyword.length > 2) {
                localQueries.push(keyword);
              }
            });
          }
          
          for (const query of localQueries) {
            try {
              const response = await axios.get('https://newsapi.org/v2/everything', {
                params: {
                  q: query,
                  language: 'en',
                  sortBy: 'publishedAt',
                  pageSize: 5,
                  apiKey: process.env.NEWS_API_KEY,
                },
                timeout: 5000,
              });
              
              if (response.data && response.data.articles) {
                allArticles.push(...response.data.articles.map(article => ({
                  title: article.title,
                  description: article.description,
                  url: article.url,
                  publishedAt: article.publishedAt,
                  source: 'NewsAPI',
                  author: article.author || article.source?.name || 'Unknown',
                  imageUrl: article.urlToImage || article.image || null,
                  category: getNewsCategory(article.title + ' ' + (article.description || '')),
                  relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || ''), userKeywords),
                  newsType: 'local',
                })));
              }
            } catch (err) {
              logger.error(`Error fetching NewsAPI for local query "${query}":`, err.message);
            }
          }
        }
        
        // General news queries (for all types)
        if (newsType === 'all') {
          const generalQueries = [
            'business news',
            'economic news',
            'industry news',
          ];
          
          for (const query of generalQueries) {
            try {
              const response = await axios.get('https://newsapi.org/v2/everything', {
                params: {
                  q: query,
                  language: 'en',
                  sortBy: 'publishedAt',
                  pageSize: 5,
                  apiKey: process.env.NEWS_API_KEY,
                },
                timeout: 5000,
              });
              
              if (response.data && response.data.articles) {
                allArticles.push(...response.data.articles.map(article => ({
                  title: article.title,
                  description: article.description,
                  url: article.url,
                  publishedAt: article.publishedAt,
                  source: 'NewsAPI',
                  author: article.author || article.source?.name || 'Unknown',
                  imageUrl: article.urlToImage || article.image || null,
                  category: getNewsCategory(article.title + ' ' + (article.description || '')),
                  relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || ''), userKeywords),
                  newsType: article.title.toLowerCase().includes('local') || 
                           (locations.length > 0 && locations.some(loc => 
                             article.title.toLowerCase().includes(loc.toLowerCase()) ||
                             (article.description || '').toLowerCase().includes(loc.toLowerCase())
                           )) ? 'local' : 'public',
                })));
              }
            } catch (err) {
              logger.error(`Error fetching NewsAPI for query "${query}":`, err.message);
            }
          }
        }
        
        return allArticles;
      } catch (error) {
        logger.error('Error fetching from NewsAPI:', error.message);
        return [];
      }
    },
  },
  {
    name: 'Dev.to',
    enabled: true,
    fetch: async () => {
      try {
        const response = await axios.get('https://dev.to/api/articles', {
          params: {
            per_page: 50,
          },
          timeout: 10000,
        });
        
        if (response.data && Array.isArray(response.data)) {
          // Filter articles from last 14 days and relevant keywords (less restrictive)
          const fourteenDaysAgo = new Date();
          fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
          
          const filtered = response.data
            .filter(article => {
              if (!article.title) return false;
              
              // Check if published in last 14 days (more lenient)
              if (article.published_at) {
                const publishedDate = new Date(article.published_at);
                if (publishedDate < fourteenDaysAgo) return false;
              }
              
              // Check for relevant keywords (less strict - just check title and tags)
              // Ensure tags is always an array
              const tagsArray = Array.isArray(article.tags) ? article.tags : 
                               (typeof article.tags === 'string' ? [article.tags] : 
                               (article.tags ? [String(article.tags)] : []));
              const tagsText = tagsArray.join(' ');
              const text = (article.title + ' ' + (article.description || '') + ' ' + tagsText).toLowerCase();
              // For Dev.to, be more lenient - include tech news even if not exact keyword match
              // But prioritize articles with relevant keywords
              return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase())) ||
                     (text.includes('tech') || text.includes('security') || text.includes('outage') || text.includes('update'));
            });
          
          return filtered.map(article => ({
            title: article.title || 'Untitled',
            description: article.description || '',
            url: article.url || `https://dev.to${article.path || ''}`,
            publishedAt: article.published_at || new Date().toISOString(),
            source: 'Dev.to',
            author: article.user?.name || 'Unknown',
            imageUrl: article.cover_image || article.social_image,
            category: getNewsCategory(article.title + ' ' + (article.description || '')),
            relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || '')),
          }));
        }
        return [];
      } catch (error) {
        logger.error('Error fetching from Dev.to:', error.message);
        if (error.response) {
          logger.error('Dev.to API response status:', error.response.status);
        }
        return [];
      }
    },
  },
  {
    name: 'Hacker News',
    enabled: true,
    fetch: async () => {
      try {
        // Get top stories
        const topStoriesResponse = await axios.get('https://hacker-news.firebaseio.com/v0/topstories.json', {
          timeout: 8000,
        });
        
        const topStoryIds = topStoriesResponse.data.slice(0, 50);
        const storyPromises = topStoryIds.map(id =>
          axios.get(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { timeout: 5000 })
            .catch(() => null)
        );
        
        const stories = await Promise.all(storyPromises);
        const validStories = stories.filter(s => s && s.data);
        
        // Filter for news that could impact planning/features
        return validStories
          .map(response => response.data)
          .filter(story => {
            if (!story.title) return false;
            const text = (story.title + ' ' + (story.text || '')).toLowerCase();
            // Include tech news, security, outages, etc.
            return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase())) ||
                   text.includes('outage') || text.includes('breach') || text.includes('vulnerability') ||
                   text.includes('deprecat') || text.includes('breaking change') || text.includes('API');
          })
          .map(story => ({
            title: story.title,
            description: story.text ? story.text.substring(0, 200) : '',
            url: story.url || `https://news.ycombinator.com/item?id=${story.id}`,
            publishedAt: new Date(story.time * 1000).toISOString(),
            source: 'Hacker News',
            author: story.by || 'Unknown',
            imageUrl: null, // Hacker News doesn't provide images
            category: getNewsCategory(story.title + ' ' + (story.text || '')),
            relevanceScore: calculateRelevanceScore(story.title + ' ' + (story.text || '')),
          }));
      } catch (error) {
        logger.error('Error fetching from Hacker News:', error.message);
        return [];
      }
    },
  },
  {
    name: 'Reddit - Tech & News',
    enabled: true,
    fetch: async () => {
      try {
        // Focus on news subreddits that could impact planning
        // Reduced to fewer subreddits and added delays to avoid rate limiting
        const subreddits = ['technology', 'programming', 'sysadmin'];
        const allPosts = [];
        
        for (let i = 0; i < subreddits.length; i++) {
          const subreddit = subreddits[i];
          
          // Add delay between requests to avoid rate limiting
          if (i > 0) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
          
          try {
            const response = await axios.get(`https://www.reddit.com/r/${subreddit}/hot.json`, {
              params: { limit: 5 },
              timeout: 5000,
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              },
            });
            
            if (response.data && response.data.data && response.data.data.children) {
              const posts = response.data.data.children
                .map(child => child.data)
                .filter(post => {
                  if (!post.title) return false;
                  const text = (post.title + ' ' + (post.selftext || '')).toLowerCase();
                  // Include news about outages, security, updates, etc.
                  return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase())) ||
                         text.includes('outage') || text.includes('breach') || text.includes('deprecat') ||
                         text.includes('breaking') || text.includes('vulnerability') || text.includes('security');
                })
                .map(post => ({
                  title: post.title,
                  description: post.selftext ? post.selftext.substring(0, 200).replace(/[^\w\s]/g, '') : '',
                  url: `https://www.reddit.com${post.permalink}`,
                  publishedAt: new Date(post.created_utc * 1000).toISOString(),
                  source: `Reddit - r/${subreddit}`,
                  author: post.author || 'Unknown',
                  imageUrl: post.preview?.images?.[0]?.source?.url ? 
                           post.preview.images[0].source.url.replace(/&amp;/g, '&') : 
                           (post.thumbnail && post.thumbnail !== 'self' && post.thumbnail !== 'default' ? post.thumbnail : null),
                  category: getNewsCategory(post.title + ' ' + (post.selftext || '')),
                  relevanceScore: calculateRelevanceScore(post.title + ' ' + (post.selftext || '')),
                  newsType: 'public',
                }));
              
              allPosts.push(...posts);
            }
          } catch (subErr) {
            // Only log non-429 errors (429 is rate limiting)
            if (subErr.response?.status !== 429) {
              logger.error(`Error fetching from r/${subreddit}:`, subErr.message);
            }
            // Continue to next subreddit even if one fails
          }
        }
        
        return allPosts;
      } catch (error) {
        // Only log non-429 errors
        if (error.response?.status !== 429) {
          logger.error('Error fetching from Reddit:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'Medium RSS - Project Management',
    enabled: true,
    fetch: async () => {
      try {
        // Medium RSS feeds for relevant topics
        const rssFeeds = [
          'https://medium.com/feed/tag/project-management',
          'https://medium.com/feed/tag/agile',
          'https://medium.com/feed/tag/scrum',
        ];
        
        const allArticles = [];
        
        for (const feedUrl of rssFeeds) {
          try {
            // Try without api_key first, as the public API might have changed
            let response;
            try {
              response = await axios.get(`https://api.rss2json.com/v1/api.json`, {
                params: {
                  rss_url: feedUrl,
                  count: 15,
                },
                timeout: 10000,
              });
            } catch (noKeyError) {
              // If that fails, try with api_key
              if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
                response = await axios.get(`https://api.rss2json.com/v1/api.json`, {
                  params: {
                    rss_url: feedUrl,
                    api_key: 'public',
                    count: 15,
                  },
                  timeout: 10000,
                });
              } else {
                throw noKeyError;
              }
            }
            
            if (response.data && response.data.items && Array.isArray(response.data.items)) {
              // Less strict filtering - just check title
              const articles = response.data.items
                .filter(item => {
                  if (!item.title) return false;
                  const text = item.title.toLowerCase();
                  return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase()));
                })
                .map(item => {
                  // Extract image from Medium description (usually in img tags)
                  let imageUrl = null;
                  if (item.description) {
                    const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                    if (imgMatch && imgMatch[1]) {
                      imageUrl = imgMatch[1];
                    }
                  }
                  return {
                    title: item.title || 'Untitled',
                    description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                    url: item.link || '',
                    publishedAt: item.pubDate || new Date().toISOString(),
                    source: 'Medium',
                    author: item.author || 'Unknown',
                    imageUrl: imageUrl || item.thumbnail || null,
                    category: getNewsCategory(item.title + ' ' + (item.description || '')),
                    relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                  };
                });
              
              allArticles.push(...articles);
            } else {
              // Silently skip invalid responses
            }
          } catch (feedErr) {
            // Only log non-422 errors (422 is expected for RSS API issues)
            if (feedErr.response?.status !== 422) {
              logger.error(`Error fetching RSS feed ${feedUrl}:`, feedErr.message);
            }
          }
        }
        
        return allArticles;
      } catch (error) {
        logger.error('Error fetching from Medium RSS:', error.message);
        return [];
      }
    },
  },
  {
    name: 'TechCrunch RSS',
    enabled: true,
    fetch: async () => {
      try {
        // Try without api_key first
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'https://techcrunch.com/tag/project-management/feed/',
              count: 20,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          // If that fails, try with api_key
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'https://techcrunch.com/tag/project-management/feed/',
                api_key: 'public',
                count: 20,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          // Less strict filtering
          return response.data.items
            .filter(item => {
              if (!item.title) return false;
              const text = item.title.toLowerCase();
              return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase()));
            })
            .map(item => {
              // Extract image from TechCrunch description
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'TechCrunch',
                author: item.author || 'TechCrunch',
                imageUrl: imageUrl || item.thumbnail || item.enclosure?.url || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
              };
            });
        } else {
          // Silently skip invalid responses
        }
        return [];
      } catch (error) {
        // Only log non-422 errors (422 is expected for RSS API issues)
        if (error.response?.status !== 422) {
          logger.error('Error fetching from TechCrunch RSS:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'InfoQ RSS',
    enabled: true,
    fetch: async () => {
      try {
        // Try without api_key first
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'https://www.infoq.com/feed',
              count: 30,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          // If that fails, try with api_key
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'https://www.infoq.com/feed',
                api_key: 'public',
                count: 30,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          // Less strict filtering
          return response.data.items
            .filter(item => {
              if (!item.title) return false;
              const text = item.title.toLowerCase();
              return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase()));
            })
            .map(item => {
              // Extract image from InfoQ description
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'InfoQ',
                author: item.author || 'InfoQ',
                imageUrl: imageUrl || item.thumbnail || item.enclosure?.url || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
              };
            });
        } else {
          // Silently skip invalid responses
        }
        return [];
      } catch (error) {
        // Only log non-422 errors (422 is expected for RSS API issues)
        if (error.response?.status !== 422) {
          logger.error('Error fetching from InfoQ RSS:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'BBC News RSS',
    enabled: true,
    fetch: async () => {
      try {
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'https://feeds.bbci.co.uk/news/rss.xml',
              count: 20,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'https://feeds.bbci.co.uk/news/rss.xml',
                api_key: 'public',
                count: 20,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          return response.data.items
            .filter(item => item && item.title)
            .map(item => {
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'BBC News',
                author: 'BBC',
                imageUrl: imageUrl || item.thumbnail || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                newsType: 'public',
              };
            });
        }
        return [];
      } catch (error) {
        if (error.response?.status !== 422) {
          logger.error('Error fetching from BBC News RSS:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'Reuters RSS',
    enabled: true,
    fetch: async () => {
      try {
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'https://www.reuters.com/rssFeed/worldNews',
              count: 20,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'https://www.reuters.com/rssFeed/worldNews',
                api_key: 'public',
                count: 20,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          return response.data.items
            .filter(item => item && item.title)
            .map(item => {
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'Reuters',
                author: 'Reuters',
                imageUrl: imageUrl || item.thumbnail || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                newsType: 'international',
              };
            });
        }
        return [];
      } catch (error) {
        if (error.response?.status !== 422) {
          logger.error('Error fetching from Reuters RSS:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'The Guardian RSS',
    enabled: true,
    fetch: async () => {
      try {
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'https://www.theguardian.com/world/rss',
              count: 20,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'https://www.theguardian.com/world/rss',
                api_key: 'public',
                count: 20,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          return response.data.items
            .filter(item => item && item.title)
            .map(item => {
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'The Guardian',
                author: 'The Guardian',
                imageUrl: imageUrl || item.thumbnail || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                newsType: 'public',
              };
            });
        }
        return [];
      } catch (error) {
        if (error.response?.status !== 422) {
          logger.error('Error fetching from The Guardian RSS:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'CNN RSS',
    enabled: true,
    fetch: async () => {
      try {
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'http://rss.cnn.com/rss/edition.rss',
              count: 20,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'http://rss.cnn.com/rss/edition.rss',
                api_key: 'public',
                count: 20,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          return response.data.items
            .filter(item => item && item.title)
            .map(item => {
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'CNN',
                author: 'CNN',
                imageUrl: imageUrl || item.thumbnail || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                newsType: 'public',
              };
            });
        }
        return [];
      } catch (error) {
        if (error.response?.status !== 422) {
          logger.error('Error fetching from CNN RSS:', error.message);
        }
        return [];
      }
    },
  },
  {
    name: 'AP News RSS',
    enabled: true,
    fetch: async () => {
      try {
        let response;
        try {
          response = await axios.get('https://api.rss2json.com/v1/api.json', {
            params: {
              rss_url: 'https://apnews.com/apf-topnews',
              count: 20,
            },
            timeout: 10000,
          });
        } catch (noKeyError) {
          if (noKeyError.response?.status === 422 || noKeyError.response?.status === 401) {
            response = await axios.get('https://api.rss2json.com/v1/api.json', {
              params: {
                rss_url: 'https://apnews.com/apf-topnews',
                api_key: 'public',
                count: 20,
              },
              timeout: 10000,
            });
          } else {
            throw noKeyError;
          }
        }
        
        if (response.data && response.data.items && Array.isArray(response.data.items)) {
          return response.data.items
            .filter(item => item && item.title)
            .map(item => {
              let imageUrl = null;
              if (item.description) {
                const imgMatch = item.description.match(/<img[^>]+src="([^"]+)"/i);
                if (imgMatch && imgMatch[1]) {
                  imageUrl = imgMatch[1];
                }
              }
              return {
                title: item.title || 'Untitled',
                description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                url: item.link || '',
                publishedAt: item.pubDate || new Date().toISOString(),
                source: 'AP News',
                author: 'Associated Press',
                imageUrl: imageUrl || item.thumbnail || null,
                category: getNewsCategory(item.title + ' ' + (item.description || '')),
                relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                newsType: 'public',
              };
            });
        }
        return [];
      } catch (error) {
        if (error.response?.status !== 422) {
          logger.error('Error fetching from AP News RSS:', error.message);
        }
        return [];
      }
    },
  },
];

// Calculate relevance score based on keywords
// Higher scores for items that match user-defined keywords from stories/epics
function calculateRelevanceScore(text, userKeywords = []) {
  if (!text) return 0;
  
  const lowerText = text.toLowerCase();
  let score = 0;
  
  // User-defined keywords from stories/epics get highest priority
  userKeywords.forEach(keyword => {
    const keywordLower = keyword.toLowerCase();
    if (lowerText.includes(keywordLower)) {
      score += 10; // High priority for user-defined keywords
    }
  });
  
  // Then check against default relevant keywords
  RELEVANT_KEYWORDS.forEach(keyword => {
    const keywordLower = keyword.toLowerCase();
    if (lowerText.includes(keywordLower)) {
      // Higher score for critical impact keywords
      if (keywordLower.includes('disaster') || keywordLower.includes('emergency') || keywordLower.includes('outage') || 
          keywordLower.includes('breach') || keywordLower.includes('attack') || keywordLower.includes('vulnerability')) {
        score += 5; // Critical - high impact
      } else if (keywordLower.includes('holiday') || keywordLower.includes('strike') || keywordLower.includes('closure')) {
        score += 4; // High impact on availability
      } else if (keywordLower.includes('deprecat') || keywordLower.includes('breaking change') || keywordLower.includes('API')) {
        score += 4; // High impact on features
      } else if (keywordLower.includes('security') || keywordLower.includes('compliance') || keywordLower.includes('regulation')) {
        score += 3; // Medium-high impact
      } else {
        score += 1; // General relevance
      }
    }
  });
  
  return score;
}

// Categorize news based on content
function getNewsCategory(text) {
  if (!text) return 'General';
  
  const lowerText = text.toLowerCase();
  
  if (lowerText.includes('holiday') || lowerText.includes('festival') || lowerText.includes('celebration')) {
    return 'Holidays & Events';
  }
  if (lowerText.includes('disaster') || lowerText.includes('earthquake') || lowerText.includes('flood') || 
      lowerText.includes('hurricane') || lowerText.includes('pandemic') || lowerText.includes('emergency')) {
    return 'Disasters & Emergencies';
  }
  if (lowerText.includes('breach') || lowerText.includes('attack') || lowerText.includes('vulnerability') || 
      lowerText.includes('security') || lowerText.includes('cyber')) {
    return 'Security & Threats';
  }
  if (lowerText.includes('outage') || lowerText.includes('downtime') || lowerText.includes('disruption') || 
      lowerText.includes('AWS') || lowerText.includes('Azure') || lowerText.includes('cloud')) {
    return 'Infrastructure & Outages';
  }
  if (lowerText.includes('deprecat') || lowerText.includes('breaking change') || lowerText.includes('API') || 
      lowerText.includes('update') || lowerText.includes('release')) {
    return 'Tech Updates & Changes';
  }
  if (lowerText.includes('layoff') || lowerText.includes('hiring') || lowerText.includes('acquisition') || 
      lowerText.includes('merger') || lowerText.includes('regulation')) {
    return 'Business & Industry';
  }
  if (lowerText.includes('remote') || lowerText.includes('work from home') || lowerText.includes('office closure') || 
      lowerText.includes('strike') || lowerText.includes('labor')) {
    return 'Work & Availability';
  }
  
  return 'Technology';
}

// Get planning-related news from internal data
async function getPlanningNews(db) {
  try {
    if (!db) {
      logger.error('Database not available for planning news');
      return [];
    }
    
    const today = startOfDay(new Date());
    
    // Get upcoming planning events (iterations starting soon)
    return new Promise((resolve, reject) => {
      try {
        db.all(
          `SELECT i.*, p.name as piName 
           FROM iterations i
           JOIN pis p ON i.piId = p.id
           WHERE date(i.startDate) >= date('now') 
           AND date(i.startDate) <= date('now', '+7 days')
           ORDER BY i.startDate ASC
           LIMIT 5`,
          [],
          (err, iterations) => {
            if (err) {
              logger.error('Database error in getPlanningNews:', err);
              resolve([]); // Return empty array instead of rejecting
              return;
            }
            
            try {
              const planningNews = (iterations || []).map(iter => {
                if (!iter.startDate) return null;
                
                try {
                  const startDate = parseISO(iter.startDate);
                  const daysUntil = differenceInDays(startDate, today);
                  return {
                    title: `Iteration ITR${iter.iterationNumber} Starting ${daysUntil === 0 ? 'Today' : daysUntil === 1 ? 'Tomorrow' : `in ${daysUntil} days`}`,
                    description: `Iteration ${iter.iterationNumber} of ${iter.piName || 'PI'} starts on ${format(startDate, 'MMM dd, yyyy')}. ${iter.goal ? `Goal: ${iter.goal}` : ''}`,
                    url: null,
                    publishedAt: iter.startDate,
                    source: 'Internal Planning',
                    category: 'Planning',
                    imageUrl: null, // Internal planning items don't have images
                    relevanceScore: 10,
                    isInternal: true,
                    iterationId: iter.id,
                  };
                } catch (parseErr) {
                  logger.error('Error parsing iteration date:', parseErr);
                  return null;
                }
              }).filter(item => item !== null);
              
              resolve(planningNews);
            } catch (mapErr) {
              logger.error('Error mapping planning news:', mapErr);
              resolve([]);
            }
          }
        );
      } catch (queryErr) {
        logger.error('Error executing planning news query:', queryErr);
        resolve([]);
      }
    });
  } catch (error) {
    logger.error('Error fetching planning news:', error);
    return [];
  }
}

// Main news fetching endpoint
router.get('/', async (req, res) => {
  try {
    const db = getDb();
    if (!db) {
      logger.error('Database not available');
      return res.status(500).json({ error: 'Database not available' });
    }
    
    // Get query parameters
    const { location: locationFilter, keywords: keywordsFilter, newsType: newsTypeFilter } = req.query;
    
    // Fetch locations from config
    const locations = await getLocationsFromConfig(db);
    if (locations.length > 0) {
      logger.info(`Using locations for news filtering: ${locations.join(', ')}`);
    }
    
    // Get keywords from stories and epics
    const storyEpicKeywords = await getKeywordsFromStoriesAndEpics(db);
    
    // Combine with default keywords
    const allKeywords = [...RELEVANT_KEYWORDS, ...storyEpicKeywords];
    
    const allNews = [];
    const sourceResults = {};
    
    // Fetch from external sources with better error handling and logging
    const enabledSources = NEWS_SOURCES.filter(source => source.enabled);
    logger.info(`Fetching from ${enabledSources.length} enabled sources:`, enabledSources.map(s => s.name));
    
    // Log if NewsAPI is disabled
    const newsAPISource = NEWS_SOURCES.find(s => s.name === 'NewsAPI');
    if (newsAPISource && !newsAPISource.enabled) {
      logger.info('⚠️ NewsAPI is disabled - set NEWS_API_KEY environment variable to enable public/international/local news');
    }
    
    const sourcePromises = enabledSources.map(async (source) => {
      try {
        // Pass locations, keywords, user keywords, and newsType to NewsAPI source
        const result = source.name === 'NewsAPI' 
          ? await source.fetch(locationFilter ? [locationFilter] : locations, allKeywords, storyEpicKeywords, newsTypeFilter || 'all')
          : await source.fetch();
        const count = Array.isArray(result) ? result.length : 0;
        sourceResults[source.name] = { success: true, count };
        logger.info(`✓ ${source.name}: ${count} articles`);
        return result || [];
      } catch (err) {
        sourceResults[source.name] = { success: false, error: err.message };
        logger.error(`✗ ${source.name}: ${err.message}`);
        return [];
      }
    });
    
    try {
      const externalNews = await Promise.all(sourcePromises);
      const flattened = externalNews.flat().filter(item => item && item.title);
      logger.info(`Total external news items: ${flattened.length}`);
      allNews.push(...flattened);
    } catch (err) {
      logger.error('Error fetching external news:', err.message);
      // Continue even if external sources fail
    }
    
    // Fetch internal planning news with error handling
    try {
      const planningNews = await getPlanningNews(db);
      if (Array.isArray(planningNews)) {
        const validPlanning = planningNews.filter(item => item && item.title);
        logger.info(`Internal planning news: ${validPlanning.length} items`);
        allNews.push(...validPlanning);
      }
    } catch (err) {
      logger.error('Error fetching planning news:', err.message);
      // Continue even if planning news fails
    }
    
    logger.info(`Total news items before filtering: ${allNews.length}`);
    
    // Ensure all items have required fields
    const validNews = allNews.filter(item => {
      return item && 
             item.title && 
             typeof item.title === 'string' && 
             item.title.trim().length > 0;
    });
    
    logger.info(`Valid news items: ${validNews.length}`);
    
    // Filter by location if specified
    let locationFilteredNews = validNews;
    if (locationFilter) {
      locationFilteredNews = validNews.filter(item => {
        const text = `${item.title} ${item.description || ''}`.toLowerCase();
        return text.includes(locationFilter.toLowerCase());
      });
      logger.info(`Location-filtered news items: ${locationFilteredNews.length}`);
    }
    
    // Filter by keywords if specified
    let keywordFilteredNews = locationFilteredNews;
    if (keywordsFilter) {
      const keywordArray = keywordsFilter.split(',').map(k => k.trim().toLowerCase()).filter(k => k.length > 0);
      keywordFilteredNews = locationFilteredNews.filter(item => {
        const text = `${item.title} ${item.description || ''}`.toLowerCase();
        return keywordArray.some(keyword => text.includes(keyword));
      });
      logger.info(`Keyword-filtered news items: ${keywordFilteredNews.length}`);
    }
    
    // Ensure all news items have a newsType (default to 'public' if not set)
    keywordFilteredNews.forEach(item => {
      if (!item.newsType) {
        // Try to infer from content
        const text = `${item.title} ${item.description || ''}`.toLowerCase();
        if (locations.length > 0 && locations.some(loc => 
          text.includes(loc.toLowerCase())
        )) {
          item.newsType = 'local';
        } else if (text.includes('international') || text.includes('global') || 
                   text.includes('world') || text.includes('europe') || 
                   text.includes('asia') || text.includes('africa')) {
          item.newsType = 'international';
        } else {
          item.newsType = 'public';
        }
      }
    });
    
    // Filter by newsType if specified
    let typeFilteredNews = keywordFilteredNews;
    if (newsTypeFilter && newsTypeFilter !== 'all') {
      typeFilteredNews = keywordFilteredNews.filter(item => {
        return item.newsType === newsTypeFilter;
      });
      logger.info(`News type-filtered items (${newsTypeFilter}): ${typeFilteredNews.length}`);
    }
    
    // Sort by relevance score and date
    typeFilteredNews.sort((a, b) => {
      const scoreA = a.relevanceScore || 0;
      const scoreB = b.relevanceScore || 0;
      if (scoreB !== scoreA) {
        return scoreB - scoreA;
      }
      try {
        const dateA = a.publishedAt ? new Date(a.publishedAt) : new Date(0);
        const dateB = b.publishedAt ? new Date(b.publishedAt) : new Date(0);
        return dateB - dateA;
      } catch {
        return 0;
      }
    });
    
    // Remove duplicates based on title similarity
    const uniqueNews = [];
    const seenTitles = new Set();
    
    for (const item of typeFilteredNews) {
      const titleKey = item.title.toLowerCase().substring(0, 50).trim();
      if (titleKey && !seenTitles.has(titleKey)) {
        seenTitles.add(titleKey);
        uniqueNews.push(item);
      }
    }
    
    logger.info(`Unique news items: ${uniqueNews.length}`);
    logger.info('Source breakdown:', sourceResults);
    
    // Limit to top 30 most relevant
    const finalNews = uniqueNews.slice(0, 30);
    logger.info(`Returning ${finalNews.length} news items`);
    
    res.json(finalNews);
  } catch (error) {
    logger.error('Error fetching news:', error);
    logger.error('Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to fetch news', details: error.message });
  }
});

// Get news briefing (summary of top news)
router.get('/briefing', async (req, res) => {
  try {
    const db = getDb();
    if (!db) {
      return res.status(500).json({ error: 'Database not available' });
    }
    
    // Fetch all news
    const locations = await getLocationsFromConfig(db);
    const storyEpicKeywords = await getKeywordsFromStoriesAndEpics(db);
    const allKeywords = [...RELEVANT_KEYWORDS, ...storyEpicKeywords];
    
    const allNews = [];
    const enabledSources = NEWS_SOURCES.filter(source => source.enabled);
    
    const sourcePromises = enabledSources.map(async (source) => {
      try {
        const result = source.name === 'NewsAPI' 
          ? await source.fetch(locations, allKeywords, storyEpicKeywords, 'all')
          : await source.fetch();
        return result || [];
      } catch (err) {
        return [];
      }
    });
    
    const externalNews = await Promise.all(sourcePromises);
    const flattened = externalNews.flat().filter(item => item && item.title);
    allNews.push(...flattened);
    
    // Get planning news
    try {
      const planningNews = await getPlanningNews(db);
      if (Array.isArray(planningNews)) {
        allNews.push(...planningNews.filter(item => item && item.title));
      }
    } catch (err) {
      // Continue
    }
    
    // Filter valid news
    const validNews = allNews.filter(item => 
      item && item.title && typeof item.title === 'string' && item.title.trim().length > 0
    );
    
    // Calculate relevance scores with user keywords and ensure newsType is set
    validNews.forEach(item => {
      if (!item.relevanceScore) {
        item.relevanceScore = calculateRelevanceScore(`${item.title} ${item.description || ''}`, storyEpicKeywords);
      }
      // Ensure newsType is set (default to 'public' if not set)
      if (!item.newsType) {
        const text = `${item.title} ${item.description || ''}`.toLowerCase();
        if (locations.length > 0 && locations.some(loc => 
          text.includes(loc.toLowerCase())
        )) {
          item.newsType = 'local';
        } else if (text.includes('international') || text.includes('global') || 
                   text.includes('world') || text.includes('europe') || 
                   text.includes('asia') || text.includes('africa')) {
          item.newsType = 'international';
        } else {
          item.newsType = 'public';
        }
      }
    });
    
    // Sort by relevance
    validNews.sort((a, b) => {
      const scoreA = a.relevanceScore || 0;
      const scoreB = b.relevanceScore || 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      try {
        const dateA = a.publishedAt ? new Date(a.publishedAt) : new Date(0);
        const dateB = b.publishedAt ? new Date(b.publishedAt) : new Date(0);
        return dateB - dateA;
      } catch {
        return 0;
      }
    });
    
    // Get top 5 most relevant news
    const topNews = validNews.slice(0, 5);
    
    // Group by category
    const byCategory = {};
    topNews.forEach(item => {
      const category = item.category || getNewsCategory(`${item.title} ${item.description || ''}`);
      if (!byCategory[category]) {
        byCategory[category] = [];
      }
      byCategory[category].push(item);
    });
    
    // Create briefing summary
    const briefing = {
      summary: `Today's briefing: ${topNews.length} key updates across ${Object.keys(byCategory).length} categories`,
      topNews: topNews.map(item => ({
        title: item.title,
        category: item.category || getNewsCategory(`${item.title} ${item.description || ''}`),
        source: item.source,
        relevanceScore: item.relevanceScore || 0,
        publishedAt: item.publishedAt,
      })),
      byCategory,
      totalNews: validNews.length,
      timestamp: new Date().toISOString(),
    };
    
    res.json(briefing);
  } catch (error) {
    logger.error('Error generating briefing:', error);
    res.status(500).json({ error: 'Failed to generate briefing', details: error.message });
  }
});

module.exports = router;

