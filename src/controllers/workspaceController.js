// src/controllers/workspaceController.js
// Dedicated controller for Workspace — Real DB Posted Jobs (strictly scoped by user email/id),
// Candidate Review (Shortlist / Interview / Decline), and Applicant-side Applications Tracking.

import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// Per-user saved jobs cache (keyed by email or userId)
const savedJobsByUser = new Map();

async function resolveWorkspaceUser(req) {
  let userId = req.user?.id || req.query?.userId || req.body?.postedBy || req.body?.posted_by || req.body?.userId || null;
  let email = (
    req.user?.email ||
    req.query?.email ||
    req.body?.authorEmail ||
    req.body?.postedByEmail ||
    req.body?.email ||
    ''
  ).trim().toLowerCase() || null;
  let name = req.user?.name || req.body?.author || null;

  if (email && !userId) {
    try {
      const found = await db.getUserByEmail(email);
      if (found) {
        userId = found.id || userId;
        name = name || found.name || null;
      }
    } catch {
      // Ignore lookup fallback
    }
  } else if (userId && !email) {
    try {
      const found = await db.getUserById(userId);
      if (found) {
        email = (found.email || '').trim().toLowerCase() || null;
        name = name || found.name || null;
      }
    } catch {
      // Ignore lookup fallback
    }
  }

  return { userId: userId ? String(userId) : null, email, name };
}

function isJobOwnedByUser(opp, ctx) {
  if (!opp || (!ctx.email && !ctx.userId)) return false;

  const oppEmail = (
    opp.postedByEmail ||
    opp.posted_by_email ||
    opp.authorEmail ||
    opp.author_email ||
    ''
  ).trim().toLowerCase();

  if (ctx.email && oppEmail && oppEmail === ctx.email) {
    return true;
  }

  const oppPosterId = opp.posted_by || opp.postedBy || null;
  if (ctx.userId && oppPosterId && String(oppPosterId) === String(ctx.userId)) {
    return true;
  }

  return false;
}

function isApplicantForUser(app, ctx) {
  if (!app || (!ctx.email && !ctx.userId)) return false;

  const appEmail = (app.email || '').trim().toLowerCase();
  if (ctx.email && appEmail && appEmail === ctx.email) {
    return true;
  }

  const appUserId = app.user_id || app.userId || null;
  if (ctx.userId && appUserId && String(appUserId) === String(ctx.userId)) {
    return true;
  }

  return false;
}

function normalizeStatusMeta(rawStatus, rawLabel) {
  const s = String(rawStatus || 'reviewing').trim().toLowerCase();
  if (s === 'shortlisted') {
    return {
      dbStatus: 'shortlisted',
      appStatus: 'shortlisted',
      label: rawLabel || 'Shortlisted',
      stage: 2,
      stageText: 'Stage 2 • Shortlisted by Founder',
    };
  }
  if (s === 'interview') {
    return {
      dbStatus: 'interview',
      appStatus: 'interview',
      label: rawLabel || 'Interview Scheduled',
      stage: 3,
      stageText: 'Stage 3 • Interview Scheduled',
    };
  }
  if (s === 'rejected' || s === 'declined') {
    return {
      dbStatus: 'rejected',
      appStatus: 'rejected',
      label: rawLabel || 'Declined',
      stage: 1,
      stageText: 'Application Declined',
    };
  }
  if (s === 'offer' || s === 'hired') {
    return {
      dbStatus: s,
      appStatus: 'offer',
      label: rawLabel || (s === 'hired' ? 'Hired' : 'Offer Extended'),
      stage: 4,
      stageText: 'Stage 4 • Offer Extended',
    };
  }
  return {
    dbStatus: 'reviewing',
    appStatus: 'in_review',
    label: rawLabel || 'Under Review',
    stage: 1,
    stageText: 'Stage 1 • Under Initial Review',
  };
}

