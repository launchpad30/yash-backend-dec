// src/admin/controllers/adminJourneyController.js
// Admin controller for Journey Management, 30-Day Task Breakdown, Submissions Evaluation & Stats

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// ============================================================================
// 1. Core 4 Sprint Roadmap Tasks (journey_tasks)
// ============================================================================
// GET /api/admin/journey/tasks
export const getJourneyTasks = asyncHandler(async (_req, res) => {
  const tasks = await adminService.getJourneyTasks();
  res.status(200).json({
    success: true,
    total: tasks.length,
    tasks,
  });
});

// GET /api/admin/journey/tasks/:id
export const getJourneyTaskById = asyncHandler(async (req, res) => {
  const task = await adminService.getJourneyTaskById(req.params.id);
  if (!task) {
    return res.status(404).json({ success: false, message: 'Journey sprint task not found' });
  }
  res.status(200).json({ success: true, task });
});

// POST /api/admin/journey/tasks
export const createJourneyTask = asyncHandler(async (req, res) => {
  const { title } = req.body;
  if (!title) {
    return res.status(400).json({ success: false, message: 'Task title is required' });
  }
  const task = await adminService.createJourneyTask(req.body);
  res.status(201).json({
    success: true,
    message: 'Sprint roadmap task created',
    task,
  });
});

// PUT /api/admin/journey/tasks/:id
export const updateJourneyTask = asyncHandler(async (req, res) => {
  const updated = await adminService.updateJourneyTask(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Sprint roadmap task updated',
    task: updated,
  });
});

// DELETE /api/admin/journey/tasks/:id
export const deleteJourneyTask = asyncHandler(async (req, res) => {
  const result = await adminService.deleteJourneyTask(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Sprint task deleted successfully',
    ...result,
  });
});

// ============================================================================
// 2. 30-Day Daily Missions & Task Breakdown (journey_subtasks)
// ============================================================================
// GET /api/admin/journey/subtasks
export const getJourneySubtasks = asyncHandler(async (req, res) => {
  const { taskId, day, status } = req.query;
  const subtasks = await adminService.getJourneySubtasks({ taskId, day, status });
  res.status(200).json({
    success: true,
    total: subtasks.length,
    subtasks,
  });
});

// GET /api/admin/journey/subtasks/:id
export const getJourneySubtaskById = asyncHandler(async (req, res) => {
  const subtask = await adminService.getJourneySubtaskById(req.params.id);
  if (!subtask) {
    return res.status(404).json({ success: false, message: 'Mission / subtask not found' });
  }
  res.status(200).json({ success: true, subtask });
});

// POST /api/admin/journey/subtasks
export const createJourneySubtask = asyncHandler(async (req, res) => {
  const { title, question } = req.body;
  if (!title || !question) {
    return res.status(400).json({ success: false, message: 'Subtask title and question are required' });
  }
  const subtask = await adminService.createJourneySubtask(req.body);
  res.status(201).json({
    success: true,
    message: 'Daily mission / subtask breakdown item created',
    subtask,
  });
});

// PUT /api/admin/journey/subtasks/:id
export const updateJourneySubtask = asyncHandler(async (req, res) => {
  const updated = await adminService.updateJourneySubtask(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Daily mission breakdown updated',
    subtask: updated,
  });
});

// DELETE /api/admin/journey/subtasks/:id
export const deleteJourneySubtask = asyncHandler(async (req, res) => {
  const result = await adminService.deleteJourneySubtask(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Mission breakdown item deleted',
    ...result,
  });
});

// ============================================================================
// 3. Proof of Work Submissions Review & Evaluation (journey_submissions)
// ============================================================================
// GET /api/admin/journey/submissions
export const getJourneySubmissions = asyncHandler(async (req, res) => {
  const { day, subtaskId, userId, status } = req.query;
  const submissions = await adminService.getJourneySubmissions({ day, subtaskId, userId, status });
  res.status(200).json({
    success: true,
    total: submissions.length,
    submissions,
  });
});

// GET /api/admin/journey/submissions/:id
export const getJourneySubmissionById = asyncHandler(async (req, res) => {
  const submission = await adminService.getJourneySubmissionById(req.params.id);
  if (!submission) {
    return res.status(404).json({ success: false, message: 'Submission not found' });
  }
  res.status(200).json({ success: true, submission });
});

// PATCH /api/admin/journey/submissions/:id/evaluate
export const evaluateJourneySubmission = asyncHandler(async (req, res) => {
  const { status, verified_by, verifiedBy, blocker_note, blockerNote } = req.body;
  const evaluated = await adminService.evaluateJourneySubmission(req.params.id, {
    status: status || 'completed',
    verified_by: verified_by || verifiedBy || req.user?.name || 'Verified by Venture Admin',
    blocker_note: blocker_note || blockerNote,
  });

  res.status(200).json({
    success: true,
    message: 'Founder proof of work submission evaluated and status updated',
    submission: evaluated,
  });
});

// DELETE /api/admin/journey/submissions/:id
export const deleteJourneySubmission = asyncHandler(async (req, res) => {
  const result = await adminService.deleteJourneySubmission(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Submission deleted successfully',
    ...result,
  });
});

// ============================================================================
// 4. Cohort Progress & Journey Stats (journey_stats)
// ============================================================================
// GET /api/admin/journey/stats
export const getJourneyStatsList = asyncHandler(async (_req, res) => {
  const statsList = await adminService.getJourneyStatsList();
  res.status(200).json({
    success: true,
    total: statsList.length,
    stats: statsList,
  });
});

// PUT /api/admin/journey/stats/:userId
export const updateJourneyStats = asyncHandler(async (req, res) => {
  const updated = await adminService.updateJourneyStats(req.params.userId, req.body);
  res.status(200).json({
    success: true,
    message: 'User journey stats updated successfully',
    stats: updated,
  });
});

