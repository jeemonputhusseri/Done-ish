# Comprehensive Code Review Prompt for Done-ish PI Planning Application

## Project Overview

**Done-ish** is a full-stack PI (Program Increment) planning application built with:
- **Backend**: Node.js/Express, SQLite database
- **Frontend**: React 18, Material-UI, React DnD
- **Purpose**: Agile planning tool for managing employees, PIs, iterations, epics, stories, capacity planning, and analytics

## Code Review Objectives

Please conduct a thorough code review of this entire repository, focusing on the following areas:

---

## 1. Architecture & Design Patterns

### Questions to Address:
- [ ] Is the separation of concerns clear between frontend and backend?
- [ ] Are the route handlers properly organized and following RESTful conventions?
- [ ] Is the database schema well-designed with proper relationships and constraints?
- [ ] Are there any circular dependencies or tight coupling issues?
- [ ] Is the component structure in React logical and maintainable?
- [ ] Are utility functions properly abstracted and reusable?
- [ ] Is there proper layering (routes → business logic → database)?

### Specific Areas to Review:
- **Backend structure**: `backend/routes/`, `backend/utils/`, `backend/database/`
- **Frontend structure**: `frontend/src/components/`, `frontend/src/pages/`, `frontend/src/services/`
- **Database schema**: `backend/database/init.js` - check for normalization, indexes, foreign keys

---

## 2. Security & Authentication

### Critical Security Concerns:
- [ ] **Authentication**: Is there any authentication/authorization mechanism? If not, flag this as a critical security issue.
- [ ] **Authorization**: Are there role-based access controls? Who can modify what data?
- [ ] **SQL Injection**: Are all database queries using parameterized queries? Review all `db.run()`, `db.get()`, `db.all()` calls.
- [ ] **Input Validation**: Are all API endpoints validating and sanitizing user inputs?
- [ ] **CORS Configuration**: Is CORS properly configured? Currently allows all origins (`app.use(cors())`).
- [ ] **Error Messages**: Do error messages leak sensitive information (stack traces, database errors)?
- [ ] **Environment Variables**: Are sensitive values (API keys, secrets) properly externalized?
- [ ] **XSS Prevention**: Is user input properly sanitized before rendering in React?
- [ ] **CSRF Protection**: Is CSRF protection implemented for state-changing operations?

### Files to Review:
- `backend/server.js` - CORS, middleware setup
- All route files in `backend/routes/` - input validation, SQL injection risks
- Frontend API calls in `frontend/src/services/api.js` - error handling

---

## 3. Code Quality & Best Practices

### Code Style & Consistency:
- [ ] Are naming conventions consistent (camelCase, PascalCase, etc.)?
- [ ] Is code properly formatted and readable?
- [ ] Are there any magic numbers or hardcoded values that should be constants?
- [ ] Are functions doing one thing (single responsibility principle)?
- [ ] Are functions appropriately sized (not too long, not too short)?

### Error Handling:
- [ ] Are all async operations wrapped in try-catch blocks?
- [ ] Are database errors handled gracefully?
- [ ] Are API errors returned with appropriate HTTP status codes?
- [ ] Is error logging implemented? Are errors logged appropriately?
- [ ] Do frontend components handle error states properly?

