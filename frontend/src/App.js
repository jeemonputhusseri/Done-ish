import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import EmployeesPage from './pages/EmployeesPage';
import PIPlanningPage from './pages/PIPlanningPage';
import EpicsPage from './pages/EpicsPage';
import StoriesPage from './pages/StoriesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import LeavesHolidaysPage from './pages/LeavesHolidaysPage';
import SettingsPage from './pages/SettingsPage';

const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2',
    },
    secondary: {
      main: '#dc004e',
    },
  },
});

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <DndProvider backend={HTML5Backend}>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/employees" element={<EmployeesPage />} />
            <Route path="/pi-planning" element={<PIPlanningPage />} />
            <Route path="/epics" element={<EpicsPage />} />
            <Route path="/stories" element={<StoriesPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/leaves-holidays" element={<LeavesHolidaysPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </Layout>
      </DndProvider>
    </ThemeProvider>
  );
}

export default App;

