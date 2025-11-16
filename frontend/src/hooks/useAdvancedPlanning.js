import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { storiesAPI, epicsAPI, employeesAPI, iterationsAPI, pisAPI, leavesAPI, holidaysAPI } from '../services/api';

/**
 * Custom hook for managing advanced planning page data and state
 */
export const useAdvancedPlanning = () => {
  const [stories, setStories] = useState([]);
  const [epics, setEpics] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [iterations, setIterations] = useState([]);
  const [pis, setPis] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Scroll position preservation
  const scrollPositionRef = useRef({ top: 0, left: 0 });
  const scrollLockRef = useRef(false);
  const scrollRestoreTimeoutRef = useRef(null);

  // Lock scroll position during updates
  const lockScroll = () => {
    scrollPositionRef.current = {
      top: window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop,
      left: window.pageXOffset || document.documentElement.scrollLeft || document.body.scrollLeft,
    };
    scrollLockRef.current = true;
    
    // Prevent scroll during updates
    const preventScroll = (e) => {
      if (scrollLockRef.current) {
        window.scrollTo(scrollPositionRef.current.left, scrollPositionRef.current.top);
      }
    };
    
    window.addEventListener('scroll', preventScroll, { passive: false });
    
    // Restore scroll after a short delay
    if (scrollRestoreTimeoutRef.current) {
      clearTimeout(scrollRestoreTimeoutRef.current);
    }
    
    scrollRestoreTimeoutRef.current = setTimeout(() => {
      scrollLockRef.current = false;
      window.removeEventListener('scroll', preventScroll);
      // Final scroll restoration
      requestAnimationFrame(() => {
        window.scrollTo({
          left: scrollPositionRef.current.left,
          top: scrollPositionRef.current.top,
          behavior: 'instant'
        });
      });
    }, 100);
  };

  // Restore scroll position synchronously before paint
  useLayoutEffect(() => {
    if (scrollLockRef.current) {
      window.scrollTo({
        left: scrollPositionRef.current.left,
        top: scrollPositionRef.current.top,
        behavior: 'instant'
      });
    }
  });

  // Save scroll position before any data updates
  const saveScrollPosition = () => {
    scrollPositionRef.current = {
      top: window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop,
      left: window.pageXOffset || document.documentElement.scrollLeft || document.body.scrollLeft,
    };
    lockScroll();
  };

  const fetchData = async (preserveScroll = false) => {
    try {
      // Save scroll position if requested
      if (preserveScroll) {
        saveScrollPosition();
      }
      
      // Don't set loading to true if preserving scroll
      if (!preserveScroll) {
        setLoading(true);
      }
      
      const [storiesRes, epicsRes, employeesRes, leavesRes, holidaysRes] = await Promise.all([
        storiesAPI.getAll(),
        epicsAPI.getAll(),
        employeesAPI.getAll(),
        leavesAPI.getAll(),
        holidaysAPI.getAll(),
      ]);
      
      // Update state in a batch to minimize re-renders
      setStories(storiesRes.data);
      setEpics(epicsRes.data);
      setEmployees(employeesRes.data);
      setLeaves(leavesRes.data);
      setHolidays(holidaysRes.data);
      
      // Fetch all iterations and PIs
      const allIterations = [];
      const pisRes = await pisAPI.getAll();
      setPis(pisRes.data);
      for (const pi of pisRes.data) {
        const iterRes = await iterationsAPI.getAll(pi.id);
        allIterations.push(...iterRes.data);
      }
      setIterations(allIterations);
    } catch (error) {
      setError('Failed to fetch data');
      console.error('Error fetching data:', error);
    } finally {
      if (!preserveScroll) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return {
    stories,
    setStories,
    epics,
    setEpics,
    employees,
    setEmployees,
    iterations,
    setIterations,
    pis,
    setPis,
    leaves,
    setLeaves,
    holidays,
    setHolidays,
    loading,
    error,
    fetchData,
    saveScrollPosition,
  };
};