### Code Duplication:
- [ ] Are there repeated code patterns that should be extracted into utilities?
- [ ] Are common operations (date formatting, API calls) abstracted?
- [ ] Is there DRY (Don't Repeat Yourself) violation?

### Files to Review:
- All route handlers in `backend/routes/`
- Utility files: `backend/utils/capacityCalculator.js`, `backend/utils/dayScheduler.js`
- React components, especially large files like `AdvancedPlanningPage.js` (5094 lines)

---

## 4. Database Design & Performance

### Database Schema Review:
- [ ] Are primary keys and foreign keys properly defined?
- [ ] Are indexes created for frequently queried columns?
- [ ] Is the schema normalized appropriately?
- [ ] Are there any missing constraints (NOT NULL, UNIQUE, CHECK)?
- [ ] Are timestamps (createdAt, updatedAt) consistently updated?

### Query Performance:
- [ ] Are there any N+1 query problems?
- [ ] Are queries optimized (proper WHERE clauses, LIMITs)?
- [ ] Are transactions used for multi-step operations?
- [ ] Is database connection pooling implemented?
- [ ] Are there any missing indexes on foreign keys or frequently filtered columns?

### Data Integrity:
- [ ] Are foreign key constraints enabled and working?
- [ ] Are cascading deletes appropriate (ON DELETE CASCADE)?
- [ ] Is data validation enforced at the database level where appropriate?

### Files to Review:
- `backend/database/init.js` - schema definition
- All route files - query patterns and performance

---

## 5. Business Logic & Domain Rules

### Capacity Calculation Logic:
- [ ] Is the capacity calculation logic correct? Review `backend/utils/capacityCalculator.js` and `backend/utils/dayScheduler.js`
- [ ] Are weekends, holidays, and leaves properly accounted for?
- [ ] Are edge cases handled (leaves spanning weekends, overlapping leaves, etc.)?
- [ ] Is the working days calculation accurate?

### Story & Planning Logic:
- [ ] Are story assignments validated (e.g., stories in backlog shouldn't have assignments)?
- [ ] Are locked assignments (assigneeLocked, iterationLocked) properly respected?
- [ ] Is the drag-and-drop assignment logic correct?
- [ ] Are date calculations (startDate, endDate, startDay, endDay) consistent?

### Data Consistency:
- [ ] When leaves are added/updated/deleted, are dependent story dates recalculated?
- [ ] Are conflicting fields cleared appropriately (e.g., startDay/endDay vs startDate/endDate)?
- [ ] Is activity history properly logged?

### Files to Review:
- `backend/utils/capacityCalculator.js`
- `backend/utils/dayScheduler.js`
- `backend/routes/stories.js`
- `backend/routes/leaves.js`
- `backend/routes/autoAssign.js`

---

## 6. Frontend Code Quality

### React Best Practices:
- [ ] Are components properly structured (functional components with hooks)?
- [ ] Are hooks used correctly (dependencies in useEffect, proper cleanup)?
- [ ] Are there unnecessary re-renders? Should useMemo/useCallback be used?
- [ ] Is state management appropriate (local state vs. prop drilling)?
- [ ] Are large components broken down appropriately? (e.g., `AdvancedPlanningPage.js` is 5094 lines)

### Performance:
- [ ] Are expensive calculations memoized?
- [ ] Are lists properly keyed?
- [ ] Is scroll position preserved during updates?
- [ ] Are images/assets optimized?
- [ ] Is code splitting implemented for large bundles?

### User Experience:
- [ ] Are loading states shown during async operations?
- [ ] Are error messages user-friendly?
- [ ] Is the UI responsive and accessible?
- [ ] Are keyboard shortcuts working correctly?
- [ ] Is drag-and-drop UX smooth and intuitive?

### Code Organization:
- [ ] Are components reusable?
- [ ] Is prop drilling excessive? Should context be used?
- [ ] Are API calls properly abstracted in the service layer?

### Files to Review:
- `frontend/src/pages/AdvancedPlanningPage.js` - very large file, needs refactoring review
- `frontend/src/components/GanttView.js` - complex visualization logic
- `frontend/src/components/PlanningBoard.js` - drag-and-drop logic
- All page components for consistency

---

## 7. API Design & Documentation

### API Endpoints:
- [ ] Are RESTful conventions followed (GET, POST, PUT, DELETE)?
- [ ] Are HTTP status codes used correctly?
- [ ] Are request/response formats consistent?
- [ ] Are query parameters and request bodies properly validated?
- [ ] Are error responses consistent and informative?

### API Documentation:
- [ ] Is API documentation present? (README mentions endpoints but are they accurate?)
- [ ] Are endpoint descriptions clear?
- [ ] Are request/response examples provided?

### Files to Review:
- All files in `backend/routes/`
- `README.md` - API documentation section

---

## 8. Testing & Testability

### Test Coverage:
- [ ] Are there unit tests? Integration tests? E2E tests?
- [ ] Are critical business logic functions tested (capacity calculation, date scheduling)?
- [ ] Are edge cases tested?
- [ ] Is the code testable (properly separated concerns, dependency injection)?

### Test Infrastructure:
- [ ] Is a testing framework set up?
- [ ] Are test utilities and mocks available?

### Recommendation:
- If no tests exist, recommend critical areas that need testing

---

## 9. Dependencies & Package Management

### Dependency Review:
- [ ] Are dependencies up-to-date? Check for security vulnerabilities.
- [ ] Are all dependencies necessary? Any unused packages?
- [ ] Are dev dependencies properly separated?
- [ ] Are dependency versions pinned or using ranges? (check package-lock.json)

### Security Vulnerabilities:
- [ ] Run `npm audit` and review any vulnerabilities
- [ ] Are there any known security issues with current dependency versions?

### Files to Review:
- `backend/package.json`
- `frontend/package.json`
- `backend/package-lock.json`
- `frontend/package-lock.json`

---

## 10. Configuration & Environment

### Configuration Management:
- [ ] Are configuration values properly externalized?
- [ ] Is there a `.env` file or environment variable setup?
- [ ] Are default values appropriate?
- [ ] Is the config table in the database properly used?

### Environment-Specific Settings:
- [ ] Are development/production environments properly separated?
- [ ] Are sensitive values never committed to git?

### Files to Review:
- `backend/routes/config.js`
- `.gitignore` - ensure sensitive files are ignored
- Environment variable usage throughout the codebase

---

## 11. Documentation & Comments

### Code Documentation:
- [ ] Are complex algorithms and business logic commented?
- [ ] Are function purposes clear from names and/or comments?
- [ ] Are there JSDoc comments for important functions?
- [ ] Are README files accurate and up-to-date?

### User Documentation:
- [ ] Is the README comprehensive?
- [ ] Are setup instructions clear and accurate?
- [ ] Are feature descriptions accurate?

### Files to Review:
- `README.md`
- `SETUP_GUIDE.md`
- Code comments throughout the codebase

---

## 12. Specific File Concerns

### Large Files Needing Review:
- [ ] **`frontend/src/pages/AdvancedPlanningPage.js` (5094 lines)**: 
  - Should this be broken into smaller components?
  - Are there opportunities for code reuse?
  - Is the component doing too much?

- [ ] **`backend/utils/dayScheduler.js` (735 lines)**:
  - Is the scheduling logic correct?
  - Can it be simplified or refactored?
  - Are edge cases handled?

- [ ] **`frontend/src/components/GanttView.js` (1392 lines)**:
  - Is the visualization logic correct?
  - Can it be optimized?
  - Are there performance concerns?

### Debug Files:
- [ ] Are debug log files (`autoassign-debug.log`, `autoassign-debug2.log`) committed? Should they be in `.gitignore`?

---

## 13. Git & Version Control

### Repository Health:
- [ ] Is `.gitignore` comprehensive? (node_modules, .env, logs, database files?)
- [ ] Are there any sensitive files committed?
- [ ] Is the commit history clean and meaningful?

### Files to Review:
- `.gitignore`
- Check for any committed sensitive data

---

## 14. Accessibility & UX

### Accessibility:
- [ ] Are ARIA labels used appropriately?
- [ ] Is keyboard navigation supported?
- [ ] Are color contrasts sufficient?
- [ ] Are screen readers supported?

### User Experience:
- [ ] Is the UI intuitive and consistent?
- [ ] Are error messages helpful?
- [ ] Is feedback provided for user actions?
- [ ] Are loading states clear?

---

## 15. Scalability & Maintainability

### Scalability Concerns:
- [ ] Can the application handle increased load?
- [ ] Is SQLite appropriate for production, or should it be PostgreSQL/MySQL?
- [ ] Are there any performance bottlenecks?
- [ ] Is the database connection handling appropriate for concurrent requests?

### Maintainability:
- [ ] Is the codebase easy to understand for new developers?
- [ ] Are there clear patterns to follow?
- [ ] Is technical debt documented?
- [ ] Are there TODO comments or known issues?

---

## Review Output Format

Please provide your code review in the following format:

### Summary
- **Overall Assessment**: [Brief summary of codebase health]
- **Critical Issues**: [List of critical issues that must be addressed]
- **High Priority Issues**: [List of high-priority issues]
- **Medium Priority Issues**: [List of medium-priority issues]
- **Low Priority / Suggestions**: [List of improvements and suggestions]

### Detailed Findings

For each issue, provide:
1. **File/Area**: Where the issue is located
2. **Issue Type**: Security, Performance, Code Quality, etc.
3. **Severity**: Critical, High, Medium, Low
4. **Description**: Clear description of the issue
5. **Impact**: What could go wrong or what problems this causes
6. **Recommendation**: How to fix it (with code examples if helpful)
7. **Code Reference**: Specific line numbers or code snippets

### Positive Observations
- What the codebase does well
- Good patterns and practices observed
- Well-designed features

---

## Review Checklist Summary

Use this checklist to ensure comprehensive coverage:

- [ ] Architecture & Design Patterns
- [ ] Security & Authentication (CRITICAL)
- [ ] Code Quality & Best Practices
- [ ] Database Design & Performance
- [ ] Business Logic & Domain Rules
- [ ] Frontend Code Quality
- [ ] API Design & Documentation
- [ ] Testing & Testability
- [ ] Dependencies & Package Management
- [ ] Configuration & Environment
- [ ] Documentation & Comments
- [ ] Specific File Concerns
- [ ] Git & Version Control
- [ ] Accessibility & UX
- [ ] Scalability & Maintainability

---

## Additional Context

- **Project Rules**: See `.cursorrules` for project-specific coding standards and domain rules
- **Feature Recommendations**: See `FEATURE_RECOMMENDATIONS.md` for planned features
- **Setup Guide**: See `SETUP_GUIDE.md` for setup instructions

---

**Note**: This is a comprehensive review prompt. Focus on critical and high-priority issues first, but provide thorough coverage of all areas. Be constructive and provide actionable recommendations.

