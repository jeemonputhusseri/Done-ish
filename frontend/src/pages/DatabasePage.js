import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Chip,
  CircularProgress,
  Alert,
  TextField,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Pagination,
} from '@mui/material';
import {
  Storage as StorageIcon,
  Refresh as RefreshIcon,
  Code as CodeIcon,
} from '@mui/icons-material';
import { databaseAPI } from '../services/api';

function DatabasePage() {
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [tableSchema, setTableSchema] = useState([]);
  const [tableData, setTableData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [totalRows, setTotalRows] = useState(0);
  const [queryDialogOpen, setQueryDialogOpen] = useState(false);
  const [customQuery, setCustomQuery] = useState('');
  const [queryResults, setQueryResults] = useState(null);
  const rowsPerPage = 50;

  useEffect(() => {
    fetchTables();
  }, []);

  useEffect(() => {
    if (selectedTable) {
      fetchTableSchema();
      fetchTableData(1);
    }
  }, [selectedTable]);

  const fetchTables = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await databaseAPI.getTables();
      setTables(response.data);
      if (response.data.length > 0 && !selectedTable) {
        setSelectedTable(response.data[0]);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch tables');
    } finally {
      setLoading(false);
    }
  };

  const fetchTableSchema = async () => {
    try {
      const response = await databaseAPI.getTableSchema(selectedTable);
      setTableSchema(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch table schema');
    }
  };

  const fetchTableData = async (pageNum) => {
    try {
      setLoading(true);
      setError(null);
      const offset = (pageNum - 1) * rowsPerPage;
      const response = await databaseAPI.getTableData(selectedTable, rowsPerPage, offset);
      setTableData(response.data.data);
      setTotalRows(response.data.total);
      setPage(pageNum);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch table data');
    } finally {
      setLoading(false);
    }
  };

  const handleTableSelect = (tableName) => {
    setSelectedTable(tableName);
    setPage(1);
  };

  const handlePageChange = (event, value) => {
    fetchTableData(value);
  };

  const handleExecuteQuery = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await databaseAPI.executeQuery(customQuery);
      setQueryResults(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to execute query');
      setQueryResults(null);
    } finally {
      setLoading(false);
    }
  };

  const formatValue = (value) => {
    if (value === null || value === undefined) {
      return <Typography variant="body2" sx={{ color: 'text.disabled', fontStyle: 'italic' }}>null</Typography>;
    }
    if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  };

  const totalPages = Math.ceil(totalRows / rowsPerPage);

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <StorageIcon sx={{ fontSize: 32, color: 'primary.main' }} />
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            Database Browser
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<CodeIcon />}
            onClick={() => setQueryDialogOpen(true)}
          >
            Custom Query
          </Button>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={fetchTables}
            disabled={loading}
          >
            Refresh
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'flex', gap: 3, height: 'calc(100vh - 200px)' }}>
        {/* Tables List */}
        <Card sx={{ minWidth: 250, maxWidth: 300 }}>
          <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              Tables ({tables.length})
            </Typography>
          </Box>
          <List sx={{ overflow: 'auto', maxHeight: 'calc(100vh - 280px)' }}>
            {tables.map((table) => (
              <ListItem key={table} disablePadding>
                <ListItemButton
                  selected={selectedTable === table}
                  onClick={() => handleTableSelect(table)}
                >
                  <ListItemText
                    primary={table}
                    primaryTypographyProps={{
                      fontWeight: selectedTable === table ? 600 : 400,
                    }}
                  />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Card>

        {/* Table Data */}
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {selectedTable && (
            <>
              <Card sx={{ mb: 2 }}>
                <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="h6" sx={{ fontWeight: 600 }}>
                      {selectedTable}
                    </Typography>
                    <Chip label={`${totalRows} rows`} size="small" color="primary" variant="outlined" />
                  </Box>
                  {tableSchema.length > 0 && (
                    <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {tableSchema.map((col) => (
                        <Chip
                          key={col.name}
                          label={`${col.name} (${col.type})`}
                          size="small"
                          variant="outlined"
                          sx={{ fontSize: '0.7rem' }}
                        />
                      ))}
                    </Box>
                  )}
                </Box>
              </Card>

              <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {loading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', p: 4 }}>
                    <CircularProgress />
                  </Box>
                ) : (
                  <>
                    <TableContainer sx={{ flex: 1, overflow: 'auto' }}>
                      <Table stickyHeader>
                        <TableHead>
                          <TableRow>
                            {tableSchema.map((col) => (
                              <TableCell
                                key={col.name}
                                sx={{
                                  fontWeight: 600,
                                  backgroundColor: 'background.paper',
                                  borderBottom: '2px solid',
                                  borderColor: 'divider',
                                }}
                              >
                                {col.name}
                              </TableCell>
                            ))}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {tableData.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={tableSchema.length} align="center" sx={{ py: 4 }}>
                                <Typography variant="body2" color="text.secondary">
                                  No data found
                                </Typography>
                              </TableCell>
                            </TableRow>
                          ) : (
                            tableData.map((row, index) => (
                              <TableRow key={index} hover>
                                {tableSchema.map((col) => (
                                  <TableCell key={col.name} sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {formatValue(row[col.name])}
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>
                    {totalPages > 1 && (
                      <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'center' }}>
                        <Pagination
                          count={totalPages}
                          page={page}
                          onChange={handlePageChange}
                          color="primary"
                        />
                      </Box>
                    )}
                  </>
                )}
              </Card>
            </>
          )}
        </Box>
      </Box>

      {/* Custom Query Dialog */}
      <Dialog open={queryDialogOpen} onClose={() => setQueryDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Execute Custom Query</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            Only SELECT queries are allowed for safety.
          </Alert>
          <TextField
            fullWidth
            multiline
            rows={6}
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="SELECT * FROM employees LIMIT 10;"
            sx={{ fontFamily: 'monospace' }}
          />
          {queryResults && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                Results ({queryResults.length} rows)
              </Typography>
              <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {queryResults.length > 0 &&
                        Object.keys(queryResults[0]).map((key) => (
                          <TableCell key={key} sx={{ fontWeight: 600 }}>
                            {key}
                          </TableCell>
                        ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {queryResults.map((row, index) => (
                      <TableRow key={index}>
                        {Object.entries(row).map(([key, value]) => (
                          <TableCell key={key}>{formatValue(value)}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQueryDialogOpen(false)}>Close</Button>
          <Button onClick={handleExecuteQuery} variant="contained" disabled={!customQuery.trim() || loading}>
            Execute
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default DatabasePage;

