// Default page visibility settings - all pages visible by default
// Settings page should always be visible
const defaultPageVisibility = {
  '/': true, // Dashboard
  '/pi-planning': true,
  '/epics': true,
  '/advanced-planning': true,
  '/analytics': true,
  '/news': true,
  '/employees': true,
  '/leaves-holidays': true,
  '/database': true,
  '/settings': true, // Always visible, can't be toggled off
};

/**
 * Get page visibility settings from localStorage
 * @returns {Object} Page visibility settings
 */
export function getPageVisibility() {
  try {
    const saved = localStorage.getItem('pageVisibility');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Merge with defaults to ensure all pages are included
      return { ...defaultPageVisibility, ...parsed, '/settings': true };
    }
  } catch (error) {
    console.error('Failed to load page visibility settings:', error);
  }
  return defaultPageVisibility;
}

/**
 * Check if a specific page should be visible
 * @param {string} path - The path of the page to check
 * @returns {boolean} Whether the page should be visible
 */
export function isPageVisible(path) {
  const visibility = getPageVisibility();
  // Settings page is always visible
  if (path === '/settings') return true;
  return visibility[path] !== false;
}

/**
 * Save page visibility settings
 * @param {Object} visibility - Page visibility settings object
 */
export function savePageVisibility(visibility) {
  try {
    // Ensure settings page is always visible
    const toSave = { ...visibility, '/settings': true };
    localStorage.setItem('pageVisibility', JSON.stringify(toSave));
  } catch (error) {
    console.error('Failed to save page visibility settings:', error);
    throw error;
  }
}

/**
 * Toggle page visibility
 * @param {string} path - The path of the page to toggle
 * @param {boolean} visible - Whether the page should be visible
 */
export function togglePageVisibility(path, visible) {
  // Settings page cannot be toggled
  if (path === '/settings') return;
  
  const visibility = getPageVisibility();
  visibility[path] = visible;
  savePageVisibility(visibility);
  
  // Dispatch custom event for same-tab updates
  window.dispatchEvent(new Event('pageVisibilityChanged'));
}

export { defaultPageVisibility };

