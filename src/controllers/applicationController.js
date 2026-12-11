import fs from 'fs';
import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// POST /api/applications/:opportunityId
export const submitApplication = asyncHandler(async (req, res) => {
  const { opportunityId } = req.params;
  const {
    name, role, location, employmentType,
    nameAndRole, proposal, proofLink, estimatedTurnaround, openBandwidth, bandwidth,
  } = req.body;

  const opp = await db.getOpportunityById(opportunityId);
  if (!opp) {
    return res.status(404).json({ success: false, message: 'Opportunity not found' });
  }

  let userName = name?.trim() || req.body?.organizationName?.trim();
  let userRole = role?.trim();

  if (!userName && nameAndRole) {
    userName = nameAndRole.includes('•') ? nameAndRole.split('•')[0].trim() : nameAndRole.trim();
    if (!userRole && nameAndRole.includes('•')) {
      userRole = nameAndRole.split('•')[1].trim();
    }
  }

  userName = userName || 'Candidate';
  // Role must match the posted opportunity role
  userRole = opp.role || opp.title || opp.job_title || userRole || 'Contributor';
  const candLocation = location?.trim() || 'Remote';
  const empType = employmentType || openBandwidth || bandwidth || 'Full-time';

  // Prevent author from applying to their own posted opportunity
  let currentUserId = req.user?.id || req.body?.userId || null;
  const currentUserEmail = (req.user?.email || req.body?.email || '').trim().toLowerCase() || null;
  if (!currentUserId && currentUserEmail) {
    try {
      const matchedUser = await db.getUserByEmail(currentUserEmail);
      if (matchedUser?.id) currentUserId = matchedUser.id;
    } catch { /* ignore */ }
  }

  const oppPosterEmail = (
    opp.postedByEmail || opp.posted_by_email || opp.authorEmail || opp.author_email || ''
  ).trim().toLowerCase();

  const isOwner =
    (currentUserEmail && oppPosterEmail && oppPosterEmail === currentUserEmail) ||
    (currentUserId && (String(opp.posted_by || '') === String(currentUserId) || String(opp.postedBy || '') === String(currentUserId)));

  if (isOwner) {
    return res.status(400).json({
      success: false,
      message: 'You cannot apply to an opportunity you posted. You are the author of this posting.',
    });
  }

  // Prevent duplicate applications by the same candidate on the same job
  const alreadyApplied = (opp.applicants || []).some((a) => {
    const aEmail = (a.email || '').trim().toLowerCase();
    const aUid = a.userId || a.user_id || null;
    if (currentUserEmail && aEmail && aEmail === currentUserEmail) return true;
    if (currentUserId && aUid && String(aUid) === String(currentUserId)) return true;
    return false;
  });

  if (alreadyApplied) {
    return res.status(409).json({
      success: false,
      message: 'You have already applied to this opportunity.',
    });
  }
  const initials = userName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

  let resumeFile = req.body?.resumeFile || req.body?.resumeUrl || '';
  let resumeUrl = req.body?.resumeUrl || req.body?.resumeFile || '';
  let resumeFileName = req.body?.resumeFileName || '';

  if (req.file) {
    resumeFileName = req.file.originalname || req.file.filename;
    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      const uploadRes = await db.uploadResumeFile(
        fileBuffer,
        req.file.originalname,
        req.file.mimetype,
        opportunityId
      );
      if (uploadRes?.publicUrl) {
        resumeFile = uploadRes.publicUrl;
        resumeUrl = uploadRes.publicUrl;
        resumeFileName = uploadRes.fileName || req.file.originalname;
        // Remove temporary local multer file once persisted in Supabase Storage
        try {
          fs.unlinkSync(req.file.path);
        } catch {
          // Ignore temp cleanup failure
        }
      } else {
        resumeFile = `/uploads/${req.file.filename}`;
        resumeUrl = `/uploads/${req.file.filename}`;
      }
    } catch (uploadErr) {
      console.warn('[applicationController] Resume upload to Supabase notice:', uploadErr.message);
      resumeFile = `/uploads/${req.file.filename}`;
      resumeUrl = `/uploads/${req.file.filename}`;
    }
  }

  const nowIso = new Date().toISOString();
  const newApplicant = {
    id: `app-${Date.now()}`,
    applicantId: `app-${Date.now()}`,
    userId: currentUserId,
    user_id: currentUserId,
    email: currentUserEmail,
    name: userName,
    role: userRole,
    location: candLocation,
    employmentType: empType,
    employment_type: empType,
    avatar: initials || 'LP',
    avatarBg: 'bg-indigo-100 text-indigo-800',
    matchScore: '96% Match',
    appliedTime: nowIso,
    created_at: nowIso,
    status: 'reviewing',
    proofTitle: proofLink || 'Submitted Application',
    githubUrl: proofLink?.startsWith('http') ? proofLink : '',
    proposal: proposal || '',
    experience: candLocation,
    turnaround: estimatedTurnaround || empType,
    bandwidth: empType,
    resumeFile: resumeFile,
    resumeUrl: resumeUrl,
    resumeFileName: resumeFileName,
  };

  const savedApplicant = await db.addApplicant(opportunityId, newApplicant);

  res.status(201).json({
    success: true,
    message: 'Application submitted successfully to Supabase',
    applicant: savedApplicant || newApplicant,
  });
});

// GET /api/applications/:opportunityId/status
export const getApplicationStatus = asyncHandler(async (req, res) => {
  const opp = await db.getOpportunityById(req.params.opportunityId);
  res.status(200).json({
    success: true,
    totalApplicants: opp?.applicants?.length || 0,
  });
});

// PATCH /api/applications/:appId/status
export const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { appId } = req.params;
  const { opportunityId, status, statusLabel, stage } = req.body;
  const result = await db.updateApplicantStatus(opportunityId || '', appId, status, statusLabel, stage);
  res.status(200).json({
    success: true,
    message: 'Application status updated',
    ...result,
  });
});