function formatWorkspaceJob(o) {
  const applicants = (o.applicants || []).map((a) => {
    const meta = normalizeStatusMeta(a.status, a.statusLabel || a.status_label);
    return {
      id: a.applicantId || a.applicant_id || a.id,
      applicantId: a.applicantId || a.applicant_id || a.id,
      userId: a.userId || a.user_id || null,
      email: a.email || null,
      name: a.name || 'Candidate',
      role: a.role || 'Contributor',
      headline: a.role || 'Contributor',
      location: a.location || a.experience || 'Remote',
      avatar: a.avatar || (a.name ? a.name.slice(0, 2).toUpperCase() : 'CD'),
      avatarFallback: a.avatar || (a.name ? a.name.slice(0, 2).toUpperCase() : 'CD'),
      avatarBg: a.avatarBg || a.avatar_bg || '#DBEAFE',
      appliedAgo: a.appliedAgo || a.appliedTime || 'Recently',
      appliedDate: a.created_at
        ? new Date(a.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : a.appliedTime || 'Recently',
      status: meta.dbStatus,
      statusLabel: meta.label,
      stage: a.stage || meta.stage,
      note: a.proposal || a.experience || 'Applied for role',
      coverNote: a.proposal || '',
      experienceSummary: a.experience || a.proposal || '',
      resumeFileName: a.resumeFileName || a.resume_file_name || '',
      resumeUrl: a.resumeUrl || a.resume_url || a.resumeFile || '',
      portfolioUrl: a.githubUrl || a.github_url || '',
      githubUrl: a.githubUrl || a.github_url || '',
      skills: [],
    };
  });

  const tags = Array.isArray(o.requirements) && o.requirements.length > 0
    ? o.requirements
    : [o.skillTag || o.roleCategory || 'Engineering'].filter(Boolean);

  return {
    id: o.id || o.slug,
    _id: o._id || o.id,
    slug: o.slug || o.id,
    title: o.title || o.jobTitle || 'Opportunity',
    department: o.roleCategory || o.role_category || 'Engineering',
    company: o.company || o.companyName || 'Launchpad Startup',
    location: o.location || 'Remote',
    jobType: o.employmentType || o.workType || o.sprintScope || 'Full-time',
    salary: o.salary || o.escrow || 'Equity + Stipend',
    compensation: o.salary || o.escrow || 'Equity + Stipend',
    postedDate: o.postedDate || o.postedTime || 'Recently',
    status: o.isActive !== false ? 'active' : 'closed',
    statusLabel:
      o.isActive !== false
        ? applicants.length > 0
          ? `Active • ${applicants.length} Applicant${applicants.length === 1 ? '' : 's'}`
          : 'Active • Accepting Applications'
        : 'Closed',
    description: o.description || '',
    skills: tags,
    tags,
    postedBy: o.postedBy || o.posted_by || null,
    posted_by: o.posted_by || o.postedBy || null,
    postedByEmail: o.postedByEmail || o.posted_by_email || o.authorEmail || null,
    authorEmail: o.authorEmail || o.postedByEmail || o.posted_by_email || null,
    applicants,
  };
}

// GET /api/workspace
export const getWorkspaceData = asyncHandler(async (req, res) => {
  const ctx = await resolveWorkspaceUser(req);

  if (!ctx.email && !ctx.userId) {
    return res.status(200).json({
      success: true,
      postedJobs: [],
      applications: [],
      savedJobs: [],
    });
  }

  let allOpps = [];
  try {
    allOpps = (await db.getOpportunities()) || [];
  } catch (err) {
    console.warn('[Workspace] Error loading opportunities from DB:', err.message);
  }

  // 1. Strictly filter posted jobs belonging to this user's email / account
  const postedJobs = allOpps
    .filter((o) => isJobOwnedByUser(o, ctx))
    .map(formatWorkspaceJob);

  // 2. Strictly extract applications submitted by this user across all live jobs
  const applications = [];
  for (const opp of allOpps) {
    const matchedApps = (opp.applicants || []).filter((a) => isApplicantForUser(a, ctx));
    for (const app of matchedApps) {
      const meta = normalizeStatusMeta(app.status, app.statusLabel || app.status_label);
      const compName = opp.company || opp.companyName || 'Launchpad Startup';
      const appliedDateStr = app.created_at
        ? `Applied ${new Date(app.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}`
        : app.appliedTime || 'Applied recently';

      applications.push({
        id: app.applicantId || app.applicant_id || app.id,
        applicantId: app.applicantId || app.applicant_id || app.id,
        opportunityId: opp.id || opp.slug,
        roleTitle: opp.title || opp.jobTitle || app.role || 'Opportunity',
        role: opp.title || opp.jobTitle || app.role || 'Opportunity',
        title: opp.title || opp.jobTitle || 'Opportunity',
        companyName: compName,
        company: compName,
        location: opp.location || 'Remote',
        jobType: opp.employmentType || opp.workType || 'Full-time',
        salary: opp.salary || opp.escrow || 'Equity + Stipend',
        appliedDate: appliedDateStr,
        appliedTime: app.appliedTime || 'Recently',
        status: meta.appStatus,
        statusLabel: meta.label,
        stage: app.stage || meta.stage,
        stageText: meta.stageText,
        avatarText: opp.logoText || compName.slice(0, 2).toUpperCase(),
        avatarBg: '#EFF6FF',
        notes: app.proposal || opp.description || '',
        submissionDetails: {
          resume: app.resumeFileName || app.resume_file_name || '',
          resumeUrl: app.resumeUrl || app.resume_url || app.resumeFile || '',
          portfolio: app.githubUrl || app.github_url || '',
          experience: app.experience || app.location || '',
          note: app.proposal || '',
        },
      });
    }
  }

  const userKey = ctx.email || ctx.userId;
  const savedJobs = Array.from(savedJobsByUser.get(userKey) || []);

  res.status(200).json({
    success: true,
    postedJobs,
    applications,
    savedJobs,
  });
});

// POST /api/workspace/opportunities
export const publishOpportunity = asyncHandler(async (req, res) => {
  const ctx = await resolveWorkspaceUser(req);
  const {
    title,
    company,
    author,
    authorTag = 'Founder',
    department = 'Engineering',
    description,
    sprintScope = 'Full-time',
    hoursWeekly = 'Full-time',
    skillTag,
    salary,
    stipend,
    escrow,
    location = 'Remote',
    tags = [],
  } = req.body;

  if (!title?.trim()) {
    return res.status(400).json({ success: false, message: 'Job title is required.' });
  }

  const cleanTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const compName = (company || author || ctx.name || 'Launchpad Startup').trim();
  const compSalary = (salary || stipend || escrow || 'Equity + Stipend').trim();

  const createdOpp = await db.createOpportunity({
    title: title.trim(),
    job_title: title.trim(),
    company: compName,
    company_name: compName,
    location: location?.trim() || 'Remote',
    work_type: sprintScope || 'Full-time',
    employmentType: sprintScope || 'Full-time',
    role_category: department?.trim() || 'Engineering',
    roleCategory: department?.trim() || 'Engineering',
    escrow: compSalary,
    salary: compSalary,
    hours_weekly: hoursWeekly,
    skill_tag: skillTag || cleanTags[0] || department || 'Engineering',
    description: description?.trim() || `${title.trim()} at ${compName}`,
    requirements: cleanTags.length > 0 ? cleanTags : [department || 'Engineering'],
    posted_by: ctx.userId,
    postedBy: ctx.userId,
    posted_by_email: ctx.email,
    postedByEmail: ctx.email,
    author_email: ctx.email,
    authorEmail: ctx.email,
    author: author || ctx.name || compName,
    authorTag,
  });

  const formattedJob = formatWorkspaceJob(createdOpp);

  res.status(201).json({
    success: true,
    message: `Opportunity "${formattedJob.title}" published successfully.`,
    job: formattedJob,
    opportunity: createdOpp,
  });
});

// PATCH /api/workspace/opportunities/:id/applicants/:appId/status
export const updateWorkspaceApplicantStatus = asyncHandler(async (req, res) => {
  const { id, appId } = req.params;
  const { newStatus, newLabel, status, statusLabel } = req.body;
  const ctx = await resolveWorkspaceUser(req);

  const opp = await db.getOpportunityById(id);
  if (!opp) {
    return res.status(404).json({ success: false, message: 'Posted job not found.' });
  }

  if ((ctx.email || ctx.userId) && !isJobOwnedByUser(opp, ctx)) {
    return res.status(403).json({
      success: false,
      message: 'Only the owner of this job posting can review or update applicant status.',
    });
  }

  const meta = normalizeStatusMeta(newStatus || status || 'reviewing', newLabel || statusLabel);
  const dbResult = await db.updateApplicantStatus(
    opp._id || opp.id,
    appId,
    meta.dbStatus,
    meta.label,
    meta.stage
  );

  res.status(200).json({
    success: true,
    message: `Applicant status updated to ${meta.label}.`,
    applicant: {
      id: appId,
      status: meta.dbStatus,
      statusLabel: meta.label,
      stage: meta.stage,
      stageText: meta.stageText,
    },
    ...dbResult,
  });
});

// DELETE /api/workspace/applications/:id
export const withdrawApplication = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ctx = await resolveWorkspaceUser(req);
  const opportunityId = req.query?.opportunityId || req.body?.opportunityId || null;

  const result = await db.deleteApplicant(id, ctx.userId, {
    email: ctx.email,
    opportunityId,
  });

  if (result?.forbidden) {
    return res.status(403).json({
      success: false,
      message: 'You can only withdraw your own application.',
    });
  }

  if (!result?.deleted) {
    return res.status(404).json({
      success: false,
      message: 'Application not found or already withdrawn.',
    });
  }

  res.status(200).json({
    success: true,
    message: 'Application withdrawn successfully.',
    withdrawnId: id,
  });
});

// POST /api/workspace/saved/:id
export const toggleSavedJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ctx = await resolveWorkspaceUser(req);
  const userKey = ctx.email || ctx.userId || 'guest';

  if (!savedJobsByUser.has(userKey)) {
    savedJobsByUser.set(userKey, new Set());
  }
  const set = savedJobsByUser.get(userKey);
  const wasSaved = set.has(id);
  if (wasSaved) set.delete(id);
  else set.add(id);

  res.status(200).json({
    success: true,
    isSaved: !wasSaved,
    savedJobs: Array.from(set),
  });
});
