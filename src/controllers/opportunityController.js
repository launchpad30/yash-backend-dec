// src/controllers/opportunityController.js
// Dedicated controller for OpportunitiesView.jsx

import fs from 'fs';
import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { resolveOrgContext, isOriginalPoster } from '../services/orgRbacService.js';

// GET /api/opportunities
export const getOpportunities = asyncHandler(async (req, res) => {
  const { category, search, orgId, postedAs } = req.query;
  let opportunities = await db.getOpportunities({ category, search });
  if (orgId) {
    opportunities = opportunities.filter((o) => String(o.orgId || o.org_id || '') === String(orgId));
  }
  if (postedAs) {
    opportunities = opportunities.filter(
      (o) => String(o.postedAs || o.posted_as || 'personal').toLowerCase() === String(postedAs).toLowerCase()
    );
  }
  res.status(200).json({
    success: true,
    total: opportunities.length,
    opportunities,
  });
});

// GET /api/opportunities/:id
export const getOpportunityById = asyncHandler(async (req, res) => {
  const opportunity = await db.getOpportunityById(req.params.id);
  if (!opportunity) {
    return res.status(404).json({ success: false, message: 'Opportunity not found' });
  }
  res.status(200).json({ success: true, opportunity });
});

// POST /api/opportunities
export const createOpportunity = asyncHandler(async (req, res) => {
  let resumeFile = req.body?.resumeFile || req.body?.resume_file || req.body?.resumeUrl || req.body?.resume_url || '';
  let resumeFileName = req.body?.resumeFileName || req.body?.resume_file_name || '';

  if (req.file) {
    resumeFileName = req.file.originalname || req.file.filename;
    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      const uploadRes = await db.uploadResumeFile(
        fileBuffer,
        req.file.originalname,
        req.file.mimetype,
        'opportunities'
      );
      if (uploadRes?.publicUrl) {
        resumeFile = uploadRes.publicUrl;
        resumeFileName = uploadRes.fileName || req.file.originalname;
      } else {
        resumeFile = req.file.filename;
      }
    } catch (uploadErr) {
      console.warn('[opportunityController] Resume upload to Supabase notice:', uploadErr.message);
      resumeFile = req.file.filename;
    }
  }

  const rawPostedAs = String(req.body?.postedAs || req.body?.posted_as || 'personal').trim().toLowerCase();
  const postedAs = rawPostedAs === 'org' ? 'org' : 'personal';

  let resolvedOrgId = null;
  let resolvedOrgName = '';

  if (postedAs === 'org') {
    const orgCtx = await resolveOrgContext({
      user: req.user,
      orgId: req.body?.orgId || req.body?.org_id,
      orgName: req.body?.orgName || req.body?.org_name || req.body?.organizationName,
      payload: req.body || {},
    });

    if (!orgCtx.orgId && !orgCtx.orgName) {
      return res.status(400).json({
        success: false,
        message: 'Organization details are required when posting a role on behalf of an organization.',
      });
    }

    // Enforce D5 stage gate: Org job posting unlocks after Validation completion
    if (!orgCtx.isValidationComplete) {
      return res.status(403).json({
        success: false,
        message: 'Organization job posting unlocks after completing the Validation stage. Post as Personal until Validation is complete.',
      });
    }

    if (orgCtx.orgRole && !orgCtx.isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only Organization Owners or Co-Founders can post roles on behalf of an organization.',
      });
    }

    resolvedOrgId = orgCtx.orgId;
    resolvedOrgName = orgCtx.orgName;
  }

  const personalPosterLabel = req.user?.name || req.body?.author || 'Personal Builder';
  const compName =
    postedAs === 'org' && resolvedOrgName
      ? resolvedOrgName
      : (req.body?.company || req.body?.company_name || req.body?.companyName || req.body?.name || personalPosterLabel);
  const roleTitle = req.body?.role || req.body?.title || req.body?.job_title || req.body?.jobTitle || 'Opportunity';
  const location = req.body?.location || 'Remote';
  const employmentType = req.body?.employmentType || req.body?.employment_type || req.body?.work_type || req.body?.workType || req.body?.sprintScope || 'Full-time';
  const description = req.body?.description || req.body?.jobDescription || `${roleTitle} at ${compName}`;

  const opportunityData = {
    ...req.body,
    postedAs,
    posted_as: postedAs.toUpperCase(),
    orgId: resolvedOrgId,
    org_id: resolvedOrgId,
    orgName: resolvedOrgName,
    org_name: resolvedOrgName,
    company: compName,
    company_name: compName,
    title: roleTitle,
    job_title: roleTitle,
    role: roleTitle,
    location,
    description,
    work_type: employmentType,
    workType: employmentType,
    employment_type: employmentType,
    employmentType: employmentType,
    resume_file: resumeFile,
    resumeUrl: resumeFile,
    resumeFileName: resumeFileName,
    posted_by: req.user?.id || req.body?.posted_by || req.body?.postedBy || null,
    postedBy: req.user?.id || req.body?.posted_by || req.body?.postedBy || null,
    author: req.user?.name || req.body?.author || compName,
    authorEmail: req.user?.email || req.body?.authorEmail || req.body?.postedByEmail || null,
    postedByEmail: req.user?.email || req.body?.authorEmail || req.body?.postedByEmail || null,
    created_at: new Date().toISOString(),
  };
  const opportunity = await db.createOpportunity(opportunityData);
  res.status(201).json({
    success: true,
    message: 'Opportunity created successfully',
    opportunity,
  });
});

