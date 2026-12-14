// src/admin/routes/index.js
// Master Admin Router aggregating all 8 Core Admin Features

import express from 'express';
import adminAuthRoutes from './adminAuthRoutes.js';
import adminOpportunitiesRoutes from './adminOpportunitiesRoutes.js';
import adminIdeaRoutes from './adminIdeaRoutes.js';
import adminCommunityRoutes from './adminCommunityRoutes.js';
import adminUserRoutes from './adminUserRoutes.js';
import adminCommentRoutes from './adminCommentRoutes.js';
import adminGuidanceRoutes from './adminGuidanceRoutes.js';
import adminMentoringRoutes from './adminMentoringRoutes.js';
import adminJourneyRoutes from './adminJourneyRoutes.js';
import adminDashboardRoutes from './adminDashboardRoutes.js';
import adminPurchaseRoutes from './adminPurchaseRoutes.js';
import adminInvestorRoutes from './adminInvestorRoutes.js';

const router = express.Router();

// 0. Auth (login / logout) — no adminKey required here
router.use('/auth', adminAuthRoutes);

// 1. Opportunities Tracking & Applicants
router.use('/opportunities', adminOpportunitiesRoutes);

// 2. Idea Evaluation & Management (Founder Access)
router.use('/ideas', adminIdeaRoutes);

// 3. Community Post Management & Moderation
router.use('/community', adminCommunityRoutes);

// 4. User Profile Management & Waitlist
router.use('/users', adminUserRoutes);

// 5. Comments Moderation & Official Replies
router.use('/comments', adminCommentRoutes);

// 6. Guidance (AI & Build Mentor Sessions)
router.use('/guidance', adminGuidanceRoutes);

// 7. Mentoring (1:1 Sessions & Direct Messaging)
router.use('/mentoring', adminMentoringRoutes);

// 8. Journey Management & 30-Day Task Breakdown (Roadmap, Missions, Submissions, Stats)
router.use('/journey', adminJourneyRoutes);

// 9. Service Purchases & Automated Confirmation Emails
router.use('/purchases', adminPurchaseRoutes);

// 10. Investor Interest Review & Approvals
router.use('/investor-interests', adminInvestorRoutes);

// Aggregated Dashboard & Overview
router.use('/dashboard', adminDashboardRoutes);

export default router;

