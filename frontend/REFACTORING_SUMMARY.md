# AdvancedPlanningPage Refactoring Summary

## Overview
The `AdvancedPlanningPage.js` file is 5094 lines and needs to be broken down into smaller, maintainable components.

## Completed Refactoring

### 1. Extracted Utility Functions ✅
- **File**: `frontend/src/utils/dateUtils.js`
- **Functions Extracted**:
  - `isWorkingDay()` - Check if date is a working day
  - `findNextWorkingDay()` - Find next working day
  - `calculateWorkingDays()` - Calculate working days between dates
  - `calculateEndDateFromHours()` - Calculate end date from hours
- **Impact**: Removed ~100 lines from main component

### 2. Extracted Custom Hook ✅
- **File**: `frontend/src/hooks/useAdvancedPlanning.js`
- **Functionality**:
  - Data fetching logic (stories, epics, employees, iterations, PIs, leaves, holidays)
  - Loading and error state management
  - Scroll position preservation logic
- **Impact**: Removed ~150 lines from main component

## Remaining Refactoring Tasks

### 3. Extract Dialog Components (High Priority)
**Estimated Impact**: ~800 lines

#### StoryDialog Component
- **File**: `frontend/src/components/AdvancedPlanning/StoryDialog.js`
- **Should Include**:
  - Story form with tabs (Basic Info, Dependencies, Notes, Activity)
  - Form validation
  - Submit/delete handlers
  - Dependency management UI
  - Notes and activity history display

#### EpicDialog Component
- **File**: `frontend/src/components/AdvancedPlanning/EpicDialog.js`
- **Should Include**:
  - Epic form
  - Epic dependency management
  - Submit/delete handlers

#### BulkImportDialog Component
- **File**: `frontend/src/components/AdvancedPlanning/BulkImportDialog.js`
- **Should Include**:
  - Bulk import text area
  - Import confirmation
  - Results display

### 4. Extract Table Component (High Priority)
**Estimated Impact**: ~600 lines

#### StoryTable Component
- **File**: `frontend/src/components/AdvancedPlanning/StoryTable.js`
- **Should Include**:
  - Table rendering logic
  - Sorting functionality
  - Row selection
  - Action buttons (edit, delete, lock)
  - Status indicators
  - Overlap warnings

### 5. Extract Filter Components (Medium Priority)
**Estimated Impact**: ~400 lines

#### StoryFilters Component
- **File**: `frontend/src/components/AdvancedPlanning/StoryFilters.js`
- **Should Include**:
  - Search input
  - Status filter
  - Readiness filter
  - Translation filter
  - Overlap filter
  - Quick filter buttons
  - PI/Iteration selectors

### 6. Extract Readiness Metrics Component (Medium Priority)
**Estimated Impact**: ~200 lines

#### ReadinessDashboard Component
- **File**: `frontend/src/components/AdvancedPlanning/ReadinessDashboard.js`
- **Should Include**:
  - Readiness percentage calculation
  - Metric cards display
  - Progress indicators

### 7. Extract Bulk Operations Components (Medium Priority)
**Estimated Impact**: ~300 lines

#### BulkUpdateDialog Component
- **File**: `frontend/src/components/AdvancedPlanning/BulkUpdateDialog.js`

#### BulkAssignDialog Component
- **File**: `frontend/src/components/AdvancedPlanning/BulkAssignDialog.js`

### 8. Extract Helper Functions (Low Priority)
**Estimated Impact**: ~200 lines

#### Story Helpers
- **File**: `frontend/src/utils/storyHelpers.js`
- **Functions**:
  - `calculateReadinessMetrics()`
  - `filterStories()`
  - `sortStories()`
  - `getStoryStatusColor()`
  - `checkStoryReadiness()`

## Next Steps

1. **Update AdvancedPlanningPage.js** to use extracted utilities and hooks
2. **Extract StoryDialog** component (highest impact)
3. **Extract StoryTable** component
4. **Extract StoryFilters** component
5. **Continue with remaining components**

## Target File Size
- **Current**: 5094 lines
- **Target**: < 500 lines (main component)
- **Progress**: ~250 lines extracted so far

## Benefits of Refactoring

1. **Maintainability**: Smaller files are easier to understand and modify
2. **Testability**: Components can be tested in isolation
3. **Reusability**: Components can be reused in other pages
4. **Performance**: Smaller components can be optimized individually
5. **Collaboration**: Multiple developers can work on different components
6. **Code Review**: Easier to review smaller, focused files

## File Structure After Refactoring

```
frontend/src/
├── pages/
│   └── AdvancedPlanningPage.js (main component, ~500 lines)
├── components/
│   └── AdvancedPlanning/
│       ├── StoryDialog.js
│       ├── EpicDialog.js
│       ├── StoryTable.js
│       ├── StoryFilters.js
│       ├── ReadinessDashboard.js
│       ├── BulkImportDialog.js
│       ├── BulkUpdateDialog.js
│       └── BulkAssignDialog.js
├── hooks/
│   └── useAdvancedPlanning.js ✅
└── utils/
    ├── dateUtils.js ✅
    └── storyHelpers.js
```

