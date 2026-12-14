// src/admin/controllers/adminOpportunitiesController.js
// Admin controller for Opportunities Tracking & Applicants Management

import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/opportunities
export const getOpportunities = asyncHandler(async (req, res) => {
  const { category, search, verified, isActive, roleCategory } = req.query;
  const opportunities = await adminService.getOpportunities({
    category,
    search,
    verified,
    isActive,
    roleCategory,
  });

  res.status(200).json({
    success: true,
    total: opportunities.length,
    opportunities,
  });
});

// GET /api/admin/opportunities/:id
export const getOpportunityById = asyncHandler(async (req, res) => {
  const opportunity = await adminService.getOpportunityById(req.params.id);
  if (!opportunity) {
    return res.status(404).json({ success: false, message: 'Opportunity not found' });
  }
  res.status(200).json({ success: true, opportunity });
});

// POST /api/admin/opportunities
export const createOpportunity = asyncHandler(async (req, res) => {
  const { title, company } = req.body;
  if (!title || !company) {
    return res.status(400).json({ success: false, message: 'Title and company are required' });
  }

  const opportunity = await adminService.createOpportunity({
    ...req.body,
    posted_by: req.body.posted_by || req.user?.id || null,
  });

  res.status(201).json({
    success: true,
    message: 'Opportunity created successfully by admin',
    opportunity,
  });
});

// PUT /api/admin/opportunities/:id
export const updateOpportunity = asyncHandler(async (req, res) => {
  const updated = await adminService.updateOpportunity(req.params.id, req.body);
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Opportunity not found or update failed' });
  }
  res.status(200).json({
    success: true,
    message: 'Opportunity updated successfully',
    opportunity: updated,
  });
});

// DELETE /api/admin/opportunities/:id
export const deleteOpportunity = asyncHandler(async (req, res) => {
  const hardDelete = req.query.hard === 'true';
  const result = await adminService.deleteOpportunity(req.params.id, hardDelete);
  res.status(200).json({
    success: true,
    message: hardDelete ? 'Opportunity permanently deleted' : 'Opportunity deactivated',
    ...result,
  });
});

// GET /api/admin/applicants
export const getApplicants = asyncHandler(async (req, res) => {
  const { opportunity_id, status, stage, search } = req.query;
  const applicants = await adminService.getApplicants({
    opportunity_id,
    status,
    stage,
    search,
  });
  res.status(200).json({
    success: true,
    total: applicants.length,
    applicants,
  });
});

// GET /api/admin/applicants/:id
export const getApplicantById = asyncHandler(async (req, res) => {
  const applicant = await adminService.getApplicantById(req.params.id);
  if (!applicant) {
    return res.status(404).json({ success: false, message: 'Applicant not found' });
  }
  res.status(200).json({ success: true, applicant });
});

// PATCH /api/admin/applicants/:id/status
export const updateApplicantStatus = asyncHandler(async (req, res) => {
  const { status, stage, status_label, statusLabel, recruiter_note, recruiterNote } = req.body;
  const updated = await adminService.updateApplicantStatus(req.params.id, {
    status,
    stage,
    status_label: status_label || statusLabel,
    recruiter_note: recruiter_note || recruiterNote,
  });
  res.status(200).json({
    success: true,
    message: 'Applicant status and evaluation stage updated successfully',
    applicant: updated,
  });
});

