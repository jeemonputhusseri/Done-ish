const express = require('express');
const router = express.Router();
const { getDb } = require('../database/init');
const { getCapacityForIteration } = require('../utils/capacityCalculator');

// Get intelligent insights for dashboard
router.get('/', async (req, res) => {
  try {
    const db = getDb();
    const insights = {
      goingGood: [],
      goingBad: [],
      suggestions: [],
    };

    // Get active PI
    db.get("SELECT * FROM pis WHERE status = 'active' ORDER BY startDate DESC LIMIT 1", async (err, activePI) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }

      if (!activePI) {
        // No active PI - suggest creating one
        insights.goingBad.push({
          type: 'warning',
          title: 'No Active PI',
          message: 'No active Program Increment found. Consider creating and activating a PI to start planning.',
        });
        insights.suggestions.push({
          type: 'info',
          title: 'Get Started',
          message: 'Create your first Program Increment to begin planning iterations and assigning stories.',
        });
        res.json(insights);
        return;
      }

      // Get iterations for active PI
      db.all("SELECT * FROM iterations WHERE piId = ? ORDER BY iterationNumber", [activePI.id], async (err, iterations) => {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }

        // Get employees
        db.all("SELECT * FROM employees", async (err, employees) => {
          if (err) {
            res.status(500).json({ error: err.message });
            return;
          }

          // Get stories
          db.all("SELECT * FROM stories", async (err, stories) => {
            if (err) {
              res.status(500).json({ error: err.message });
              return;
            }

            // Analyze capacity
            const capacityIssues = [];
            const healthyCapacity = [];
            let totalOverAllocated = 0;
            let totalHealthy = 0;

            for (const iteration of iterations) {
              for (const employee of employees) {
                try {
                  const capacity = await getCapacityForIteration(employee.id, iteration.id);
                  if (capacity.utilizationPercentage > 100) {
                    totalOverAllocated++;
                    capacityIssues.push({
                      employee: employee.name,
                      iteration: `ITR${iteration.iterationNumber}`,
                      utilization: capacity.utilizationPercentage.toFixed(1),
                    });
                  } else if (capacity.utilizationPercentage >= 70 && capacity.utilizationPercentage <= 95) {
                    totalHealthy++;
                    healthyCapacity.push({
                      employee: employee.name,
                      iteration: `ITR${iteration.iterationNumber}`,
                      utilization: capacity.utilizationPercentage.toFixed(1),
                    });
                  }
                } catch (error) {
                  // Skip if error
                }
              }
            }

            // What's going good
            if (totalHealthy > 0) {
              insights.goingGood.push({
                type: 'success',
                title: 'Optimal Capacity Utilization',
                message: `${totalHealthy} employee-iteration combinations have healthy capacity utilization (70-95%).`,
              });
            }

            const completedStories = stories.filter(s => s.status === 'completed').length;
            const totalStories = stories.length;
            if (totalStories > 0) {
              const completionRate = (completedStories / totalStories) * 100;
              if (completionRate >= 50) {
                insights.goingGood.push({
                  type: 'success',
                  title: 'Good Story Completion',
                  message: `${completionRate.toFixed(0)}% of stories are completed (${completedStories}/${totalStories}).`,
                });
              }
            }

            if (iterations.length === 5) {
              insights.goingGood.push({
                type: 'success',
                title: 'Complete PI Structure',
                message: 'Your PI has the standard 5 iterations properly set up.',
              });
            }

            // What's going bad
            if (totalOverAllocated > 0) {
              insights.goingBad.push({
                type: 'error',
                title: 'Capacity Over-Allocation',
                message: `${totalOverAllocated} employee-iteration combinations are over-allocated (>100%). Consider redistributing work.`,
                details: capacityIssues.slice(0, 3), // Show first 3
              });
            }

            const unassignedStories = stories.filter(s => !s.iterationId && s.status !== 'completed').length;
            if (unassignedStories > 0) {
              insights.goingBad.push({
                type: 'warning',
                title: 'Unassigned Stories',
                message: `${unassignedStories} stories are not assigned to any iteration. Assign them to balance workload.`,
              });
            }

            const storiesWithoutEstimates = stories.filter(s => !s.estimatedHours && s.status !== 'completed').length;
            if (storiesWithoutEstimates > 0) {
              insights.goingBad.push({
                type: 'warning',
                title: 'Missing Estimates',
                message: `${storiesWithoutEstimates} stories don't have estimated hours. Add estimates for better capacity planning.`,
              });
            }

            // Intelligent suggestions
            if (capacityIssues.length > 0) {
              insights.suggestions.push({
                type: 'advice',
                title: 'Balance Workload',
                message: 'Consider moving some stories from over-allocated iterations to iterations with available capacity.',
              });
            }

            if (unassignedStories > 0) {
              insights.suggestions.push({
                type: 'question',
                title: 'Story Assignment',
                message: `Have you reviewed the ${unassignedStories} unassigned stories? They might need to be prioritized and assigned to iterations.`,
              });
            }

            const activeIterations = iterations.filter(i => {
              const now = new Date();
              const start = new Date(i.startDate);
              const end = new Date(i.endDate);
              return now >= start && now <= end;
            });

            if (activeIterations.length > 0) {
              insights.suggestions.push({
                type: 'info',
                title: 'Current Iteration',
                message: `You're currently in ITR${activeIterations[0].iterationNumber}. Review progress and adjust upcoming iterations if needed.`,
              });
            }

            // Check for stories with high priority but not started
            const highPriorityBacklog = stories.filter(
              s => s.priority <= 2 && s.status === 'backlog'
            ).length;
            if (highPriorityBacklog > 0) {
              insights.suggestions.push({
                type: 'advice',
                title: 'High Priority Items',
                message: `${highPriorityBacklog} high-priority stories are still in backlog. Consider scheduling them soon.`,
              });
            }

            // Check for employees with low utilization across all iterations
            const underutilizedEmployees = new Map(); // employeeId -> { name, iterations: [], avgUtilization, totalAvailableHours }
            const highPriorityUnassigned = stories.filter(s => 
              (s.priority <= 2 || s.epicPriority <= 2) && 
              s.status !== 'completed' && 
              s.status !== 'backlog' &&
              (!s.assigneeId || !s.iterationId)
            ).length;

            for (const iteration of iterations) {
              for (const employee of employees) {
                try {
                  const capacity = await getCapacityForIteration(employee.id, iteration.id);
                  if (capacity.utilizationPercentage < 70 && capacity.availableHours > 0) {
                    if (!underutilizedEmployees.has(employee.id)) {
                      underutilizedEmployees.set(employee.id, {
                        name: employee.name,
                        iterations: [],
                        totalUtilization: 0,
                        totalAvailableHours: 0,
                        totalRemainingHours: 0,
                      });
                    }
                    const empData = underutilizedEmployees.get(employee.id);
                    empData.iterations.push({
                      iteration: `ITR${iteration.iterationNumber}`,
                      utilization: capacity.utilizationPercentage.toFixed(1),
                      availableHours: capacity.availableHours.toFixed(1),
                      remainingHours: capacity.remainingHours.toFixed(1),
                    });
                    empData.totalUtilization += capacity.utilizationPercentage;
                    empData.totalAvailableHours += capacity.availableHours;
                    empData.totalRemainingHours += capacity.remainingHours;
                  }
                } catch (error) {
                  // Skip if error
                }
              }
            }

            // Add insights for underutilized employees
            if (underutilizedEmployees.size > 0) {
              const underutilizedList = Array.from(underutilizedEmployees.values()).map(emp => {
                const avgUtilization = (emp.totalUtilization / emp.iterations.length).toFixed(1);
                return `${emp.name} (${avgUtilization}% avg, ${emp.totalRemainingHours.toFixed(0)}h available)`;
              }).join(', ');

              insights.suggestions.push({
                type: 'question',
                title: 'Underutilized Team Members',
                message: `Some team members have low capacity utilization (<70%): ${underutilizedList}. Could they take on additional work or help with high-priority items?`,
                details: {
                  underutilizedCount: underutilizedEmployees.size,
                  highPriorityUnassigned: highPriorityUnassigned,
                  employees: Array.from(underutilizedEmployees.values()).map(emp => ({
                    name: emp.name,
                    avgUtilization: (emp.totalUtilization / emp.iterations.length).toFixed(1),
                    totalRemainingHours: emp.totalRemainingHours.toFixed(0),
                    iterations: emp.iterations,
                  })),
                },
              });

              // If there are high-priority unassigned items, suggest assigning them to underutilized members
              if (highPriorityUnassigned > 0) {
                insights.suggestions.push({
                  type: 'advice',
                  title: 'Assign High-Priority Items to Underutilized Members',
                  message: `${highPriorityUnassigned} high-priority (P1/P2) items are unassigned. Consider assigning them to underutilized team members first.`,
                });
              }
            }

            res.json(insights);
          });
        });
      });
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
