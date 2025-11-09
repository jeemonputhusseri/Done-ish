# PI Planning Application

A comprehensive full-stack application for Program Increment (PI) planning with capacity management, drag-and-drop story assignment, and analytics.

## Features

### Core Functionality
- **Employee Management**: Track employees with roles, capacity, and availability
- **PI & Iteration Management**: Create and manage Program Increments with 2-week iterations
- **Epic & Story Management**: Organize work into epics and stories
- **Capacity Planning**: Automatic calculation considering weekends, holidays, and leaves
- **Drag & Drop Planning**: Visual board for assigning stories to iterations
- **Analytics & Reporting**: Velocity tracking, capacity heatmaps, and utilization metrics

### Key Capabilities
- Configurable weekend days and iteration length
- Holiday and leave management with automatic capacity adjustments
- Real-time capacity utilization warnings
- Historical velocity tracking
- Resource allocation heatmaps

## Tech Stack

### Backend
- Node.js with Express
- SQLite database
- RESTful API architecture

### Frontend
- React 18
- Material UI (MUI) for components
- React DnD for drag-and-drop functionality
- Recharts for analytics visualization
- Axios for API calls

## Setup Instructions

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn

### Backend Setup

1. Navigate to the backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install
```

3. Start the server:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

The backend will run on `http://localhost:5000`

### Frontend Setup

1. Navigate to the frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm start
```

The frontend will run on `http://localhost:3000`

## Project Structure

```
.
├── backend/
│   ├── database/
│   │   └── init.js          # Database initialization
│   ├── routes/
│   │   ├── employees.js     # Employee CRUD
│   │   ├── pis.js           # PI management
│   │   ├── iterations.js    # Iteration management
│   │   ├── epics.js         # Epic management
│   │   ├── stories.js       # Story management
│   │   ├── bugs.js          # Bug tracking
│   │   ├── leaves.js        # Leave management
│   │   ├── holidays.js      # Holiday management
│   │   ├── capacity.js      # Capacity calculations
│   │   ├── analytics.js     # Analytics endpoints
│   │   └── config.js        # Configuration
│   ├── utils/
│   │   └── capacityCalculator.js  # Capacity calculation logic
│   ├── server.js            # Express server
│   └── package.json
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Layout.js    # Main layout with navigation
│   │   │   ├── PlanningBoard.js  # Drag-and-drop board
│   │   │   └── StoryCard.js      # Story card component
│   │   ├── pages/
│   │   │   ├── Dashboard.js
│   │   │   ├── EmployeesPage.js
│   │   │   ├── PIPlanningPage.js
│   │   │   ├── EpicsPage.js
│   │   │   ├── StoriesPage.js
│   │   │   ├── AnalyticsPage.js
│   │   │   ├── LeavesHolidaysPage.js
│   │   │   └── SettingsPage.js
│   │   ├── services/
│   │   │   └── api.js       # API service layer
│   │   ├── App.js
│   │   └── index.js
│   └── package.json
└── README.md
```

## Usage Guide

### Getting Started

1. **Create Employees**: Add team members with their roles and daily capacity
2. **Set Up Holidays**: Add company holidays (recurring or one-time)
3. **Create a PI**: Create a Program Increment with start and end dates
4. **Generate Iterations**: Iterations are auto-generated when creating a PI (default 2 weeks)
5. **Create Epics**: Organize large bodies of work into epics
6. **Create Stories**: Add user stories with story points and estimated hours
7. **Plan Iterations**: Use the drag-and-drop board to assign stories to iterations
8. **Monitor Capacity**: View capacity utilization and warnings in the planning board

### Capacity Calculation

The system automatically calculates available capacity considering:
- Employee daily capacity (default 8 hours)
- Weekend days (configurable)
- Company holidays
- Personal leaves

Over-allocation warnings appear when capacity exceeds 100%.

### Analytics

The Analytics page provides:
- Velocity trends across iterations
- Team capacity utilization
- Resource allocation heatmaps

## Configuration

Settings can be customized in the Settings page:
- Weekend days (default: Sunday and Saturday)
- Iteration length (default: 14 days)
- Default daily capacity (default: 8 hours)

## API Endpoints

### Employees
- `GET /api/employees` - Get all employees
- `POST /api/employees` - Create employee
- `PUT /api/employees/:id` - Update employee
- `DELETE /api/employees/:id` - Delete employee

### PIs
- `GET /api/pis` - Get all PIs
- `POST /api/pis` - Create PI
- `PUT /api/pis/:id` - Update PI
- `DELETE /api/pis/:id` - Delete PI

### Iterations
- `GET /api/iterations?piId=:piId` - Get iterations for a PI
- `POST /api/iterations` - Create iteration
- `POST /api/iterations/generate/:piId` - Auto-generate iterations
- `PUT /api/iterations/:id` - Update iteration
- `DELETE /api/iterations/:id` - Delete iteration

### Stories
- `GET /api/stories` - Get all stories (with filters)
- `POST /api/stories` - Create story
- `PUT /api/stories/:id` - Update story
- `DELETE /api/stories/:id` - Delete story

### Capacity
- `GET /api/capacity/iteration/:iterationId/employee/:employeeId` - Get capacity for employee in iteration
- `GET /api/capacity/iteration/:iterationId` - Get all capacities for iteration
- `POST /api/capacity/calculate` - Calculate capacity for date range

### Analytics
- `GET /api/analytics/pi/:piId/capacity` - Get capacity overview for PI
- `GET /api/analytics/velocity?piId=:piId` - Get velocity data
- `GET /api/analytics/heatmap?piId=:piId` - Get resource allocation heatmap

## Development

### Database

The application uses SQLite for data storage. The database file is automatically created at `backend/database/pi_planning.db` on first run.

### Adding New Features

1. Backend: Add routes in `backend/routes/` and update database schema in `backend/database/init.js`
2. Frontend: Add pages in `frontend/src/pages/` and update navigation in `frontend/src/components/Layout.js`

## License

ISC

