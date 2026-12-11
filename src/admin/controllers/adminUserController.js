// src/admin/controllers/adminUserController.js
// Admin controller for User Profile Management, Roles & Early Access Waitlist

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/users
export const getUsers = asyncHandler(async (req, res) => {
  const { role, track, cohortDay, search, is_bot, isBot } = req.query;
  const isBotFilter = is_bot !== undefined ? is_bot : isBot;
  const users = await adminService.getUsers({ role, track, cohortDay, search, is_bot: isBotFilter });
  res.status(200).json({
    success: true,
    total: users.length,
    users,
  });
});

// GET /api/admin/users/:id
export const getUserById = asyncHandler(async (req, res) => {
  const user = await adminService.getUserById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }
  res.status(200).json({ success: true, user });
});

// POST /api/admin/users
export const createUser = asyncHandler(async (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ success: false, message: 'Name and email are required' });
  }
  const user = await adminService.createUser(req.body);
  res.status(201).json({
    success: true,
    message: 'User created successfully by admin',
    user,
  });
});

// PUT /api/admin/users/:id
export const updateUser = asyncHandler(async (req, res) => {
  const updated = await adminService.updateUser(req.params.id, req.body);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'User not found or update failed' });
  }
  res.status(200).json({
    success: true,
    message: 'User profile updated successfully',
    user: updated,
  });
});

// PATCH /api/admin/users/:id/role
export const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!role) {
    return res.status(400).json({ success: false, message: 'Role is required (e.g. Builder, Founder, Mentor, Admin)' });
  }
  const updated = await adminService.updateUser(req.params.id, { role });
  res.status(200).json({
    success: true,
    message: `User role updated to ${role}`,
    user: updated,
  });
});


// PATCH /api/admin/users/:id/bot-status
export const toggleUserBotStatus = asyncHandler(async (req, res) => {
  const { is_bot, isBot } = req.body;
  const targetStatus = is_bot !== undefined ? Boolean(is_bot) : Boolean(isBot);
  const updated = await adminService.toggleUserBotStatus(req.params.id, targetStatus);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'User not found or update failed' });
  }
  res.status(200).json({
    success: true,
    message: `User flagged as ${targetStatus ? 'BOT' : 'REAL'} successfully`,
    user: updated,
  });
});

// DELETE /api/admin/users/:id
export const deleteUser = asyncHandler(async (req, res) => {
  const result = await adminService.deleteUser(req.params.id);
  res.status(200).json({
    success: true,
    message: 'User deleted successfully',
    ...result,
  });
});

// GET /api/admin/waitlist
export const getWaitlist = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const subscribers = await adminService.getWaitlist({ status, search });
  res.status(200).json({
    success: true,
    total: subscribers.length,
    subscribers,
  });
});

// PATCH /api/admin/waitlist/:id/status
export const updateWaitlistStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) {
    return res.status(400).json({ success: false, message: 'Status is required (e.g. pending, approved, invited, rejected)' });
  }
  const updated = await adminService.updateWaitlistStatus(req.params.id, status);
  res.status(200).json({
    success: true,
    message: `Waitlist subscriber status updated to ${status}`,
    subscriber: updated,
  });
});

