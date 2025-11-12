const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../database/init');
const { parseISO, format, isAfter, isBefore, addDays, startOfDay, differenceInDays } = require('date-fns');

// Keywords relevant to planning, project management, agile, etc.
const RELEVANT_KEYWORDS = [
  'project management',
  'agile',
  'scrum',
  'sprint planning',
  'PI planning',
  'program increment',
  'sprint',
  'iteration',
  'velocity',
  'capacity planning',
  'resource planning',
  'team planning',
  'roadmap',
  'backlog',
  'epic',
  'user story',
  'kanban',
  'lean',
  'devops',
  'software development',
  'product management',
  'release planning',
  'milestone',
  'delivery',
  'sprint retrospective',
  'daily standup',
  'sprint review',
];

// News sources configuration
const NEWS_SOURCES = [
  {
    name: 'NewsAPI',
    enabled: process.env.NEWS_API_KEY ? true : false,
    fetch: async () => {
      if (!process.env.NEWS_API_KEY) return [];
      
      try {
        // Fetch news about project management, agile, etc.
        const queries = [
          'project management',
          'agile methodology',
          'scrum framework',
          'software development',
        ];
        
        const allArticles = [];
        for (const query of queries) {
          try {
            const response = await axios.get('https://newsapi.org/v2/everything', {
              params: {
                q: query,
                language: 'en',
                sortBy: 'publishedAt',
                pageSize: 10,
                apiKey: process.env.NEWS_API_KEY,
              },
              timeout: 5000,
            });
            
            if (response.data && response.data.articles) {
              allArticles.push(...response.data.articles.map(article => ({
                ...article,
                source: 'NewsAPI',
                category: 'Technology',
                relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || '')),
              })));
            }
          } catch (err) {
            console.error(`Error fetching NewsAPI for query "${query}":`, err.message);
          }
        }
        
        return allArticles;
      } catch (error) {
        console.error('Error fetching from NewsAPI:', error.message);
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
              const text = (article.title + ' ' + tagsText).toLowerCase();
              return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase()));
            });
          
          return filtered.map(article => ({
            title: article.title || 'Untitled',
            description: article.description || '',
            url: article.url || `https://dev.to${article.path || ''}`,
            publishedAt: article.published_at || new Date().toISOString(),
            source: 'Dev.to',
            author: article.user?.name || 'Unknown',
            imageUrl: article.cover_image || article.social_image,
            category: 'Development',
            relevanceScore: calculateRelevanceScore(article.title + ' ' + (article.description || '')),
          }));
        }
        return [];
      } catch (error) {
        console.error('Error fetching from Dev.to:', error.message);
        if (error.response) {
          console.error('Dev.to API response status:', error.response.status);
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
        
        // Less strict filtering - just check title
        return validStories
          .map(response => response.data)
          .filter(story => {
            if (!story.title) return false;
            const text = story.title.toLowerCase();
            return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase()));
          })
          .map(story => ({
            title: story.title,
            description: story.text ? story.text.substring(0, 200) : '',
            url: story.url || `https://news.ycombinator.com/item?id=${story.id}`,
            publishedAt: new Date(story.time * 1000).toISOString(),
            source: 'Hacker News',
            author: story.by || 'Unknown',
            category: 'Technology',
            relevanceScore: calculateRelevanceScore(story.title + ' ' + (story.text || '')),
          }));
      } catch (error) {
        console.error('Error fetching from Hacker News:', error.message);
        return [];
      }
    },
  },
  {
    name: 'Reddit - Project Management',
    enabled: true,
    fetch: async () => {
      try {
        const subreddits = ['projectmanagement', 'agile', 'scrum', 'productmanagement'];
        const allPosts = [];
        
        for (const subreddit of subreddits) {
          try {
            const response = await axios.get(`https://www.reddit.com/r/${subreddit}/hot.json`, {
              params: { limit: 10 },
              timeout: 5000,
              headers: {
                'User-Agent': 'PI-Planning-App/1.0',
              },
            });
            
            if (response.data && response.data.data && response.data.data.children) {
              const posts = response.data.data.children
                .map(child => child.data)
                .filter(post => {
                  if (!post.title) return false;
                  const text = (post.title + ' ' + (post.selftext || '')).toLowerCase();
                  return RELEVANT_KEYWORDS.some(keyword => text.includes(keyword.toLowerCase()));
                })
                .map(post => ({
                  title: post.title,
                  description: post.selftext ? post.selftext.substring(0, 200).replace(/[^\w\s]/g, '') : '',
                  url: `https://www.reddit.com${post.permalink}`,
                  publishedAt: new Date(post.created_utc * 1000).toISOString(),
                  source: `Reddit - r/${subreddit}`,
                  author: post.author || 'Unknown',
                  category: 'Community',
                  relevanceScore: calculateRelevanceScore(post.title + ' ' + (post.selftext || '')),
                }));
              
              allPosts.push(...posts);
            }
          } catch (subErr) {
            console.error(`Error fetching from r/${subreddit}:`, subErr.message);
          }
        }
        
        return allPosts;
      } catch (error) {
        console.error('Error fetching from Reddit:', error.message);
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
                .map(item => ({
                  title: item.title || 'Untitled',
                  description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
                  url: item.link || '',
                  publishedAt: item.pubDate || new Date().toISOString(),
                  source: 'Medium',
                  author: item.author || 'Unknown',
                  category: 'Articles',
                  relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
                }));
              
              allArticles.push(...articles);
            } else {
              // Silently skip invalid responses
            }
          } catch (feedErr) {
            // Only log non-422 errors (422 is expected for RSS API issues)
            if (feedErr.response?.status !== 422) {
              console.error(`Error fetching RSS feed ${feedUrl}:`, feedErr.message);
            }
          }
        }
        
        return allArticles;
      } catch (error) {
        console.error('Error fetching from Medium RSS:', error.message);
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
            .map(item => ({
              title: item.title || 'Untitled',
              description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
              url: item.link || '',
              publishedAt: item.pubDate || new Date().toISOString(),
              source: 'TechCrunch',
              author: item.author || 'TechCrunch',
              category: 'Technology',
              relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
            }));
        } else {
          // Silently skip invalid responses
        }
        return [];
      } catch (error) {
        // Only log non-422 errors (422 is expected for RSS API issues)
        if (error.response?.status !== 422) {
          console.error('Error fetching from TechCrunch RSS:', error.message);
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
            .map(item => ({
              title: item.title || 'Untitled',
              description: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 200) : '',
              url: item.link || '',
              publishedAt: item.pubDate || new Date().toISOString(),
              source: 'InfoQ',
              author: item.author || 'InfoQ',
              category: 'Technology',
              relevanceScore: calculateRelevanceScore(item.title + ' ' + (item.description || '')),
            }));
        } else {
          // Silently skip invalid responses
        }
        return [];
      } catch (error) {
        // Only log non-422 errors (422 is expected for RSS API issues)
        if (error.response?.status !== 422) {
          console.error('Error fetching from InfoQ RSS:', error.message);
        }
        return [];
      }
    },
  },
];

