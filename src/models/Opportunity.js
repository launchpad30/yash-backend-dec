// src/models/Opportunity.js
// Job / micro-sprint posting - matches OpportunitiesView.jsx & ExploreView.jsx data shapes

import mongoose from 'mongoose';

// ── Sub-schema: Individual application (applicant card) ────────────
const applicantSchema = new mongoose.Schema(
  {
    userId:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    applicantId: { type: String, default: '' },     // e.g. "app-101"
    name:        { type: String, required: true, trim: true },
    role:        { type: String, trim: true },
    avatar:      { type: String, default: '' },
    avatarBg:    { type: String, default: 'bg-slate-100 text-slate-800' },
    matchScore:  { type: String, default: '95% Match' },
    appliedTime: { type: String, default: 'Recently' },
    status: {
      type: String,
      enum: ['reviewing', 'shortlisted', 'rejected', 'hired'],
      default: 'reviewing',
    },
    // Proof of work
    proofTitle:  { type: String, default: '' },
    githubUrl:   { type: String, default: '' },
    proposal:    { type: String, default: '' },
    experience:  { type: String, default: '' },
    turnaround:  { type: String, default: '' },
    bandwidth:   { type: String, default: '' },
    resumeFile:  { type: String, default: '' },
  },
  { timestamps: true }
);

// ── Main opportunity schema ─────────────────────────────────────────
const opportunitySchema = new mongoose.Schema(
  {
    slug: { type: String, trim: true, index: true }, // e.g. "job-1", "maxhome"

    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },

    title:    { type: String, required: true, trim: true, maxlength: 200 },
    company:  { type: String, required: true, trim: true },
    location: { type: String, trim: true, default: 'Remote' },

    logoText: { type: String, default: '' },
    logoBg:   { type: String, default: 'bg-slate-100 text-slate-800' },
    verified: { type: Boolean, default: false },

    escrow:      { type: String, default: '' },
    salary:      { type: String, default: '' },
    stipend:     { type: String, default: '' },
    description: { type: String, trim: true, default: '' },

    category: {
      type: String,
      enum: ['saved', 'in-progress', 'applied', 'interview', 'archived', 'all'],
      default: 'saved',
    },

    sprintScope: { type: String, default: '' },
    hoursWeekly: { type: String, default: '' },
    skillTag:    { type: String, default: '' },

    // Explore-view metadata
    companyName:    { type: String, default: '' },
    companyTagline: { type: String, default: '' },
    employees:      { type: String, default: '' },
    jobTitle:       { type: String, default: '' },
    workType:       { type: String, default: 'Remote' },
    roleCategory:   { type: String, default: 'Engineering' },
    requirements:   [{ type: String }],
    perks:          [{ type: String }],

    applicants: [applicantSchema],
    isActive:   { type: Boolean, default: true },
  },
  { timestamps: true }
);

opportunitySchema.index({ category: 1 });
opportunitySchema.index({ createdAt: -1 });
opportunitySchema.index({ title: 'text', company: 'text', description: 'text' });

export default mongoose.model('Opportunity', opportunitySchema);