async function assertCanManageOpportunity(req, opportunity) {
  if (!req.user) return true;
  if (isOriginalPoster(opportunity, req.user)) return true;

  const oppOrgId = opportunity.orgId || opportunity.org_id || null;
  if (oppOrgId) {
    const orgCtx = await resolveOrgContext({
      user: req.user,
      orgId: oppOrgId,
      orgName: opportunity.orgName || opportunity.companyName,
      payload: { orgRole: req.body?.orgRole || req.headers['x-org-role'] },
    });
    if (orgCtx.isAdmin) return true;
  }
  return false;
}

// PATCH /api/opportunities/:id
export const updateOpportunity = asyncHandler(async (req, res) => {
  const existing = await db.getOpportunityById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Opportunity not found' });
  }
  const allowed = await assertCanManageOpportunity(req, existing);
  if (!allowed) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: only the original poster or host Org Owner/Co-Founder can update this role.',
    });
  }
  const updated = await db.updateOpportunity(req.params.id, req.body || {});
  res.status(200).json({ success: true, opportunity: updated });
});

// DELETE /api/opportunities/:id
export const deleteOpportunity = asyncHandler(async (req, res) => {
  const existing = await db.getOpportunityById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Opportunity not found' });
  }
  const allowed = await assertCanManageOpportunity(req, existing);
  if (!allowed) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: only the original poster or host Org Owner/Co-Founder can delete this role.',
    });
  }
  await db.deleteOpportunity(req.params.id);
  res.status(200).json({ success: true, id: req.params.id });
});

// PATCH /api/opportunities/:id/applicants/:appId/status
export const updateApplicantStatus = asyncHandler(async (req, res) => {
  const { id, appId } = req.params;
  if (req.user) {
    const existing = await db.getOpportunityById(id);
    if (existing) {
      const allowed = await assertCanManageOpportunity(req, existing);
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: only the host Org Owner/Co-Founder or original poster can manage applicants.',
        });
      }
    }
  }
  const { status, statusLabel, stage } = req.body;
  const result = await db.updateApplicantStatus(id, appId, status, statusLabel, stage);
  res.status(200).json({
    success: true,
    message: 'Applicant status updated successfully in Supabase',
    ...result,
  });
});