// Calculate relevance score based on keywords
function calculateRelevanceScore(text) {
  if (!text) return 0;
  
  const lowerText = text.toLowerCase();
  let score = 0;
  
  RELEVANT_KEYWORDS.forEach(keyword => {
    const keywordLower = keyword.toLowerCase();
    if (lowerText.includes(keywordLower)) {
      // Higher score for exact matches and important keywords
      if (keywordLower.includes('planning') || keywordLower.includes('agile') || keywordLower.includes('scrum') || keywordLower.includes('PI planning')) {
        score += 3;
      } else if (keywordLower.includes('sprint') || keywordLower.includes('iteration') || keywordLower.includes('velocity')) {
        score += 2;
      } else {
        score += 1;
      }
    }
  });
  
  return score;
}

// Get planning-related news from internal data
async function getPlanningNews(db) {
  try {
    if (!db) {
      console.error('Database not available for planning news');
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
              console.error('Database error in getPlanningNews:', err);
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
                    relevanceScore: 10,
                    isInternal: true,
                    iterationId: iter.id,
                  };
                } catch (parseErr) {
                  console.error('Error parsing iteration date:', parseErr);
                  return null;
                }
              }).filter(item => item !== null);
              
              resolve(planningNews);
            } catch (mapErr) {
              console.error('Error mapping planning news:', mapErr);
              resolve([]);
            }
          }
        );
      } catch (queryErr) {
        console.error('Error executing planning news query:', queryErr);
        resolve([]);
      }
    });
  } catch (error) {
    console.error('Error fetching planning news:', error);
    return [];
  }
}

// Main news fetching endpoint
router.get('/', async (req, res) => {
  try {
    const db = getDb();
    if (!db) {
      console.error('Database not available');
      return res.status(500).json({ error: 'Database not available' });
    }
    
    const allNews = [];
    const sourceResults = {};
    
    // Fetch from external sources with better error handling and logging
    const enabledSources = NEWS_SOURCES.filter(source => source.enabled);
    console.log(`Fetching from ${enabledSources.length} enabled sources:`, enabledSources.map(s => s.name));
    
    const sourcePromises = enabledSources.map(async (source) => {
      try {
        const result = await source.fetch();
        const count = Array.isArray(result) ? result.length : 0;
        sourceResults[source.name] = { success: true, count };
        console.log(`✓ ${source.name}: ${count} articles`);
        return result || [];
      } catch (err) {
        sourceResults[source.name] = { success: false, error: err.message };
        console.error(`✗ ${source.name}: ${err.message}`);
        return [];
      }
    });
    
    try {
      const externalNews = await Promise.all(sourcePromises);
      const flattened = externalNews.flat().filter(item => item && item.title);
      console.log(`Total external news items: ${flattened.length}`);
      allNews.push(...flattened);
    } catch (err) {
      console.error('Error fetching external news:', err.message);
      // Continue even if external sources fail
    }
    
    // Fetch internal planning news with error handling
    try {
      const planningNews = await getPlanningNews(db);
      if (Array.isArray(planningNews)) {
        const validPlanning = planningNews.filter(item => item && item.title);
        console.log(`Internal planning news: ${validPlanning.length} items`);
        allNews.push(...validPlanning);
      }
    } catch (err) {
      console.error('Error fetching planning news:', err.message);
      // Continue even if planning news fails
    }
    
    console.log(`Total news items before filtering: ${allNews.length}`);
    
    // Ensure all items have required fields
    const validNews = allNews.filter(item => {
      return item && 
             item.title && 
             typeof item.title === 'string' && 
             item.title.trim().length > 0;
    });
    
    console.log(`Valid news items: ${validNews.length}`);
    
    // Sort by relevance score and date
    validNews.sort((a, b) => {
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
    
    for (const item of validNews) {
      const titleKey = item.title.toLowerCase().substring(0, 50).trim();
      if (titleKey && !seenTitles.has(titleKey)) {
        seenTitles.add(titleKey);
        uniqueNews.push(item);
      }
    }
    
    console.log(`Unique news items: ${uniqueNews.length}`);
    console.log('Source breakdown:', sourceResults);
    
    // Limit to top 30 most relevant
    const finalNews = uniqueNews.slice(0, 30);
    console.log(`Returning ${finalNews.length} news items`);
    
    res.json(finalNews);
  } catch (error) {
    console.error('Error fetching news:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to fetch news', details: error.message });
  }
});

module.exports = router;

