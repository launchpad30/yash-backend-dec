import 'dotenv/config';
// src/config/supabase.js
// Supabase client and data access adapter for Launchpad 2.0

import { createClient } from '@supabase/supabase-js';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { rankCommunityPosts } from '../services/feedRankingService.js';

export function toUuid(str) {
  if (!str) return '00000000-0000-0000-0000-000000000001';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str)) {
    return str;
  }
  const hash = crypto.createHash('md5').update(String(str)).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
}

const __currentDir = path.dirname(fileURLToPath(import.meta.url));
const MESSAGES_FILE = fs.existsSync(path.resolve(__currentDir, '../../data/messages_store.json'))
  ? path.resolve(__currentDir, '../../data/messages_store.json')
  : path.join(process.cwd(), 'data', 'messages_store.json');

function loadPersistedMessages() {
  try {
    if (!fs.existsSync(path.dirname(MESSAGES_FILE))) {
      fs.mkdirSync(path.dirname(MESSAGES_FILE), { recursive: true });
    }
    if (fs.existsSync(MESSAGES_FILE)) {
      const raw = fs.readFileSync(MESSAGES_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Store] Could not load persisted messages:', e.message);
  }
  return [];
}

function savePersistedMessages(convs) {
  try {
    if (!fs.existsSync(path.dirname(MESSAGES_FILE))) {
      fs.mkdirSync(path.dirname(MESSAGES_FILE), { recursive: true });
    }
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(convs, null, 2), 'utf8');
  } catch (e) {
    console.warn('[Store] Could not save persisted messages:', e.message);
  }
}

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseKey &&
  supabaseKey.length > 20 &&
  !supabaseUrl.includes('your-project') &&
  !supabaseKey.includes('your-supabase')
);

// ── Cloudflare R2 Client Configuration ───────────────────────────────────────
export const isR2Configured = Boolean(
  process.env.R2_ACCOUNT_ID &&
  process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY
);

export const R2_BUCKET_NAME = (process.env.R2_BUCKET_NAME || 'launchpad-media').trim();
export const R2_PUBLIC_BASE_URL = (process.env.R2_PUBLIC_BASE_URL || 'https://pub-958126dc53e7462fa18b62845cd7918c.r2.dev').trim().replace(/\/+$/, '');

export const r2Client = isR2Configured
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
      },
    })
  : null;

if (isR2Configured) {
  console.log(`[Cloudflare R2] ✅ Client configured for bucket: ${R2_BUCKET_NAME}`);
}

import https from 'https';

const customSupabaseFetch = async (url, options = {}) => {
  try {
    return await fetch(url, options);
  } catch (directErr) {
    // Direct connection/DNS resolution failed, fallback to direct IP routing
    return new Promise((resolve, reject) => {
      try {
        const parsed = new URL(url);
        const isSupabase = parsed.hostname.includes('supabase.co');
        const hostname = isSupabase ? '104.18.38.10' : parsed.hostname;

        const headers = {};
        if (options.headers && typeof options.headers.entries === 'function') {
          for (const [k, v] of options.headers.entries()) {
            headers[k] = v;
          }
        } else if (options.headers) {
          Object.assign(headers, options.headers);
        }

        if (isSupabase) {
          headers['Host'] = parsed.hostname;
        }

        const req = https.request({
          hostname,
          port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: options.method || 'GET',
          headers,
          servername: isSupabase ? parsed.hostname : undefined
        }, (res) => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('end', () => {
            const buffer = Buffer.concat(chunks);
            const isNoContent = res.statusCode === 204 || res.statusCode === 205 || res.statusCode === 304;
            const responseBody = isNoContent ? null : buffer;
            const response = new Response(responseBody, {
              status: res.statusCode,
              statusText: res.statusMessage,
              headers: new Headers(res.headers)
            });
            resolve(response);
          });
        });
        req.on('error', () => {
          reject(directErr);
        });
        if (options.body) {
          if (typeof options.body === 'string' || Buffer.isBuffer(options.body)) {
            req.write(options.body);
          } else if (options.body instanceof Uint8Array) {
            req.write(Buffer.from(options.body));
          }
        }
        req.end();
      } catch (e) {
        reject(directErr);
      }
    });
  }
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
    global: { fetch: customSupabaseFetch },
    auth: { persistSession: false }
  })
  : null;

if (isSupabaseConfigured) {
  console.log(`[Supabase] ✅ Live project connected: ${supabaseUrl}`);
} else {
  console.log(`[Supabase] ℹ️ Project URL: ${supabaseUrl || 'Not configured'}`);
  console.log('[Supabase] 🔑 To connect live: paste your SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY into .env');
  console.log('[Supabase] 🛡️ Running with preloaded mock database store in the meantime.');
}

// ── In-Memory Store — real data populated dynamically by user actions ──
export const mockStore = {
  users: [
    {
      id: 'f0000000-0000-0000-0000-000000000001',
      name: 'Launchpad Founder',
      email: 'founder@launchpad.build',
      avatar: 'LF',
      avatar_bg: 'bg-indigo-100 text-indigo-800',
      role: 'Founder',
      project_name: 'Venture Build',
      cohort_day: 1,
      open_bandwidth_hours: 10,
      skills: ['Product', 'Engineering'],
      track: 'Engineering',
      is_bot: true,
      isBot: true,
    }
  ],
  botUsers: [],
  opportunities: [],
  servicePurchases: [],

  communityPosts: [
    {
      "id": "e4fac561-1ecb-48e0-96e7-1cbe70561624",
      "postId": 1791878751344,
      "type": "milestones",
      "author": {
        "name": "Launchpad Official",
        "role": "Verified Official Account",
        "avatar": "LP",
        "avatarBg": "bg-primary text-primary-foreground font-bold",
        "isVerified": false
      },
      "author_name": "Launchpad Official",
      "author_role": "Verified Official Account",
      "author_avatar": "LP",
      "author_avatar_bg": "bg-primary text-primary-foreground font-bold",
      "tag": "",
      "tag_color": "hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden",
      "title": "Launchpad Founder Showcase — Official Platform Overview",
      "content": "",
      "meta_notice": "",
      "media_url": "https://pub-958126dc53e7462fa18b62845cd7918c.r2.dev/community-media/videos/lauchpad.mp4",
      "media_type": "video",
      "media_name": "lauchpad.mp4",
      "time": "Recently",
      "likes": 42,
      "liked_by": [],
      "comments": [],
      "is_bot": true,
      "isBot": true
    }
  ],

  conversations: loadPersistedMessages() || [],

  ideas: [
    {
      id: 'idea-1001',
      submissionId: 'idea-1001',
      fullName: 'Alex Morgan',
      email: 'alex.morgan@founder.build',
      phone: '+1 (555) 382-9910',
      city: 'San Francisco, CA',
      roleDescription: 'Entrepreneur',
      skills: ['Building things', 'Design'],
      hasBuiltBefore: 'Yes, 1-2 projects',
      pastBuildNote: 'Built an MVP inventory tracker for regional coffee roasters.',
      originStory: 'I kept seeing independent mechanics and small shop owners lose hours every week tracking customer work orders on loose paper clipboards.',
      originSource: 'Watching others',
      actionsTaken: ['Talking to people', 'Drafted sketches'],
      problemStatement: 'Small automotive service shops lack a clean tablet-first dispatch tool that syncs customer approvals in real time, causing $1,200/mo in unbilled labor.',
      painLevel: 4,
      hasSpokenToUsers: 'Yes, 5+ people',
      spokenToUsersNote: 'Interviewed 8 shop owners who confirmed this as their top weekly bottleneck.',
      solutionDescription: 'A frictionless touch-screen tablet workflow where mechanics tap to log labor, photos, and parts. Customers get instant SMS approval links with one-tap digital signature.',
      needsMost: ['Technical help', 'People to test with'],
      biggestWorry: 'Ensuring older shop mechanics adopt tablet taps without reverting to paper notes.',
      audienceScale: 'My city or community',
      wouldPay: "Yes, they'd pay",
      thirtyDayPlan: 'Talk to 20 shop owners in my metro area, sketch the tablet UI flows, and get 5 pilot shops to test a live rough prototype with actual customer orders.',
      status: 'under-review',
      createdAt: '2026-10-06T10:00:00.000Z',
      updatedAt: '2026-10-06T10:00:00.000Z',
    },
    {
      id: 'idea-1002',
      submissionId: 'idea-1002',
      fullName: 'Tara Krishnan',
      email: 'tara.krishnan@healthai.io',
      phone: '+91 98450 12345',
      city: 'Bengaluru, India',
      roleDescription: 'Engineer',
      skills: ['Code / Engineering', 'Product strategy'],
      hasBuiltBefore: 'First time founder',
      pastBuildNote: '',
      originStory: 'Noticed rural clinic nurses spending 45 minutes entering duplicate patient records between government portals and clinic register notebooks.',
      originSource: 'Personal frustration',
      actionsTaken: ['Talking to people', 'Built prototype'],
      problemStatement: 'Primary care providers in tier-2 clinics experience massive administrative burnout from dual-entry reporting that delays clinical interventions.',
      painLevel: 5,
      hasSpokenToUsers: 'Yes, 5+ people',
      spokenToUsersNote: 'Shadowed 6 nurses across two government hospitals.',
      solutionDescription: 'An offline-first voice-to-form mobile companion that transcribes consultation notes into HL7/FHIR compliant medical summaries with zero cloud lag.',
      needsMost: ['Advisors / Mentors', 'Capital / Angels'],
      biggestWorry: 'Regulatory data compliance and regional dialect nuances.',
      audienceScale: 'Entire country',
      wouldPay: "Yes, they'd pay",
      thirtyDayPlan: 'Deploy in 3 clinics, validate 1,000 voice audio samples, and benchmark accuracy across Kannada and English clinic terms.',
      status: 'accepted',
      createdAt: '2026-10-05T14:30:00.000Z',
      updatedAt: '2026-10-05T14:30:00.000Z',
    },
  ],
};

// ── Data Formatting & Compatibility Layer ─────────────────────────────────
export function formatApplicant(app) {
  if (!app) return null;
  const resumeRaw = app.resume_file || app.resumeFile || app.resumeUrl || app.resume_url || '';
  const isHttpUrl = typeof resumeRaw === 'string' && /^https?:\/\//i.test(resumeRaw);
  const isLocalUploadPath = typeof resumeRaw === 'string' && resumeRaw.startsWith('/uploads/');
  const supabasePublicBase = process.env.SUPABASE_URL
    ? `${process.env.SUPABASE_URL.trim().replace(/\/+$/, '')}/storage/v1/object/public`
    : '';
  const fallbackUrl = !resumeRaw
    ? ''
    : isLocalUploadPath
      ? resumeRaw
      : supabasePublicBase
        ? `${supabasePublicBase}/resumes/${resumeRaw}`
        : `/uploads/${resumeRaw}`;
  const resumeUrl = isHttpUrl ? resumeRaw : fallbackUrl;
  const resumeFileName = app.resume_file_name || app.resumeFileName || (
    resumeRaw ? decodeURIComponent(resumeRaw.split('/').pop().replace(/^\d+-/, '')) : ''
  );

  const candLocation = app.location || app.experience || 'Remote';
  const empType = app.employment_type || app.employmentType || app.bandwidth || 'Full-time';

  const rawTime = app.created_at || app.applied_time || app.appliedTime;
  const friendlyTime = formatRelativeTime(rawTime);

  return {
    id: app.applicant_id || app.id,
    applicantId: app.applicant_id || app.id,
    userId: app.user_id || app.userId || null,
    user_id: app.user_id || app.userId || null,
    email: app.email || null,
    name: app.name,
    role: app.role || 'Contributor',
    location: candLocation,
    employmentType: empType,
    employment_type: empType,
    avatar: app.avatar || 'LP',
    avatarBg: app.avatar_bg || app.avatarBg || 'bg-purple-100 text-purple-800',
    matchScore: app.match_score || app.matchScore || '95% Match',
    appliedTime: friendlyTime,
    appliedAgo: friendlyTime,
    created_at: app.created_at || app.applied_time || null,
    status: app.status || 'reviewing',
    stage: app.stage || 1,
    statusLabel: app.status_label || app.statusLabel || (
      app.status === 'shortlisted' ? 'Shortlisted' :
        app.status === 'interview' ? 'Interview Scheduled' :
          app.status === 'rejected' ? 'Not Selected' :
            app.status === 'offer' ? 'Offer Extended' :
              app.status === 'hired' ? 'Hired' : 'Under Review'
    ),
    proofTitle: app.proof_title || app.proofTitle || 'Submitted Proof',
    githubUrl: app.github_url || app.githubUrl || '',
    proposal: app.proposal || '',
    experience: candLocation,
    turnaround: app.turnaround || empType,
    bandwidth: empType,
    resumeFile: resumeRaw,
    resumeUrl: resumeUrl || resumeRaw,
    resumeFileName: resumeFileName,
    applicant_id: app.applicant_id || app.id,
    avatar_bg: app.avatar_bg || app.avatarBg || 'bg-purple-100 text-purple-800',
    match_score: app.match_score || app.matchScore || '95% Match',
    applied_time: app.applied_time || app.appliedTime || 'Recently',
    proof_title: app.proof_title || app.proofTitle || '',
    github_url: app.github_url || app.githubUrl || '',
    resume_file: resumeRaw,
    resume_url: resumeUrl || resumeRaw,
    resume_file_name: resumeFileName,
  };
}

export function formatOpportunity(opp) {
  if (!opp) return null;
  const rawApplicants = opp.applicants || [];
  const formattedApplicants = rawApplicants.map(formatApplicant);

  let friendlyPosted = 'Just now';
  if (opp.created_at) {
    const diffMs = Date.now() - new Date(opp.created_at).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffMins < 5) friendlyPosted = 'Just now';
    else if (diffMins < 60) friendlyPosted = `${diffMins}m ago`;
    else if (diffHours < 24) friendlyPosted = `${diffHours}h ago`;
    else friendlyPosted = `${diffDays}d ago`;
  }

  const compName = opp.company || opp.company_name || opp.companyName || 'Launchpad Labs';
  const roleName = opp.job_title || opp.jobTitle || opp.title || opp.role || 'Opportunity';
  const empType = opp.employment_type || opp.employmentType || opp.work_type || opp.workType || opp.sprint_scope || opp.sprintScope || 'Full-time';

  const resumeRaw = opp.resume_file || opp.resumeFile || (
    opp.description && (
      opp.description.startsWith('http') ||
      opp.description.includes('/resumes/') ||
      opp.description.includes('/uploads/') ||
      opp.description.endsWith('.pdf') ||
      opp.description.endsWith('.doc') ||
      opp.description.endsWith('.docx')
    ) ? opp.description : ''
  );
  const isResumeHttp = typeof resumeRaw === 'string' && resumeRaw.startsWith('http');
  const baseStorageUrl = process.env.R2_PUBLIC_BASE_URL || (process.env.SUPABASE_URL ? `${process.env.SUPABASE_URL}/storage/v1/object/public` : '');
  const fallbackResumeUrl = resumeRaw && baseStorageUrl
    ? `${baseStorageUrl}/resumes/${resumeRaw}`
    : '';
  const resumeUrl = isResumeHttp ? resumeRaw : fallbackResumeUrl || resumeRaw;
  const resumeFileName = opp.resume_file_name || opp.resumeFileName || (
    resumeRaw ? resumeRaw.split('/').pop().replace(/^\d+-/, '') : ''
  );

  const cleanDescription = (opp.description && !opp.description.startsWith('http') && !opp.description.includes('/resumes/'))
    ? opp.description
    : `${roleName} at ${compName}`;

  return {
    id: opp.slug || opp.id,
    _id: opp.id,
    slug: opp.slug || opp.id,
    title: roleName,
    role: roleName,
    company: compName,
    companyName: compName,
    companyTagline: opp.company_tagline || opp.companyTagline || cleanDescription.slice(0, 80) || 'Active cohort project',
    location: opp.location || 'Remote',
    postedTime: opp.posted_time || opp.postedTime || friendlyPosted,
    postedDate: friendlyPosted,
    created_at: opp.created_at || null,
    category: opp.category || 'saved',
    logoText: opp.logo_text || opp.logoText || (compName ? compName.slice(0, 3).toUpperCase() : 'LP'),
    logoBg: opp.logo_bg || opp.logoBg || 'bg-slate-100 text-slate-800',
    verified: Boolean(opp.verified),
    escrow: opp.escrow || '₹40,000',
    salary: opp.escrow || '₹40,000',
    description: cleanDescription,
    sprintScope: empType,
    hoursWeekly: opp.hours_weekly || opp.hoursWeekly || empType,
    skillTag: opp.skill_tag || opp.skillTag || empType,
    employees: opp.employees || '5-15 Employees',
    jobTitle: roleName,
    workType: empType,
    work_type: empType,
    employmentType: empType,
    employment_type: empType,
    resumeFile: resumeRaw,
    resume_file: resumeRaw,
    resumeUrl: resumeUrl || resumeRaw,
    resume_url: resumeUrl || resumeRaw,
    resumeFileName: resumeFileName,
    resume_file_name: resumeFileName,
    roleCategory: opp.role_category || opp.roleCategory || 'Engineering',
    requirements: Array.isArray(opp.requirements) && opp.requirements.length > 0 ? opp.requirements : [empType],
    perks: Array.isArray(opp.perks) && opp.perks.length > 0 ? opp.perks : ['Direct Milestone Stipend', 'Direct Founder Mentorship'],
    applicants: formattedApplicants,
    posted_by: opp.posted_by || opp.postedBy || null,
    postedBy: opp.posted_by || opp.postedBy || null,
    posted_by_email: opp.posted_by_email || opp.postedByEmail || opp.author_email || opp.authorEmail || null,
    postedByEmail: opp.posted_by_email || opp.postedByEmail || opp.author_email || opp.authorEmail || null,
    author_email: opp.author_email || opp.authorEmail || opp.posted_by_email || opp.postedByEmail || null,
    authorEmail: opp.author_email || opp.authorEmail || opp.posted_by_email || opp.postedByEmail || null,
    author: opp.author || opp.posted_by_name || compName,
    postedAs: String(opp.posted_as || opp.postedAs || 'PERSONAL').toLowerCase() === 'org' ? 'org' : 'personal',
    posted_as: String(opp.posted_as || opp.postedAs || 'PERSONAL').toUpperCase() === 'ORG' ? 'ORG' : 'PERSONAL',
    orgId: opp.org_id || opp.orgId || null,
    org_id: opp.org_id || opp.orgId || null,
    orgName: opp.org_name || opp.orgName || (String(opp.posted_as || opp.postedAs || '').toLowerCase() === 'org' ? compName : ''),
    org_name: opp.org_name || opp.orgName || '',
    // Database compatibility aliases
    company_name: compName,
    company_tagline: opp.company_tagline || opp.companyTagline || '',
    logo_text: opp.logo_text || opp.logoText || '',
    logo_bg: opp.logo_bg || opp.logoBg || '',
    sprint_scope: empType,
    hours_weekly: opp.hours_weekly || opp.hoursWeekly || '',
    skill_tag: opp.skill_tag || opp.skillTag || '',
    job_title: roleName,
    work_type: empType,
  };
}

export function formatRelativeTime(dateStr) {
  if (!dateStr) return 'Recently';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec <= 0) return 'Just now';
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  if (diffSec < 1209600) return '1w ago';
  if (diffSec < 2419200) return '2w ago';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}


export const KNOWN_COMMUNITY_PROFILES = {
  'Liam Zhao': {
    role: 'Solo Builder @ FormForge',
    avatar: 'LZ',
    avatarBg: 'bg-blue-100 text-blue-800 border border-blue-300',
    isMentor: false,
  },
  'Elena Rostova': {
    role: 'Founder & AI Engineer @ HyperQuery',
    avatar: 'ER',
    avatarBg: 'bg-indigo-100 text-indigo-800 border border-indigo-300',
    isMentor: false,
  },
  'Kavita Sundaram': {
    role: 'Co-Founder & Product Lead @ PulseGrid',
    avatar: 'KS',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    isMentor: false,
  },
  'Zainab Al-Mansoor': {
    role: 'Founder & Cloud Architect @ OpsPilot',
    avatar: 'ZM',
    avatarBg: 'bg-amber-100 text-amber-800 border border-amber-300',
    isMentor: false,
  },
  'Mateo Morales': {
    role: 'Growth & PLG Lead @ CohortSync',
    avatar: 'MM',
    avatarBg: 'bg-rose-100 text-rose-800 border border-rose-300',
    isMentor: false,
  },
  'Daniel O\'Connor': {
    role: 'Full-Stack Dev @ AuditTrail',
    avatar: 'DO',
    avatarBg: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
    isMentor: false,
  },

  'Nikhil Verma': {
    role: 'Lead Presenter @ Showcase Sessions',
    avatar: 'NV',
    avatarBg: 'bg-blue-100 text-blue-800 border border-blue-300',
    isMentor: false,
  },
  'Tanvi Kulkarni': {
    role: 'Video Pipeline Engineer @ StreamSync',
    avatar: 'TK',
    avatarBg: 'bg-violet-100 text-violet-800 border border-violet-300',
    isMentor: false,
  },
  'Siddharth Rao': {
    role: 'Founder @ DevPulse Media',
    avatar: 'SR',
    avatarBg: 'bg-amber-100 text-amber-800 border border-amber-300',
    isMentor: false,
  },
  'Tara Sen': {
    role: 'UI/UX Motion Architect @ PrismFlow',
    avatar: 'TS',
    avatarBg: 'bg-pink-100 text-pink-800 border border-pink-300',
    isMentor: false,
  },
  'Kabir Deshmukh': {
    role: 'Principal Performance Mentor',
    avatar: 'KD',
    avatarBg: 'bg-orange-100 text-orange-800 border border-orange-300',
    isMentor: true,
  },
  'Ishaan Kapoor': {
    role: 'AI Telemetry Lead @ AgentMesh',
    avatar: 'IK',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    isMentor: false,
  },
  'Zoya Sheikh': {
    role: 'Founder & CEO @ CloudAudit',
    avatar: 'ZS',
    avatarBg: 'bg-red-100 text-red-800 border border-red-300',
    isMentor: false,
  },
  'Rishi Nambiar': {
    role: 'Distributed State Lead @ SyncWave',
    avatar: 'RN',
    avatarBg: 'bg-teal-100 text-teal-800 border border-teal-300',
    isMentor: false,
  },
  'Dr. Neha Choudhury': {
    role: 'Health Data Architect @ BioPulse',
    avatar: 'NC',
    avatarBg: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
    isMentor: false,
  },
  'Amitav Sengupta': {
    role: 'Fintech Settlement Lead @ KuberPay',
    avatar: 'AS',
    avatarBg: 'bg-yellow-100 text-yellow-800 border border-yellow-300',
    isMentor: false,
  },

  'Vikram Mehta': {
    role: 'Cohort Mentor & Technical Architect',
    avatar: 'VM',
    avatarBg: 'bg-amber-100 text-amber-800 border border-amber-300',
    isMentor: true,
  },
  'Priya Patel': {
    role: 'AI Systems Lead @ NeuroFlow',
    avatar: 'PP',
    avatarBg: 'bg-purple-100 text-purple-700 border border-purple-200',
    isMentor: false,
  },
  'Sneha Reddy': {
    role: 'Founder & CEO @ MedPulse',
    avatar: 'SR',
    avatarBg: 'bg-rose-100 text-rose-700 border border-rose-200',
    isMentor: false,
  },
  'Rohan Gupta': {
    role: 'Full-Stack Builder @ DevRocket',
    avatar: 'RG',
    avatarBg: 'bg-blue-100 text-blue-700 border border-blue-200',
    isMentor: false,
  },
  'Ananya Iyer': {
    role: 'Growth Lead @ SaaSify',
    avatar: 'AI',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    isMentor: false,
  },
  'Arjun Nair': {
    role: 'Infra Lead @ CloudSync',
    avatar: 'AN',
    avatarBg: 'bg-indigo-100 text-indigo-700 border border-indigo-200',
    isMentor: false,
  },
  'Divya Krishnan': {
    role: 'CV Lead @ VisionForge',
    avatar: 'DK',
    avatarBg: 'bg-teal-100 text-teal-800 border border-teal-200',
    isMentor: false,
  },
  'Marcus Oyelaran': {
    role: 'Design Systems Engineer',
    avatar: 'MO',
    avatarBg: 'bg-purple-100 text-purple-700 border border-purple-200',
    isMentor: false,
  },
  'Aarav Sharma': {
    role: 'Edge Systems & ML Engineer',
    avatar: 'AS',
    avatarBg: 'bg-indigo-100 text-indigo-700 border border-indigo-200',
    isMentor: false,
  },
  'Kenji Watanabe': {
    role: 'Audio DSP Specialist',
    avatar: 'KW',
    avatarBg: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
    isMentor: false,
  },
  'Meera Iyer (Angel)': {
    role: 'Angel Investor & Advisor',
    avatar: 'MI',
    avatarBg: 'bg-pink-100 text-pink-700 border border-pink-200',
    isMentor: true,
  },
  'Elena Rostova': {
    role: 'Frontend Architect',
    avatar: 'ER',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    isMentor: false,
  },
  'Alex Morgan': {
    role: 'Founder @ Fieldnote Labs',
    avatar: 'AM',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    isMentor: false,
  },
  'Launchpad Official': {
    role: 'Verified Official Account',
    avatar: 'LP',
    avatarBg: 'bg-primary text-primary-foreground font-bold',
    isMentor: false,
  },
  'Maya Chen': {
    role: 'Founder @ VoiceDraft (Week 1)',
    avatar: 'MC',
    avatarBg: 'bg-amber-100 text-amber-800 border border-amber-300',
    isMentor: false,
  },
  'Aryan Joshi': {
    role: 'Solo Builder @ StreamLog (Week 1)',
    avatar: 'AJ',
    avatarBg: 'bg-blue-100 text-blue-800 border border-blue-300',
    isMentor: false,
  },
  'Tara Sengupta': {
    role: 'Founder @ RetainKit (Week 1)',
    avatar: 'TS',
    avatarBg: 'bg-purple-100 text-purple-800 border border-purple-300',
    isMentor: false,
  },
  'Rhea Pillai': {
    role: 'Solo Dev @ SchemaCraft (Week 1)',
    avatar: 'RP',
    avatarBg: 'bg-violet-100 text-violet-800 border border-violet-300',
    isMentor: false,
  },
  'Kabir Rastogi': {
    role: 'Co-Founder @ PulseBoard (Week 2)',
    avatar: 'KR',
    avatarBg: 'bg-rose-100 text-rose-800 border border-rose-300',
    isMentor: false,
  },
  'Shreya Mallick': {
    role: 'Founder @ EscrowForge (Week 2)',
    avatar: 'SM',
    avatarBg: 'bg-emerald-100 text-emerald-800 border border-emerald-300',
    isMentor: false,
  },
  'Devansh Kapur': {
    role: 'Solo Builder @ AgentMetrics (Week 2)',
    avatar: 'DK',
    avatarBg: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
    isMentor: false,
  },
  'Tanishq Varma': {
    role: 'Systems Lead @ LocalIndex (Week 2)',
    avatar: 'TV',
    avatarBg: 'bg-teal-100 text-teal-800 border border-teal-300',
    isMentor: false,
  },
};

export function getCommunityUserProfile(authorId, authorName) {
  if (authorName && KNOWN_COMMUNITY_PROFILES[authorName]) {
    return KNOWN_COMMUNITY_PROFILES[authorName];
  }
  const cleanName = (authorName || 'Cohort Builder').trim();
  const initials = cleanName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'CB';

  return {
    role: cleanName.toLowerCase().includes('mentor') ? 'Cohort Mentor' : 'Cohort Builder',
    avatar: initials,
    avatarBg: 'bg-primary/15 text-primary border border-primary/25',
    isMentor: cleanName.toLowerCase().includes('mentor'),
  };
}

export function formatPost(post, currentUserId = null) {
  if (!post) return null;
  const r2Base = (process.env.R2_PUBLIC_BASE_URL || 'https://pub-958126dc53e7462fa18b62845cd7918c.r2.dev').replace(/\/+$/, '');
  let rawAvatar = post.author_avatar || (post.author && typeof post.author === 'object' ? post.author.avatar : null) || '';
  if (typeof rawAvatar === 'string' && rawAvatar.includes('supabase.co/storage/v1/object/public/')) {
    rawAvatar = rawAvatar.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//, `${r2Base}/`);
  }

  const authorObj = post.author && typeof post.author === 'object' ? {
    ...post.author,
    avatar: rawAvatar || post.author.avatar || 'CB',
    avatarBg: post.author.avatarBg || post.author_avatar_bg || 'bg-primary/10 text-primary',
  } : {
    name: post.author_name || 'Cohort Builder',
    role: post.author_role || 'Contributor',
    avatar: rawAvatar || (post.author_name ? post.author_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) : 'CB'),
    avatarBg: post.author_avatar_bg || 'bg-primary/10 text-primary',
  };

  const postCreatedMs = post.created_at ? new Date(post.created_at).getTime() : Date.now();
  const rawComments = post.community_comments || post.comments || [];
  const comments = rawComments.map((c) => {
    let cAvatar = c.author_avatar || c.avatar || '';
    if (typeof cAvatar === 'string' && cAvatar.includes('supabase.co/storage/v1/object/public/')) {
      cAvatar = cAvatar.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//, `${r2Base}/`);
    }
    return {
      id: c.id,
      author: c.author_name || (typeof c.author === 'string' ? c.author : c.author?.name) || 'Anonymous',
      authorAvatar: cAvatar,
      author_avatar: cAvatar,
      text: c.text,
      time: c.time || (c.created_at ? formatRelativeTime(c.created_at) : 'Recently'),
      createdAt: c.created_at || null,
      is_bot: Boolean(c.is_bot ?? c.isBot ?? false),
      isBot: Boolean(c.is_bot ?? c.isBot ?? false),
    };
  });

  const userUuid = currentUserId ? toUuid(currentUserId) : null;
  const likedByList = Array.isArray(post.liked_by) ? post.liked_by : [];
  const isLiked = userUuid ? likedByList.includes(userUuid) : false;

  const LEGACY_LV_ID_MAP = {
    2011: 'post-collab-1',
    2012: 'post-official-1',
    2013: 'post-mentor-1',
    2014: 'post-learning-1',
    2015: 'post-proof-1',
    2016: 'post-demoday-1',
    2017: 'post-collab-2',
    2018: 'post-growth-1',
    2019: 'post-checklist-1',
    2020: 'post-visionforge-1',
  };
  const mappedId = (post.post_id && LEGACY_LV_ID_MAP[post.post_id])
    ? LEGACY_LV_ID_MAP[post.post_id]
    : (post.id || post.post_id || `post-${Date.now()}`);

  return {
    id: mappedId,
    postId: post.post_id || post.id,
    uuid: post.id,
    authorId: post.author_id || post.authorId || post.author?.id || null,
    authorEmail: post.author_email || post.authorEmail || post.author?.email || null,
    type: post.type || 'learnings',
    author: authorObj,
    authorName: authorObj.name,
    authorRole: authorObj.role,
    authorAvatar: authorObj.avatar,
    authorAvatarBg: authorObj.avatarBg,
    tag: post.tag || post.category || 'FIELD LEARNING',
    category: post.category || (post.tag && !/^(field\s*learning|milestone|proof|collab|help)$/i.test(post.tag) ? post.tag : null),
    tagColor: post.tag_color || post.tagColor || 'text-emerald-700 bg-emerald-50 border-emerald-200',
    title: post.title,
    content: post.content,
    metaNotice: post.meta_notice || post.metaNotice || '',
    mediaUrl: (() => {
      let u = post.media_url || post.mediaUrl || null;
      if (u && typeof u === 'string' && u.includes('supabase.co/storage/v1/object/public/')) {
        const r2Base = process.env.R2_PUBLIC_BASE_URL || 'https://pub-958126dc53e7462fa18b62845cd7918c.r2.dev';
        return u.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//, `${r2Base.replace(/\/+$/, '')}/`);
      }
      return u;
    })(),
    mediaType: post.media_type || post.mediaType || (post.media_url || post.mediaUrl ? (/\.(mp4|webm|mov|mkv|ogg)$/i.test(post.media_url || post.mediaUrl) ? 'video' : 'image') : null),
    mediaName: post.media_name || post.mediaName || null,
    time: post.time || (post.created_at ? formatRelativeTime(post.created_at) : 'Recently'),
    createdAt: post.created_at || null,
    created_at: post.created_at || null,
    likes: typeof post.likes === 'number' ? post.likes : likedByList.length,
    likedBy: likedByList,
    isLiked,
    comments,
    tags: Array.isArray(post.tags) && post.tags.length > 0 ? post.tags : (post.tag ? [post.tag] : []),
    authorStage: post.author_stage || post.authorStage || (authorObj.role?.toLowerCase().includes('traction') ? 3 : authorObj.role?.toLowerCase().includes('mvp') ? 2 : authorObj.role?.toLowerCase().includes('scale') ? 4 : 1),
    tag_color: post.tag_color || post.tagColor || '',
    meta_notice: post.meta_notice || post.metaNotice || '',
    media_url: (() => {
      let u = post.media_url || post.mediaUrl || null;
      if (u && typeof u === 'string' && u.includes('supabase.co/storage/v1/object/public/')) {
        const r2Base = process.env.R2_PUBLIC_BASE_URL || 'https://pub-958126dc53e7462fa18b62845cd7918c.r2.dev';
        return u.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//, `${r2Base.replace(/\/+$/, '')}/`);
      }
      return u;
    })(),
    media_type: post.media_type || post.mediaType || null,
    media_name: post.media_name || post.mediaName || null,
    is_bot: Boolean(post.is_bot ?? post.isBot ?? false),
    isBot: Boolean(post.is_bot ?? post.isBot ?? false),
    postedAs: String(post.posted_as || post.postedAs || 'PERSONAL').toLowerCase() === 'org' ? 'org' : 'personal',
    posted_as: String(post.posted_as || post.postedAs || 'PERSONAL').toUpperCase() === 'ORG' ? 'ORG' : 'PERSONAL',
    orgId: post.org_id || post.orgId || null,
    org_id: post.org_id || post.orgId || null,
    orgName: post.org_name || post.orgName || '',
    org_name: post.org_name || post.orgName || '',
    status: (() => {
      const s = String(post.status || 'published').trim().toLowerCase().replace(/\s+/g, '_');
      if (s === 'draft' || s === 'pending_approval' || s === 'rejected' || s === 'published') return s;
      if (s === 'pending') return 'pending_approval';
      return 'published';
    })(),
    approvedBy: post.approved_by || post.approvedBy || null,
    approvedAt: post.approved_at || post.approvedAt || null,
    rejectionReason: post.rejection_reason || post.rejectionReason || '',
  };
}

export function isUserParticipant(conv, currentUserParam) {
  if (!conv || !currentUserParam) return false;

  const uid = typeof currentUserParam === 'object' && currentUserParam?.id ? String(currentUserParam.id).trim().toLowerCase() : null;
  const uemail = typeof currentUserParam === 'object' && currentUserParam?.email ? String(currentUserParam.email).trim().toLowerCase() : null;
  const uname = typeof currentUserParam === 'object' && currentUserParam?.name
    ? String(currentUserParam.name).trim().toLowerCase()
    : (typeof currentUserParam === 'string' && currentUserParam.trim() ? currentUserParam.trim().toLowerCase() : null);

  // If user has no id, email, or name, cannot match
  if (!uid && !uemail && !uname) return false;

  // If conversation was declined, do not show to the recipient who declined it
  if (conv.status === 'declined') {
    const cReqToId = conv.requestedToId || conv.requested_to_id || conv.recipientId || conv.recipient_id ? String(conv.requestedToId || conv.requested_to_id || conv.recipientId || conv.recipient_id).trim().toLowerCase() : null;
    const cReqToEmail = conv.requestedToEmail || conv.requested_to_email || conv.recipientEmail || conv.recipient_email ? String(conv.requestedToEmail || conv.requested_to_email || conv.recipientEmail || conv.recipient_email).trim().toLowerCase() : null;
    const cReqToName = conv.requestedToName || conv.requested_to_name || conv.recipientName || conv.recipient_name ? String(conv.requestedToName || conv.requested_to_name || conv.recipientName || conv.recipient_name).trim().toLowerCase() : null;
    if (uid && cReqToId && uid === cReqToId) return false;
    if (uemail && cReqToEmail && uemail === cReqToEmail) return false;
    if (uname && cReqToName && uname === cReqToName) return false;
  }

  // 1. Check participants array by ID, Email, or Name
  if (Array.isArray(conv.participants) && conv.participants.length > 0) {
    const found = conv.participants.some((p) => {
      const pId = String(p.id || p._id || '').trim().toLowerCase();
      const pEmail = String(p.email || '').trim().toLowerCase();
      const pName = String(p.name || '').trim().toLowerCase();
      if (uid && pId && pId === uid) return true;
      if (uemail && pEmail && pEmail === uemail) return true;
      if (uname && pName && pName === uname) return true;
      return false;
    });
    if (found) return true;
  }

  // 2. Check participantIds
  if (Array.isArray(conv.participantIds) && uid) {
    if (conv.participantIds.some((id) => String(id).trim().toLowerCase() === uid)) return true;
  }

  // 3. Check participantEmails
  if (Array.isArray(conv.participantEmails) && uemail) {
    if (conv.participantEmails.some((em) => String(em).trim().toLowerCase() === uemail)) return true;
  }

  // 3b. Check participantNames
  if (Array.isArray(conv.participantNames) && uname) {
    if (conv.participantNames.some((nm) => String(nm).trim().toLowerCase() === uname)) return true;
  }

  // 4. Check direct recipientId / senderId / recipientEmail / senderEmail / names on conversation
  const cRecipId = conv.recipientId || conv.recipient_id ? String(conv.recipientId || conv.recipient_id).trim().toLowerCase() : null;
  const cSenderId = conv.senderId || conv.sender_id ? String(conv.senderId || conv.sender_id).trim().toLowerCase() : null;
  const cRecipEmail = conv.recipientEmail || conv.recipient_email ? String(conv.recipientEmail || conv.recipient_email).trim().toLowerCase() : null;
  const cSenderEmail = conv.senderEmail || conv.sender_email ? String(conv.senderEmail || conv.sender_email).trim().toLowerCase() : null;
  const cRecipName = conv.recipientName || conv.recipient_name ? String(conv.recipientName || conv.recipient_name).trim().toLowerCase() : null;
  const cSenderName = conv.senderName || conv.sender_name ? String(conv.senderName || conv.sender_name).trim().toLowerCase() : null;

  if (uid && (cRecipId === uid || cSenderId === uid)) return true;
  if (uemail && (cRecipEmail === uemail || cSenderEmail === uemail)) return true;
  if (uname && (cRecipName === uname || cSenderName === uname)) return true;

  // 4b. Check message request fields (requestedById / requestedToId / names)
  const cReqById = conv.requestedById || conv.requested_by_id ? String(conv.requestedById || conv.requested_by_id).trim().toLowerCase() : null;
  const cReqToId = conv.requestedToId || conv.requested_to_id ? String(conv.requestedToId || conv.requested_to_id).trim().toLowerCase() : null;
  const cReqByEmail = conv.requestedByEmail || conv.requested_by_email ? String(conv.requestedByEmail || conv.requested_by_email).trim().toLowerCase() : null;
  const cReqToEmail = conv.requestedToEmail || conv.requested_to_email ? String(conv.requestedToEmail || conv.requested_to_email).trim().toLowerCase() : null;
  const cReqByName = conv.requestedByName || conv.requested_by_name ? String(conv.requestedByName || conv.requested_by_name).trim().toLowerCase() : null;
  const cReqToName = conv.requestedToName || conv.requested_to_name ? String(conv.requestedToName || conv.requested_to_name).trim().toLowerCase() : null;

  if (uid && (cReqById === uid || cReqToId === uid)) return true;
  if (uemail && (cReqByEmail === uemail || cReqToEmail === uemail)) return true;
  if (uname && (cReqByName === uname || cReqToName === uname)) return true;

  // 5. Fallback: check messages array if user sent any message in this conversation
  if (Array.isArray(conv.messages) && conv.messages.length > 0) {
    const hasMsg = conv.messages.some((m) => {
      const mId = m.sender_id || m.senderId ? String(m.sender_id || m.senderId).trim().toLowerCase() : null;
      const mEmail = m.sender_email || m.senderEmail ? String(m.sender_email || m.senderEmail).trim().toLowerCase() : null;
      const mName = m.sender_name || m.sender ? String(m.sender_name || m.sender).trim().toLowerCase() : null;
      if (uid && mId && mId === uid) return true;
      if (uemail && mEmail && mEmail === uemail) return true;
      if (uname && mName && (mName === uname || mName.includes(uname) || uname.includes(mName))) return true;
      return false;
    });
    if (hasMsg) return true;
  }

  // 6. Check context_anchor or escrow_room (handles rows where partner is identified in context_anchor or escrow_room)
  if (conv.context_anchor && typeof conv.context_anchor === 'string') {
    const caLower = conv.context_anchor.toLowerCase();
    if (uname && (caLower.includes(uname) || uname.includes(caLower))) return true;
    if (uemail && caLower.includes(uemail)) return true;
    if (uid && caLower.includes(uid)) return true;
  }
  if (conv.escrow_room && typeof conv.escrow_room === 'string') {
    const erLower = conv.escrow_room.toLowerCase();
    if (uname && (erLower.includes(uname) || uname.includes(erLower))) return true;
    if (uemail && erLower.includes(uemail)) return true;
    if (uid && erLower.includes(uid)) return true;
  }

  return false;
}

export function formatConversation(conv, currentUserParam = null) {
  if (!conv) return null;

  const currentUserId = typeof currentUserParam === 'object' && currentUserParam?.id ? String(currentUserParam.id).trim().toLowerCase() : null;
  const currentUserName = typeof currentUserParam === 'object' && currentUserParam?.name ? String(currentUserParam.name).trim().toLowerCase() : (typeof currentUserParam === 'string' && currentUserParam.trim() ? currentUserParam.trim().toLowerCase() : null);
  const currentUserEmail = typeof currentUserParam === 'object' && currentUserParam?.email ? String(currentUserParam.email).trim().toLowerCase() : null;

  // Resolve the "other" participant in the conversation
  let partner = null;
  if (Array.isArray(conv.participants) && conv.participants.length > 0) {
    partner = conv.participants.find((p) => {
      const pId = String(p.id || p._id || '').trim().toLowerCase();
      const pEmail = String(p.email || '').trim().toLowerCase();
      if (currentUserId && pId && pId === currentUserId) return false;
      if (currentUserEmail && pEmail && pEmail === currentUserEmail) return false;
      return true;
    });
  }

  let resolvedName = conv.name || conv.context_anchor || 'Conversation';
  let resolvedSubtitle = conv.subtitle || '';
  let resolvedAvatar = conv.avatar || 'LP';
  let resolvedAvatarBg = conv.avatar_bg || conv.avatarBg || 'bg-slate-100 text-slate-700';
  let resolvedRecipientId = conv.recipientId || null;
  let resolvedRecipientEmail = conv.recipientEmail || null;

  if (partner) {
    resolvedName = partner.name || resolvedName;
    resolvedSubtitle = partner.role || partner.subtitle || resolvedSubtitle;
    resolvedAvatar = partner.avatar && !partner.avatar.startsWith('http') ? partner.avatar : (resolvedName.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'CO');
    resolvedAvatarBg = partner.avatarBg || resolvedAvatarBg;
    resolvedRecipientId = partner.id || resolvedRecipientId;
    resolvedRecipientEmail = partner.email || resolvedRecipientEmail;
  } else if (conv.recipientName && conv.senderName && currentUserName) {
    if (conv.recipientName.toLowerCase() === currentUserName) {
      resolvedName = conv.senderName;
      resolvedSubtitle = conv.senderRole || conv.subtitle || 'Collaborator';
      resolvedAvatar = conv.senderName.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'CO';
      resolvedRecipientId = conv.senderId || null;
    } else {
      resolvedName = conv.recipientName;
      resolvedSubtitle = conv.subtitle || 'Collaborator';
      resolvedAvatar = conv.recipientName.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'CO';
      resolvedRecipientId = conv.recipientId || null;
    }
  }

  if (resolvedSubtitle && typeof resolvedSubtitle === 'string') {
    if (resolvedSubtitle.toLowerCase().startsWith('regarding:')) {
      resolvedSubtitle = resolvedSubtitle.replace(/^regarding:\s*/i, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    }
    const subLower = resolvedSubtitle.toLowerCase();
    if (subLower.includes('sprint room') || subLower.includes('sprint discussion') || subLower === resolvedName.toLowerCase()) {
      resolvedSubtitle = '';
    }
  }

  const rawMessages = conv.messages || [];
  const messages = rawMessages.map((m) => {
    const sender = m.sender_name || m.sender || 'Collaborator';
    const senderId = String(m.sender_id || m.senderId || '').trim().toLowerCase();
    const senderEmail = String(m.sender_email || m.senderEmail || '').trim().toLowerCase();
    const senderNameLower = sender.trim().toLowerCase();

    let isSelf = false;
    if (currentUserId && senderId && senderId === currentUserId) {
      isSelf = true;
    } else if (currentUserEmail && senderEmail && senderEmail === currentUserEmail) {
      isSelf = true;
    } else if (m.isSelf !== undefined && !currentUserId && !currentUserEmail) {
      isSelf = Boolean(m.isSelf);
    }

    return {
      id: m.id || ('msg-' + Date.now()),
      sender,
      sender_name: sender,
      sender_id: m.sender_id || m.senderId || null,
      senderId: m.sender_id || m.senderId || null,
      sender_email: m.sender_email || m.senderEmail || null,
      sender_avatar: m.sender_avatar || m.senderAvatar || null,
      sender_avatar_url: m.sender_avatar_url || m.senderAvatarUrl || null,
      sender_avatar_bg: m.sender_avatar_bg || m.senderAvatarBg || null,
      isSelf,
      text: m.text || '',
      time: m.time || (m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently'),
      read: m.read !== undefined ? m.read : true,
      created_at: m.created_at || new Date().toISOString(),
    };
  });

  messages.sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
  const lastMsgText = conv.last_message || conv.lastMessage || (messages.length > 0 ? messages[messages.length - 1].text : '');

  // Authorization / Request Status (Instagram-style Message Request flow)
  const status = conv.status || 'accepted';
  const requestedById = conv.requestedById || conv.requested_by_id || conv.senderId || null;
  const requestedByName = conv.requestedByName || conv.requested_by_name || conv.senderName || null;
  const requestedByEmail = conv.requestedByEmail || conv.requested_by_email || conv.senderEmail || null;
  const requestedToId = conv.requestedToId || conv.requested_to_id || conv.recipientId || null;
  const requestedToName = conv.requestedToName || conv.requested_to_name || conv.recipientName || null;
  const requestedToEmail = conv.requestedToEmail || conv.requested_to_email || conv.recipientEmail || null;

  let isRequester = false;
  let isRecipient = false;
  if (currentUserId) {
    if (requestedById && String(requestedById).trim().toLowerCase() === currentUserId) isRequester = true;
    if (requestedToId && String(requestedToId).trim().toLowerCase() === currentUserId) isRecipient = true;
  }
  if (!isRequester && !isRecipient && currentUserEmail) {
    if (requestedByEmail && String(requestedByEmail).trim().toLowerCase() === currentUserEmail) isRequester = true;
    if (requestedToEmail && String(requestedToEmail).trim().toLowerCase() === currentUserEmail) isRecipient = true;
  }
  if (!isRequester && !isRecipient && currentUserName) {
    if (requestedByName && String(requestedByName).trim().toLowerCase() === currentUserName) isRequester = true;
    if (requestedToName && String(requestedToName).trim().toLowerCase() === currentUserName) isRecipient = true;
  }

  return {
    id: conv.slug || conv.id,
    convId: conv.id,
    name: resolvedName,
    displayName: resolvedName,
    subtitle: resolvedSubtitle,
    subtitleColor: conv.subtitle_color || conv.subtitleColor || 'text-slate-500',
    avatar: resolvedAvatar,
    avatarBg: resolvedAvatarBg,
    contextAnchor: '',
    escrowRoom: '',
    lastMessage: lastMsgText,
    last_message: lastMsgText,
    last_message_at: conv.last_message_at || conv.lastMessageAt || new Date().toISOString(),
    messages,
    participants: conv.participants || [],
    participantIds: conv.participantIds || [],
    participantNames: conv.participantNames || [],
    participantEmails: conv.participantEmails || [],
    recipientId: resolvedRecipientId,
    recipientEmail: resolvedRecipientEmail,
    recipientName: resolvedName,
    context_anchor: conv.context_anchor || conv.contextAnchor || '',
    escrow_room: conv.escrow_room || conv.escrowRoom || '',
    status,
    requestedById,
    requestedByName,
    requestedByEmail,
    requestedToId,
    requestedToName,
    requestedToEmail,
    isRequester,
    isRecipient,
  };
}

export function formatUser(u) {
  if (!u) return null;
  const r2Base = (process.env.R2_PUBLIC_BASE_URL || 'https://pub-958126dc53e7462fa18b62845cd7918c.r2.dev').replace(/\/+$/, '');
  let rawUserAvatar = u.avatar || u.avatar_url || 'LP';
  if (typeof rawUserAvatar === 'string' && rawUserAvatar.includes('supabase.co/storage/v1/object/public/')) {
    rawUserAvatar = rawUserAvatar.replace(/https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//, `${r2Base}/`);
  }
  const rawRole = u.role || 'Founder';
  const parts = rawRole.split('•').map((s) => s.trim());
  const cleanRole = parts[0] || 'Founder';
  const parsedLocation = parts[1] || u.location || '';
  return {
    id: u.id,
    _id: u.id,
    name: u.name,
    email: u.email,
    avatar: rawUserAvatar,
    avatarUrl: rawUserAvatar,
    avatarBg: u.avatar_bg || u.avatarBg || 'bg-slate-100 text-slate-800',
    role: cleanRole,
    location: parsedLocation,
    headline: u.headline || '',
    bio: u.bio || '',
    projectName: u.project_name || u.projectName || '',
    cohortDay: u.cohort_day !== undefined ? u.cohort_day : (u.cohortDay || 1),
    openBandwidthHours: u.open_bandwidth_hours !== undefined ? u.open_bandwidth_hours : (u.openBandwidthHours || 10),
    ...(() => {
      const parsedPrefs = { ...(u.topic_preferences || u.topicPreferences || {}) };
      let parsedStage = u.stage !== undefined ? Number(u.stage) : null;
      const rawSkills = Array.isArray(u.skills) ? u.skills : [];
      const cleanSkills = [];
      rawSkills.forEach((s) => {
        if (typeof s === 'string' && s.startsWith('pref:')) {
          const parts = s.split(':');
          if (parts[1] === 'stage' && parts[2]) {
            parsedStage = Number(parts[2]);
          } else if (parts.length >= 3) {
            const topicName = parts.slice(1, -1).join(':') || parts[1];
            const weight = parseFloat(parts[parts.length - 1]);
            if (topicName && !isNaN(weight)) {
              parsedPrefs[topicName] = weight;
            }
          } else if (parts.length === 2) {
            parsedPrefs[parts[1]] = 0.85;
          }
        } else {
          cleanSkills.push(s);
        }
      });
      const cohortDay = u.cohort_day !== undefined ? u.cohort_day : (u.cohortDay || 1);
      const stage = parsedStage || Number(cohortDay <= 7 ? 1 : cohortDay <= 14 ? 2 : cohortDay <= 21 ? 3 : 2);
      return {
        skills: cleanSkills,
        stage,
        topic_preferences: parsedPrefs,
        topicPreferences: parsedPrefs,
      };
    })(),
    track: u.track || 'Craft & Product',
    headline: u.headline || '',
    github: u.github || '',
    twitter: u.twitter || '',
    email_notifications: u.email_notifications ?? true,
    sprint_invites: u.sprint_invites ?? true,
    weekly_digest: u.weekly_digest ?? false,
    avatar_bg: u.avatar_bg || u.avatarBg || '',
    project_name: u.project_name || u.projectName || '',
    cohort_day: u.cohort_day !== undefined ? u.cohort_day : (u.cohortDay || 1),
    open_bandwidth_hours: u.open_bandwidth_hours !== undefined ? u.open_bandwidth_hours : (u.openBandwidthHours || 10),
    is_bot: Boolean(u.is_bot ?? u.isBot ?? false),
    isBot: Boolean(u.is_bot ?? u.isBot ?? false),
  };
}

export function formatIdea(idea) {
  if (!idea) return null;
  return {
    id: idea.id || idea.submissionId || `idea-${Date.now()}`,
    submissionId: idea.submission_id || idea.submissionId || idea.id,
    userId: idea.user_id || idea.userId || null,
    status: idea.status || 'under-review',

    // Chapter 1: You
    startupName: idea.startup_name || idea.startupName || '',
    fullName: idea.full_name || idea.fullName || '',
    email: idea.email || '',
    phone: idea.phone || '',
    city: idea.city || '',
    roleDescription: idea.role_description || idea.roleDescription || '',
    skills: Array.isArray(idea.skills) ? idea.skills : [],
    hasBuiltBefore: idea.has_built_before || idea.hasBuiltBefore || '',
    pastBuildNote: idea.past_build_note || idea.pastBuildNote || '',

    // Chapter 2: The Beginning
    originStory: idea.origin_story || idea.originStory || '',
    originSource: idea.origin_source || idea.originSource || '',
    actionsTaken: Array.isArray(idea.actions_taken) ? idea.actions_taken : (Array.isArray(idea.actionsTaken) ? idea.actionsTaken : []),

    // Chapter 3: The Problem
    problemStatement: idea.problem_statement || idea.problemStatement || '',
    painLevel: Number(idea.pain_level ?? idea.painLevel ?? 3),
    hasSpokenToUsers: idea.has_spoken_to_users || idea.hasSpokenToUsers || '',
    spokenToUsersNote: idea.spoken_to_users_note || idea.spokenToUsersNote || '',

    // Chapter 4: Your Solution
    solutionDescription: idea.solution_description || idea.solutionDescription || '',
    needsMost: Array.isArray(idea.needs_most) ? idea.needs_most : (Array.isArray(idea.needsMost) ? idea.needsMost : []),
    biggestWorry: idea.biggest_worry || idea.biggestWorry || '',

    // Chapter 5: The Future
    audienceScale: idea.audience_scale || idea.audienceScale || '',
    wouldPay: idea.would_pay || idea.wouldPay || '',
    thirtyDayPlan: idea.thirty_day_plan || idea.thirtyDayPlan || '',

    createdAt: idea.created_at || idea.createdAt || new Date().toISOString(),
    updatedAt: idea.updated_at || idea.updatedAt || new Date().toISOString(),
  };
}


// ── In-Memory Cache for Opportunities (TTL: 60s) ─────────────────────────
const oppsCache = new Map();
const OPPS_CACHE_TTL_MS = 60 * 1000;

export function clearOpportunitiesCache() {
  oppsCache.clear();
}

// ── In-Memory Cache for Users (TTL: 60s) ─────────────────────────────────
const usersCache = new Map();
const USERS_CACHE_TTL_MS = 60 * 1000;

export function clearUsersCache() {
  usersCache.clear();
}

// ── Unified Data Access Object ────────────────────────────────────────────
export const db = {
  // ── Opportunities ──
  getOpportunities: async (filters = {}) => {
    const cacheKey = `opps:${filters.category || 'all'}:${filters.search || ''}:${filters.limit || ''}:${filters.page || ''}`;
    const cached = oppsCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < OPPS_CACHE_TTL_MS)) {
      return cached.data;
    }

    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('opportunities').select('*', { count: 'exact' }).order('created_at', { ascending: false });
        if (filters.category && filters.category !== 'all') {
          query = query.eq('category', filters.category);
        }
        if (filters.search) {
          query = query.ilike('title', `%${filters.search}%`);
        }
        let lim = null;
        let page = null;
        if (filters.limit !== undefined && filters.limit !== null) {
          lim = Math.min(Math.max(parseInt(filters.limit, 10) || 15, 1), 100);
          page = Math.max(parseInt(filters.page, 10) || 1, 1);
          const from = (page - 1) * lim;
          query = query.range(from, from + lim - 1);
        }
        const { data: opps, count, error } = await query;
        if (!error && Array.isArray(opps)) {
          const totalCount = count !== null && count !== undefined ? count : opps.length;
          if (opps.length === 0) {
            const emptyList = [];
            emptyList.total = totalCount;
            emptyList.page = page || 1;
            emptyList.limit = lim || 15;
            emptyList.totalPages = lim ? Math.max(1, Math.ceil(totalCount / lim)) : 1;
            emptyList.hasMore = false;
            oppsCache.set(cacheKey, { timestamp: Date.now(), data: emptyList });
            return emptyList;
          }

          // Fetch applicants targeted strictly to the returned opportunities
          try {
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            const oppIds = opps.map((o) => o.id).filter((id) => id && uuidRegex.test(String(id)));
            const oppSlugs = opps.map((o) => o.slug || o.id).filter(Boolean);

            let appsQuery = supabase
              .from('applicants')
              .select('*');

            const safeSlugs = oppSlugs.map((s) => `"${String(s).replace(/"/g, '\\"')}"`);
            if (oppIds.length > 0 && safeSlugs.length > 0) {
              appsQuery = appsQuery.or(`opportunity_id.in.(${oppIds.join(',')}),opportunity_slug.in.(${safeSlugs.join(',')})`);
            } else if (oppIds.length > 0) {
              appsQuery = appsQuery.in('opportunity_id', oppIds);
            } else if (oppSlugs.length > 0) {
              appsQuery = appsQuery.in('opportunity_slug', oppSlugs);
            }

            const { data: apps, error: appsError } = await appsQuery;
            if (appsError) {
              console.warn('[Supabase] targeted applicants query notice:', appsError.message);
            }

            // Batch-resolve user emails/names for both job posters (posted_by) and applicants (user_id)
            const userIdsSet = new Set();
            opps.forEach((o) => {
              if (o.posted_by && uuidRegex.test(String(o.posted_by))) userIdsSet.add(String(o.posted_by));
            });
            (apps || []).forEach((a) => {
              if (a.user_id && uuidRegex.test(String(a.user_id))) userIdsSet.add(String(a.user_id));
            });

            const usersById = {};
            if (userIdsSet.size > 0) {
              try {
                const { data: userRows } = await supabase
                  .from('users')
                  .select('id, email, name')
                  .in('id', Array.from(userIdsSet));
                (userRows || []).forEach((u) => {
                  usersById[String(u.id)] = u;
                });
              } catch (uErr) {
                console.warn('[Supabase] opportunities user lookup notice:', uErr.message);
              }
            }

            const appsByOpp = {};
            const addAppToKey = (key, appObj) => {
              if (!key) return;
              if (!appsByOpp[key]) appsByOpp[key] = [];
              appsByOpp[key].push(appObj);
            };
            (apps || []).forEach((a) => {
              const applicantUser = a.user_id ? usersById[String(a.user_id)] : null;
              const enrichedApp = applicantUser && !a.email
                ? { ...a, email: applicantUser.email }
                : a;
              addAppToKey(a.opportunity_id, enrichedApp);
              if (a.opportunity_slug && a.opportunity_slug !== a.opportunity_id) {
                addAppToKey(a.opportunity_slug, enrichedApp);
              }
            });

            const formatted = opps.map((o) => {
              const combined = [...(appsByOpp[o.id] || []), ...(appsByOpp[o.slug] || [])];
              const seen = new Set();
              const matchedApps = combined.filter((a) => {
                const k = String(a.id || a.applicant_id || '');
                if (!k || seen.has(k)) return false;
                seen.add(k);
                return true;
              });
              const posterUser = o.posted_by ? usersById[String(o.posted_by)] : null;
              return formatOpportunity({
                ...o,
                posted_by_email: o.posted_by_email || posterUser?.email || null,
                author_email: o.author_email || posterUser?.email || null,
                posted_by_name: o.posted_by_name || posterUser?.name || null,
                applicants: matchedApps,
              });
            });

            formatted.total = totalCount;
            formatted.page = page || 1;
            formatted.limit = lim || formatted.length;
            formatted.totalPages = lim ? Math.max(1, Math.ceil(totalCount / lim)) : 1;
            formatted.hasMore = lim ? ((page || 1) * lim < totalCount) : false;

            oppsCache.set(cacheKey, { timestamp: Date.now(), data: formatted });
            return formatted;
          } catch (appErr) {
            console.warn('[Supabase] applicants relation fallback:', appErr.message);
            const formatted = opps.map(formatOpportunity);
            formatted.total = totalCount;
            formatted.page = page || 1;
            formatted.limit = lim || formatted.length;
            formatted.totalPages = lim ? Math.max(1, Math.ceil(totalCount / lim)) : 1;
            formatted.hasMore = lim ? ((page || 1) * lim < totalCount) : false;

            oppsCache.set(cacheKey, { timestamp: Date.now(), data: formatted });
            return formatted;
          }
        }
        if (error) {
          console.warn('[Supabase] opportunities query error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] opportunities query error:', err.message);
      }
    }

    // Fallback to in-memory store
    let items = mockStore.opportunities.map(formatOpportunity);
    if (filters.category && filters.category !== 'all') {
      items = items.filter((o) => o.category === filters.category);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      items = items.filter((o) =>
        o.title.toLowerCase().includes(q) ||
        o.company.toLowerCase().includes(q) ||
        o.description.toLowerCase().includes(q)
      );
    }

    const totalCount = items.length;
    let paged = items;
    if (filters.limit !== undefined && filters.limit !== null) {
      const lim = Math.min(Math.max(parseInt(filters.limit, 10) || 15, 1), 100);
      const page = Math.max(parseInt(filters.page, 10) || 1, 1);
      const from = (page - 1) * lim;
      paged = items.slice(from, from + lim);
      paged.total = totalCount;
      paged.page = page;
      paged.limit = lim;
      paged.totalPages = Math.max(1, Math.ceil(totalCount / lim));
      paged.hasMore = page * lim < totalCount;
    } else {
      paged.total = totalCount;
      paged.page = 1;
      paged.limit = totalCount;
      paged.totalPages = 1;
      paged.hasMore = false;
    }

    oppsCache.set(cacheKey, { timestamp: Date.now(), data: paged });
    return paged;
  },

  getOpportunityById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let query = supabase.from('opportunities').select('*');
        if (isUuid) {
          query = query.or(`id.eq.${id},slug.eq.${id}`);
        } else {
          query = query.eq('slug', id);
        }
        const { data, error } = await query.maybeSingle();
        if (!error && data) {
          try {
            const { data: apps } = await supabase
              .from('applicants')
              .select('*')
              .or(`opportunity_id.eq.${data.id},opportunity_slug.eq.${data.slug}`);
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            const userIdsSet = new Set();
            if (data.posted_by && uuidRegex.test(String(data.posted_by))) userIdsSet.add(String(data.posted_by));
            (apps || []).forEach((a) => {
              if (a.user_id && uuidRegex.test(String(a.user_id))) userIdsSet.add(String(a.user_id));
            });
            const usersById = {};
            if (userIdsSet.size > 0) {
              try {
                const { data: userRows } = await supabase
                  .from('users')
                  .select('id, email, name')
                  .in('id', Array.from(userIdsSet));
                (userRows || []).forEach((u) => { usersById[String(u.id)] = u; });
              } catch { /* ignore */ }
            }
            const posterUser = data.posted_by ? usersById[String(data.posted_by)] : null;
            data.posted_by_email = data.posted_by_email || posterUser?.email || null;
            data.author_email = data.author_email || posterUser?.email || null;
            data.applicants = (apps || []).map((a) => {
              const appUser = a.user_id ? usersById[String(a.user_id)] : null;
              return appUser && !a.email ? { ...a, email: appUser.email } : a;
            });
          } catch (appsErr) {
            data.applicants = [];
          }
          return formatOpportunity(data);
        }
      } catch (err) {
        console.warn('[Supabase] getOpportunityById error:', err.message);
      }
    }
    const found = mockStore.opportunities.find((o) => o.id === id || o.slug === id);
    return found ? formatOpportunity(found) : null;
  },

  createOpportunity: async (opportunityData) => {
    clearOpportunitiesCache();
    const newSlug = opportunityData.slug || `job-${Date.now()}`;
    const compName = opportunityData.company || opportunityData.company_name || opportunityData.companyName || opportunityData.organizationName || 'Launchpad Labs';
    const roleTitle = opportunityData.role || opportunityData.title || opportunityData.job_title || opportunityData.jobTitle || 'Opportunity';
    const empType = opportunityData.employmentType || opportunityData.employment_type || opportunityData.work_type || opportunityData.workType || opportunityData.sprint_scope || 'Full-time';
    const resumeVal = opportunityData.resume_file || opportunityData.resumeFile || opportunityData.resumeUrl || opportunityData.resume_url || '';

    const jobDesc = opportunityData.description || `${roleTitle} at ${compName}`;

    const dbRecord = {
      slug: newSlug,
      title: roleTitle,
      company: compName,
      company_name: compName,
      company_tagline: opportunityData.company_tagline || opportunityData.companyTagline || compName,
      location: opportunityData.location || 'Remote',
      logo_text: opportunityData.logo_text || opportunityData.logoText || (compName ? compName.slice(0, 2).toUpperCase() : 'LP'),
      logo_bg: opportunityData.logo_bg || opportunityData.logoBg || 'bg-slate-100 text-slate-800',
      verified: Boolean(opportunityData.verified),
      escrow: opportunityData.escrow || opportunityData.salary || '₹40,000',
      description: jobDesc,
      category: opportunityData.category || 'saved',
      sprint_scope: empType,
      hours_weekly: opportunityData.hours_weekly || opportunityData.hoursWeekly || empType,
      skill_tag: opportunityData.skill_tag || opportunityData.skillTag || empType,
      employees: opportunityData.employees || '5-15 Employees',
      job_title: roleTitle,
      work_type: empType,
      role_category: opportunityData.role_category || opportunityData.roleCategory || 'Engineering',
      requirements: Array.isArray(opportunityData.requirements) ? opportunityData.requirements : [empType],
      perks: Array.isArray(opportunityData.perks) ? opportunityData.perks : ['Direct Founder Mentorship'],
      is_active: true,
      posted_as: String(opportunityData.posted_as || opportunityData.postedAs || 'PERSONAL').toUpperCase() === 'ORG' ? 'ORG' : 'PERSONAL',
      org_id: opportunityData.org_id || opportunityData.orgId || null,
      org_name: opportunityData.org_name || opportunityData.orgName || '',
      created_at: new Date().toISOString(),
    };
    const rawPostedBy = opportunityData.posted_by || opportunityData.postedBy || null;
    const posterEmail = (opportunityData.posted_by_email || opportunityData.postedByEmail || opportunityData.author_email || opportunityData.authorEmail || '').trim().toLowerCase() || null;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    let resolvedPostedBy = rawPostedBy && uuidRegex.test(String(rawPostedBy)) ? String(rawPostedBy) : null;
    if (!resolvedPostedBy && posterEmail) {
      try {
        const posterUser = await db.getUserByEmail(posterEmail);
        if (posterUser?.id && uuidRegex.test(String(posterUser.id))) {
          resolvedPostedBy = String(posterUser.id);
        }
      } catch { /* ignore */ }
    }
    if (resolvedPostedBy) {
      dbRecord.posted_by = resolvedPostedBy;
    }

    if (isSupabaseConfigured) {
      try {
        let insertData = { ...dbRecord };
        if (resumeVal) {
          insertData.resume_file = resumeVal;
        }
        let { data, error } = await supabase
          .from('opportunities').insert([insertData]).select('*').single();

        let retryCount = 0;
        while (error && retryCount < 5) {
          retryCount++;
          const missingColMatch = error.message?.match(/Could not find the '([^']+)' column/i);
          if (missingColMatch && missingColMatch[1]) {
            delete insertData[missingColMatch[1]];
            const retryRes = await supabase
              .from('opportunities').insert([insertData]).select('*').single();
            data = retryRes.data;
            error = retryRes.error;
            continue;
          }
          if (error.message && error.message.includes('resume_file')) {
            delete insertData.resume_file;
            const retryRes = await supabase
              .from('opportunities').insert([insertData]).select('*').single();
            data = retryRes.data;
            error = retryRes.error;
            continue;
          }
          break;
        }

        if (!error && data) {
          return formatOpportunity({
            ...data,
            resume_file: resumeVal || data.resume_file,
            posted_by_email: posterEmail || data.posted_by_email || null,
            author_email: posterEmail || data.author_email || null,
            posted_as: data.posted_as || opportunityData.posted_as || opportunityData.postedAs || 'PERSONAL',
            org_id: data.org_id ?? opportunityData.org_id ?? opportunityData.orgId ?? null,
            org_name: data.org_name ?? opportunityData.org_name ?? opportunityData.orgName ?? '',
          });
        }
        if (error) {
          console.warn('[Supabase] createOpportunity insert error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] createOpportunity exception:', err.message);
      }
    }

    const newOpp = {
      id: newSlug,
      slug: newSlug,
      postedTime: 'Just now',
      applicants: [],
      resume_file: resumeVal,
      ...dbRecord,
      ...opportunityData,
      posted_by: resolvedPostedBy || rawPostedBy || null,
      postedBy: resolvedPostedBy || rawPostedBy || null,
      posted_by_email: posterEmail,
      postedByEmail: posterEmail,
      author_email: posterEmail,
      authorEmail: posterEmail,
    };
    mockStore.opportunities.unshift(newOpp);
    return formatOpportunity(newOpp);
  },

  updateOpportunity: async (id, updateData) => {
    clearOpportunitiesCache();
    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let upQuery = supabase.from('opportunities').update(updateData);
        if (isUuid) {
          upQuery = upQuery.or(`id.eq.${id},slug.eq.${id}`);
        } else {
          upQuery = upQuery.eq('slug', id);
        }
        const { data, error } = await upQuery.select('*').maybeSingle();
        if (!error && data) return formatOpportunity(data);
      } catch (err) {
        console.warn('[Supabase] updateOpportunity error:', err.message);
      }
    }
    const idx = mockStore.opportunities.findIndex((o) => o.id === id || o.slug === id);
    if (idx !== -1) {
      mockStore.opportunities[idx] = { ...mockStore.opportunities[idx], ...updateData };
      return formatOpportunity(mockStore.opportunities[idx]);
    }
    return null;
  },

  deleteOpportunity: async (id) => {
    clearOpportunitiesCache();
    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let delQuery = supabase.from('opportunities').delete();
        if (isUuid) {
          delQuery = delQuery.or(`id.eq.${id},slug.eq.${id}`);
        } else {
          delQuery = delQuery.eq('slug', id);
        }
        await delQuery;
      } catch (err) {
        console.warn('[Supabase] deleteOpportunity error:', err.message);
      }
    }
    mockStore.opportunities = mockStore.opportunities.filter((o) => o.id !== id && o.slug !== id);
    return { success: true, id };
  },

  updateApplicantStatus: async (opportunityId, applicantId, status, statusLabel, stage) => {
    clearOpportunitiesCache();
    if (isSupabaseConfigured) {
      try {
        const updatePayload = { status };
        if (statusLabel) updatePayload.status_label = statusLabel;
        if (stage !== undefined && stage !== null) updatePayload.stage = stage;

        const isAppUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(applicantId);
        const buildQuery = (payload) => {
          let q = supabase.from('applicants').update(payload);
          if (isAppUuid) {
            q = q.or(`id.eq.${applicantId},applicant_id.eq.${applicantId}`);
          } else {
            q = q.eq('applicant_id', applicantId);
          }
          return q;
        };

        let { error } = await buildQuery(updatePayload);
        if (error && (error.message?.includes('status_label') || error.message?.includes('stage'))) {
          const retry = await buildQuery({ status });
          error = retry.error;
        }

        if (error) {
          console.warn('[Supabase] updateApplicantStatus error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] updateApplicantStatus error:', err.message);
      }
    }
    const targetOpps = opportunityId
      ? mockStore.opportunities.filter((o) => o.id === opportunityId || o.slug === opportunityId)
      : mockStore.opportunities;
    for (const opp of targetOpps) {
      const app = (opp.applicants || []).find(
        (a) => a.id === applicantId || a.applicantId === applicantId || a.applicant_id === applicantId
      );
      if (app) {
        app.status = status;
        if (statusLabel) {
          app.statusLabel = statusLabel;
          app.status_label = statusLabel;
        }
        if (stage !== undefined && stage !== null) app.stage = stage;
      }
    }
    return { success: true, status, statusLabel, stage };
  },

  uploadResumeFile: async (fileBuffer, originalName = 'resume.pdf', mimeType = 'application/pdf', opportunityId = 'general') => {
    const cleanFileName = (originalName || 'resume.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${opportunityId || 'general'}/${Date.now()}-${cleanFileName}`;
    const contentType = mimeType || 'application/pdf';

    // 1. Upload to Supabase Storage ('resumes' bucket) as Primary — matching web backend
    if (isSupabaseConfigured && supabase && fileBuffer) {
      try {
        const { error } = await supabase.storage.from('resumes').upload(storagePath, fileBuffer, {
          contentType,
          upsert: true,
        });
        if (!error) {
          const { data: urlData } = supabase.storage.from('resumes').getPublicUrl(storagePath);
          if (urlData?.publicUrl) {
            console.log(`[Supabase Storage] Resume uploaded: ${storagePath} -> ${urlData.publicUrl}`);
            return {
              publicUrl: urlData.publicUrl,
              storagePath,
              fileName: originalName,
              provider: 'supabase',
            };
          }
        } else {
          console.warn('[Supabase Storage] Resume upload error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase Storage] Exception uploading resume:', err.message);
      }
    }

    // 2. Fallback to Cloudflare R2 if configured and Supabase Storage unavailable
    if (r2Client && fileBuffer) {
      try {
        const r2Key = `resumes/${storagePath}`;
        await r2Client.send(
          new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: r2Key,
            Body: fileBuffer,
            ContentType: contentType,
          })
        );
        const publicUrl = `${R2_PUBLIC_BASE_URL}/${r2Key}`;
        console.log(`[Cloudflare R2] Resume fallback uploaded: ${r2Key} -> ${publicUrl}`);
        return {
          publicUrl,
          storagePath: r2Key,
          fileName: originalName,
          provider: 'r2',
        };
      } catch (r2Err) {
        console.warn('[Cloudflare R2] Exception uploading resume:', r2Err.message);
      }
    }

    return { publicUrl: null, fileName: originalName };
  },

  addApplicant: async (opportunityId, applicantData) => {
    clearOpportunitiesCache();
    let oppUuid = null;
    let oppSlug = opportunityId;

    if (isSupabaseConfigured) {
      try {
        const isOppUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(opportunityId);
        let oppQuery = supabase.from('opportunities').select('id, slug');
        if (isOppUuid) {
          oppQuery = oppQuery.or(`id.eq.${opportunityId},slug.eq.${opportunityId}`);
        } else {
          oppQuery = oppQuery.eq('slug', opportunityId);
        }
        const { data: oppRecord } = await oppQuery.maybeSingle();

        if (oppRecord) {
          oppUuid = oppRecord.id;
          oppSlug = oppRecord.slug;
        }

        const rawUid = applicantData.userId || applicantData.user_id;
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        let validUserId = (rawUid && typeof rawUid === 'string' && uuidRegex.test(rawUid))
          ? rawUid
          : null;
        if (!validUserId && applicantData.email) {
          try {
            const matchedUser = await db.getUserByEmail(applicantData.email);
            if (matchedUser?.id && uuidRegex.test(String(matchedUser.id))) {
              validUserId = String(matchedUser.id);
            }
          } catch { /* ignore */ }
        }

        const newAppId = applicantData.applicantId || applicantData.id || `app-${Date.now()}`;
        const resumeValue = applicantData.resumeUrl || applicantData.resume_url || applicantData.resumeFile || applicantData.resume_file || '';
        const candLocation = applicantData.location || applicantData.experience || 'Remote';
        const empType = applicantData.employmentType || applicantData.employment_type || applicantData.bandwidth || 'Full-time';
        const nowIso = new Date().toISOString();
        const applicantDbRecord = {
          opportunity_id: oppUuid,
          opportunity_slug: oppSlug,
          applicant_id: newAppId,
          user_id: validUserId,
          name: applicantData.name,
          role: applicantData.role || 'Contributor',
          avatar: applicantData.avatar || 'LP',
          avatar_bg: applicantData.avatarBg || applicantData.avatar_bg || 'bg-purple-100 text-purple-800',
          match_score: applicantData.matchScore || applicantData.match_score || '95% Match',
          applied_time: applicantData.appliedTime || applicantData.applied_time || nowIso,
          created_at: applicantData.created_at || nowIso,
          status: applicantData.status || 'reviewing',
          stage: applicantData.stage || 1,
          status_label: applicantData.statusLabel || applicantData.status_label || 'Under Review',
          proof_title: applicantData.proofTitle || applicantData.proof_title || '',
          github_url: applicantData.githubUrl || applicantData.github_url || '',
          proposal: applicantData.proposal || '',
          experience: candLocation,
          turnaround: applicantData.turnaround || empType,
          bandwidth: empType,
          resume_file: resumeValue,
        };

        let { data: insertedApp, error } = await supabase
          .from('applicants')
          .insert([applicantDbRecord])
          .select('*')
          .single();

        if (error && (error.message?.includes('status_label') || error.message?.includes('stage'))) {
          const { stage: _s, status_label: _sl, ...fallbackRecord } = applicantDbRecord;
          const retryRes = await supabase
            .from('applicants')
            .insert([fallbackRecord])
            .select('*')
            .single();
          insertedApp = retryRes.data;
          error = retryRes.error;
        }

        if (!error && insertedApp) {
          return formatApplicant({ ...insertedApp, email: applicantData.email || insertedApp.email });
        }
        if (error) {
          console.warn('[Supabase] addApplicant insert error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] addApplicant exception:', err.message);
      }
    }
    const opp = mockStore.opportunities.find(
      (o) => o.id === opportunityId || o.slug === opportunityId
    );
    if (opp) {
      opp.applicants.unshift(applicantData);
    }
    return formatApplicant(applicantData);
  },

  deleteApplicant: async (applicantId, userId = null, options = {}) => {
    clearOpportunitiesCache();
    const emailLower = (options?.email || '').trim().toLowerCase() || null;
    const opportunityId = options?.opportunityId || null;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validUserId = userId && uuidRegex.test(String(userId)) ? String(userId) : null;

    let deleted = false;
    let forbidden = false;

    if (isSupabaseConfigured) {
      try {
        const isAppUuid = uuidRegex.test(String(applicantId || ''));
        let findQuery = supabase.from('applicants').select('id, applicant_id, user_id, opportunity_id, opportunity_slug');
        if (isAppUuid) {
          findQuery = findQuery.or(`id.eq.${applicantId},applicant_id.eq.${applicantId}`);
        } else {
          findQuery = findQuery.eq('applicant_id', applicantId);
        }

        let { data: rows, error: findErr } = await findQuery;
        if (findErr) {
          console.warn('[Supabase] deleteApplicant lookup error:', findErr.message);
        }

        // Fallback lookup by (opportunityId + userId) if applicantId was not found directly
        if ((!rows || rows.length === 0) && opportunityId && validUserId) {
          const isOppUuid = uuidRegex.test(String(opportunityId));
          let oppFind = supabase
            .from('applicants')
            .select('id, applicant_id, user_id, opportunity_id, opportunity_slug')
            .eq('user_id', validUserId);
          oppFind = isOppUuid
            ? oppFind.or(`opportunity_id.eq.${opportunityId},opportunity_slug.eq.${opportunityId}`)
            : oppFind.eq('opportunity_slug', opportunityId);
          const oppRes = await oppFind;
          if (!oppRes.error && Array.isArray(oppRes.data)) {
            rows = oppRes.data;
          }
        }

        if (Array.isArray(rows) && rows.length > 0) {
          const ownedRows = rows.filter((r) => {
            if (!r.user_id) return true;
            if (validUserId && String(r.user_id) === validUserId) return true;
            return false;
          });

          if (ownedRows.length === 0 && validUserId) {
            forbidden = true;
            return { success: false, deleted: false, forbidden: true, id: applicantId };
          }

          const idsToDelete = ownedRows.map((r) => r.id).filter(Boolean);
          if (idsToDelete.length > 0) {
            const { error: delErr } = await supabase
              .from('applicants')
              .delete()
              .in('id', idsToDelete);
            if (!delErr) deleted = true;
            else console.warn('[Supabase] deleteApplicant delete error:', delErr.message);
          }
        }
      } catch (err) {
        console.warn('[Supabase] deleteApplicant exception:', err.message);
      }
    }

    for (const opp of mockStore.opportunities) {
      const existing = opp.applicants || [];
      const next = [];
      for (const a of existing) {
        const matchesId =
          a.id === applicantId ||
          a.applicantId === applicantId ||
          a.applicant_id === applicantId;
        const matchesOppAndUser =
          Boolean(opportunityId) &&
          (opp.id === opportunityId || opp.slug === opportunityId) &&
          ((userId && String(a.userId || a.user_id || '') === String(userId)) ||
            (emailLower && String(a.email || '').trim().toLowerCase() === emailLower));

        if (!matchesId && !matchesOppAndUser) {
          next.push(a);
          continue;
        }

        const appOwnerId = a.userId || a.user_id || null;
        const appOwnerEmail = (a.email || '').trim().toLowerCase() || null;
        const isOwned =
          (!appOwnerId && !appOwnerEmail) ||
          (userId && appOwnerId && String(appOwnerId) === String(userId)) ||
          (emailLower && appOwnerEmail && appOwnerEmail === emailLower);

        if (!isOwned && (userId || emailLower)) {
          forbidden = true;
          next.push(a);
        } else {
          deleted = true;
        }
      }
      opp.applicants = next;
    }

    return { success: !forbidden, deleted, forbidden, id: applicantId };
  },

  // ── Community ──
  getCommunityPosts: async (filters = {}) => {
    const currentUserId = filters.userId || null;
    const sortBy = filters.sortBy || 'algorithm';
    const userContext = filters.userContext || {
      id: currentUserId,
      name: filters.userName || null,
      track: filters.userTrack || null,
      role: filters.userRole || null,
      skills: Array.isArray(filters.userSkills) ? filters.userSkills : [],
    };

    let rawPosts = [];

    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('community_posts').select('*').order('created_at', { ascending: false });
        if (filters.type && filters.type !== 'All') {
          query = query.eq('type', filters.type.toLowerCase());
        }
        if (filters.search) {
          query = query.or(`title.ilike.%${filters.search}%,content.ilike.%${filters.search}%`);
        }
        if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
          const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
          query = query.eq('is_bot', isBotBool);
        }
        const { data, error } = await query;
        if (!error && Array.isArray(data) && data.length > 0) {
          // Fetch associated comments separately without relying on schema cache foreign key relationships
          let commentsByPost = {};
          try {
            const postUuids = data.map((p) => p.id).filter(Boolean);
            const postNumIds = data.map((p) => p.post_id).filter((nid) => nid != null);

            let comms = [];
            if (postUuids.length > 0) {
              const { data: c1, error: e1 } = await supabase.from('community_comments').select('*').in('post_id', postUuids);
              if (!e1 && Array.isArray(c1)) {
                comms.push(...c1);
              }
            }
            if (postNumIds.length > 0) {
              const { data: c2, error: e2 } = await supabase.from('community_comments').select('*').in('post_numeric_id', postNumIds);
              if (!e2 && Array.isArray(c2)) {
                comms.push(...c2);
              }
            }

            comms.forEach((c) => {
              if (c.post_id) {
                if (!commentsByPost[c.post_id]) commentsByPost[c.post_id] = [];
                commentsByPost[c.post_id].push(c);
              }
              if (c.post_numeric_id != null) {
                const numKey = String(c.post_numeric_id);
                if (!commentsByPost[numKey]) commentsByPost[numKey] = [];
                commentsByPost[numKey].push(c);
              }
            });
          } catch (commErr) {
            console.warn('[Supabase] community comments fetch error:', commErr.message);
          }

          rawPosts = data.map((p) => {
            const pComments = [
              ...(commentsByPost[p.id] || []),
              ...(p.post_id != null && commentsByPost[String(p.post_id)] ? commentsByPost[String(p.post_id)] : []),
            ];
            const uniqueComments = Array.from(new Map(pComments.map((c) => [c.id, c])).values());
            return formatPost({ ...p, community_comments: uniqueComments }, currentUserId);
          });
        }
        if (error) {
          console.warn('[Supabase] community query error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] community query exception:', err.message);
      }
    }

    if (rawPosts.length === 0) {
      rawPosts = mockStore.communityPosts.map((p) => formatPost(p, currentUserId));
      if (filters.type && filters.type !== 'All') {
        rawPosts = rawPosts.filter((p) => p.type.toLowerCase() === filters.type.toLowerCase());
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        rawPosts = rawPosts.filter((p) => (p.title || '').toLowerCase().includes(q) || (p.content || '').toLowerCase().includes(q));
      }
    }

    // Apply v2.2 ranking and personalization algorithm with anti-flood diversity pass
    return rankCommunityPosts(rawPosts, userContext, sortBy, filters.sessionBoosts || filters.sessionTopicBoosts || {});
  },

  uploadCommunityMediaFile: async (file) => {
    if (!file) throw new Error('No media file provided');
    const ext = (file.originalname ? file.originalname.split('.').pop() : 'png').toLowerCase();
    const isVideo = ['mp4', 'webm', 'mov', 'mkv', 'ogg'].includes(ext) || (file.mimetype && file.mimetype.startsWith('video/'));
    const mediaType = isVideo ? 'video' : 'image';
    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${ext}`;
    const filePath = `posts/${filename}`;
    const r2Key = `community-media/posts/${filename}`;
    const contentType = file.mimetype || (isVideo ? 'video/mp4' : (['jpg', 'jpeg'].includes(ext) ? 'image/jpeg' : 'image/png'));
    const fileBuffer = file.buffer || (file.path ? fs.readFileSync(file.path) : null);

    // 1. Upload to Cloudflare R2 if configured (Primary)
    if (r2Client && fileBuffer) {
      try {
        await r2Client.send(
          new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: r2Key,
            Body: fileBuffer,
            ContentType: contentType,
          })
        );
        const publicUrl = `${R2_PUBLIC_BASE_URL}/${r2Key}`;
        console.log(`[Cloudflare R2] Uploaded community media: ${r2Key} -> ${publicUrl}`);
        return {
          success: true,
          mediaUrl: publicUrl,
          mediaType,
          mediaName: file.originalname || filename,
          filename,
        };
      } catch (r2Err) {
        console.warn('[Cloudflare R2] Media upload error:', r2Err.message);
      }
    }

    // 2. Supabase Storage fallback if configured
    if (isSupabaseConfigured && fileBuffer) {
      try {
        const { data, error } = await supabase.storage
          .from('community-media')
          .upload(filePath, fileBuffer, {
            contentType,
            upsert: true,
          });

        if (!error && data) {
          const { data: publicUrlData } = supabase.storage
            .from('community-media')
            .getPublicUrl(filePath);

          return {
            success: true,
            mediaUrl: publicUrlData.publicUrl,
            mediaType,
            mediaName: file.originalname || filename,
            filename,
          };
        }
        if (error) {
          console.warn('[Supabase Storage] Media upload error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase Storage] Media upload exception:', err.message);
      }
    }

    // 3. Local fallback (Only for offline dev when cloud storage is unconfigured)
    return {
      success: true,
      mediaUrl: `/uploads/${filename}`,
      mediaType,
      mediaName: file.originalname || filename,
      filename,
    };
  },

  createCommunityPost: async (postData) => {
    const authorName = postData.author?.name || postData.authorName || 'Anonymous Founder';
    const authorRole = postData.author?.role || postData.authorRole || 'Founder';
    const authorAvatar = postData.author?.avatar || postData.authorAvatar || 'LP';
    const authorAvatarBg = postData.author?.avatarBg || postData.authorAvatarBg || 'bg-slate-100 text-slate-800';
    const mediaUrl = postData.mediaUrl || postData.media_url || null;
    const mediaType = postData.mediaType || postData.media_type || null;
    const mediaName = postData.mediaName || postData.media_name || null;
    const rawAuthorId = postData.authorId || postData.author?.id || postData.userId || null;
    const authorUuid = rawAuthorId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(rawAuthorId)) ? rawAuthorId : null;

    let lastError = null;

    if (isSupabaseConfigured) {
      try {
        const payload = {
          post_id: Date.now(),
          title: postData.title,
          content: postData.content,
          type: (postData.type || 'learnings').toLowerCase(),
          tag_color: postData.tagColor || 'text-emerald-700 bg-emerald-50 border-emerald-200',
          meta_notice: postData.metaNotice || '✦ Attached to Launchpad 2.0 Milestone Log',
          media_url: mediaUrl,
          media_type: mediaType,
          media_name: mediaName,
          author_id: authorUuid,
          author_name: authorName,
          author_role: authorRole,
          author_avatar: authorAvatar,
          author_avatar_bg: authorAvatarBg,
          likes: 0,
          liked_by: [],
          posted_as: String(postData.posted_as || postData.postedAs || 'PERSONAL').toUpperCase() === 'ORG' ? 'ORG' : 'PERSONAL',
          org_id: postData.org_id || postData.orgId || null,
          org_name: postData.org_name || postData.orgName || '',
          status: String(postData.status || 'PUBLISHED').toUpperCase(),
          approved_by: postData.approved_by || postData.approvedBy || null,
          approved_at: postData.approved_at || postData.approvedAt || null,
          rejection_reason: postData.rejection_reason || postData.rejectionReason || '',
          created_at: postData.createdAt || postData.created_at || new Date().toISOString(),
        };

        if (postData.tag) {
          payload.tag = postData.tag;
        }
        if (postData.is_bot !== undefined || postData.isBot !== undefined) {
          payload.is_bot = Boolean(postData.is_bot ?? postData.isBot);
        }

        let { data, error } = await supabase.from('community_posts').insert([payload]).select('*').single();
        let retryAttempts = 0;

        while (error && retryAttempts < 6) {
          retryAttempts++;
          lastError = error;
          console.warn(`[Supabase] createCommunityPost retry attempt #${retryAttempts} due to:`, error.message);

          // 1. Detect missing column reported by Supabase / PostgREST (e.g. "Could not find the 'xyz' column of 'community_posts' in the schema cache")
          const missingColMatch = error.message.match(/Could not find the '([^']+)' column/i);
          if (missingColMatch && missingColMatch[1]) {
            const missingCol = missingColMatch[1];
            delete payload[missingCol];
            const retry = await supabase.from('community_posts').insert([payload]).select('*').single();
            data = retry.data;
            error = retry.error;
            continue;
          }

          // 2. Foreign key / author_id constraint violation (e.g. author_id is not present in users table)
          if (error.message.includes('author_id') || error.message.includes('foreign key') || error.message.includes('violates foreign key constraint')) {
            payload.author_id = null;
            const retry = await supabase.from('community_posts').insert([payload]).select('*').single();
            data = retry.data;
            error = retry.error;
            continue;
          }

          // 3. post_id uniqueness or column mismatch
          if (error.message.includes('post_id')) {
            delete payload.post_id;
            const retry = await supabase.from('community_posts').insert([payload]).select('*').single();
            data = retry.data;
            error = retry.error;
            continue;
          }

          // 4. media columns if not supported
          if (error.message.includes('media_url') || error.message.includes('media_type') || error.message.includes('media_name')) {
            delete payload.media_url;
            delete payload.media_type;
            delete payload.media_name;
            const retry = await supabase.from('community_posts').insert([payload]).select('*').single();
            data = retry.data;
            error = retry.error;
            continue;
          }

          break;
        }

        if (!error && data) {
          if (mediaUrl && !data.media_url) {
            data.media_url = mediaUrl;
            data.media_type = mediaType;
            data.media_name = mediaName;
          }
          data.community_comments = [];
          return formatPost(data);
        }

        if (error) {
          lastError = error;
          console.error('[Supabase] createCommunityPost error:', error.message);
        }
      } catch (err) {
        lastError = err;
        console.error('[Supabase] createCommunityPost exception:', err.message);
      }
    }

    const newPost = {
      id: Date.now(),
      postId: Date.now(),
      time: 'Just now',
      likes: 0,
      liked_by: [],
      comments: [],
      mediaUrl,
      mediaType,
      mediaName,
      created_at: new Date().toISOString(),
      is_bot: Boolean(postData.is_bot ?? postData.isBot ?? false),
      isBot: Boolean(postData.is_bot ?? postData.isBot ?? false),
      ...postData,
    };
    mockStore.communityPosts.unshift(newPost);
    const formatted = formatPost(newPost);
    if (lastError) {
      formatted.dbError = lastError.message || String(lastError);
    }
    return formatted;
  },

  deleteCommunityPost: async (postId, user = null) => {
    if (isSupabaseConfigured) {
      try {
        const strId = String(postId || '').trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(strId);
        if (isUuid) {
          const { error } = await supabase.from('community_posts').delete().eq('id', strId);
          if (error) console.warn('[Supabase] deleteCommunityPost error by UUID:', error.message);
        } else {
          const num = Number(strId);
          if (!isNaN(num) && num > 0) {
            const { error } = await supabase.from('community_posts').delete().eq('post_id', num);
            if (error) console.warn('[Supabase] deleteCommunityPost error by post_id num:', error.message);
          } else {
            console.warn('[Supabase] deleteCommunityPost: unrecognizable post identifier:', postId);
          }
        }
      } catch (err) {
        console.warn('[Supabase] deleteCommunityPost exception:', err.message);
      }
    }

    mockStore.communityPosts = mockStore.communityPosts.filter(
      (p) => String(p.id) !== String(postId) && String(p.postId) !== String(postId) && String(p.uuid) !== String(postId)
    );
    return { success: true, message: 'Post deleted successfully' };
  },

  getCommunityPostById: async (postId) => {
    const strId = String(postId || '').trim();
    if (!strId) return null;

    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(strId);
        let q = supabase.from('community_posts').select('*');
        if (isUuid) {
          q = q.eq('id', strId);
        } else if (!Number.isNaN(Number(strId))) {
          q = q.eq('post_id', Number(strId));
        } else {
          q = q.eq('id', strId);
        }
        const { data, error } = await q.maybeSingle();
        if (!error && data) return formatPost(data);
      } catch (err) {
        console.warn('[Supabase] getCommunityPostById error:', err.message);
      }
    }

    const found = mockStore.communityPosts.find(
      (p) => String(p.id) === strId || String(p.postId) === strId || String(p.post_id) === strId || String(p.uuid) === strId
    );
    return found ? formatPost(found) : null;
  },

  updateCommunityPost: async (postId, updateData = {}) => {
    const strId = String(postId || '').trim();
    if (!strId) return null;

    if (isSupabaseConfigured) {
      try {
        const payload = { ...updateData };
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(strId);
        const runUpdate = (p) => {
          let q = supabase.from('community_posts').update(p);
          q = isUuid ? q.eq('id', strId) : q.eq('post_id', Number(strId));
          return q.select('*').maybeSingle();
        };

        let { data, error } = await runUpdate(payload);
        let retries = 0;
        while (error && retries < 5) {
          retries++;
          const missingColMatch = error.message?.match(/Could not find the '([^']+)' column/i);
          if (missingColMatch && missingColMatch[1]) {
            delete payload[missingColMatch[1]];
            if (Object.keys(payload).length === 0) break;
            const retryRes = await runUpdate(payload);
            data = retryRes.data;
            error = retryRes.error;
            continue;
          }
          break;
        }

        if (!error && data) {
          return formatPost(data);
        }
      } catch (err) {
        console.warn('[Supabase] updateCommunityPost error:', err.message);
      }
    }

    const idx = mockStore.communityPosts.findIndex(
      (p) => String(p.id) === strId || String(p.postId) === strId || String(p.post_id) === strId || String(p.uuid) === strId
    );
    if (idx !== -1) {
      mockStore.communityPosts[idx] = { ...mockStore.communityPosts[idx], ...updateData };
      return formatPost(mockStore.communityPosts[idx]);
    }
    return null;
  },

  toggleCommunityLike: async (postId, userId = null) => {
    const userUuid = toUuid(userId || 'default-user');
    if (isSupabaseConfigured) {
      try {
        let postRecord = null;
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId)) {
          const { data } = await supabase.from('community_posts').select('id, post_id, likes, liked_by').eq('id', postId).maybeSingle();
          postRecord = data;
        } else {
          const num = Number(postId);
          if (!isNaN(num) && num > 0) {
            const { data } = await supabase.from('community_posts').select('id, post_id, likes, liked_by').eq('post_id', num).maybeSingle();
            postRecord = data;
          }
        }

        if (postRecord) {
          const currentLikedBy = Array.isArray(postRecord.liked_by) ? postRecord.liked_by : [];
          const alreadyLiked = currentLikedBy.includes(userUuid);
          let updatedLikedBy;
          let newLikes;
          let isLiked;

          if (alreadyLiked) {
            // Unlike: 1-time toggle off
            updatedLikedBy = currentLikedBy.filter((id) => id !== userUuid);
            newLikes = Math.max(0, (postRecord.likes || 1) - 1);
            isLiked = false;
          } else {
            // Like: 1-time toggle on
            updatedLikedBy = [...currentLikedBy, userUuid];
            newLikes = (postRecord.likes || 0) + 1;
            isLiked = true;
          }

          const { error: updateError } = await supabase
            .from('community_posts')
            .update({
              likes: newLikes,
              liked_by: updatedLikedBy,
            })
            .eq('id', postRecord.id);

          if (!updateError) {
            return { success: true, likes: newLikes, isLiked, likedBy: updatedLikedBy };
          }
          console.warn('[Supabase] toggleCommunityLike update error:', updateError.message);
        }
      } catch (err) {
        console.warn('[Supabase] toggleCommunityLike exception:', err.message);
      }
    }

    const post = mockStore.communityPosts.find((p) => p.id == postId || p.postId == postId);
    if (post) {
      if (!Array.isArray(post.liked_by)) post.liked_by = [];
      const alreadyLiked = post.liked_by.includes(userUuid);
      if (alreadyLiked) {
        post.liked_by = post.liked_by.filter((id) => id !== userUuid);
        post.likes = Math.max(0, (post.likes || 1) - 1);
        return { success: true, likes: post.likes, isLiked: false };
      } else {
        post.liked_by.push(userUuid);
        post.likes = (post.likes || 0) + 1;
        return { success: true, likes: post.likes, isLiked: true };
      }
    }
    return { success: true, likes: 1, isLiked: true };
  },

  addCommunityComment: async (postId, comment) => {
    if (isSupabaseConfigured) {
      try {
        let postRecord = null;
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId)) {
          const { data } = await supabase.from('community_posts').select('id, post_id').eq('id', postId).maybeSingle();
          postRecord = data;
        } else {
          const num = Number(postId);
          if (!isNaN(num) && num > 0) {
            const { data } = await supabase.from('community_posts').select('id, post_id').eq('post_id', num).maybeSingle();
            postRecord = data;
          }
        }

        const postUuid = postRecord?.id || (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId) ? postId : null);
        const postNumId = postRecord?.post_id || (!isNaN(Number(postId)) ? Number(postId) : null);

        let validAuthorId = null;
        if (comment.author_id || comment.authorId || comment.author?.id) {
          const rawId = comment.author_id || comment.authorId || comment.author?.id;
          if (typeof rawId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId)) {
            validAuthorId = rawId;
          }
        }

        const commentPayload = {
          post_id: postUuid,
          post_numeric_id: postNumId,
          author_id: validAuthorId,
          author_name: comment.author || 'Anonymous',
          text: comment.text,
          created_at: comment.createdAt || comment.created_at || new Date().toISOString(),
        };
        if (comment.is_bot !== undefined || comment.isBot !== undefined) {
          commentPayload.is_bot = Boolean(comment.is_bot ?? comment.isBot);
        }

        let { data: insertedComment, error } = await supabase.from('community_comments').insert([commentPayload]).select('*').single();
        let retryAttempts = 0;

        while (error && retryAttempts < 4) {
          retryAttempts++;
          const missingColMatch = error.message.match(/Could not find the '([^']+)' column/i);
          if (missingColMatch && missingColMatch[1]) {
            delete commentPayload[missingColMatch[1]];
            const retry = await supabase.from('community_comments').insert([commentPayload]).select('*').single();
            insertedComment = retry.data;
            error = retry.error;
            continue;
          }
          if (error.message.includes('author_id') || error.message.includes('foreign key')) {
            commentPayload.author_id = null;
            const retry = await supabase.from('community_comments').insert([commentPayload]).select('*').single();
            insertedComment = retry.data;
            error = retry.error;
            continue;
          }
          if (error.message.includes('post_numeric_id')) {
            delete commentPayload.post_numeric_id;
            const retry = await supabase.from('community_comments').insert([commentPayload]).select('*').single();
            insertedComment = retry.data;
            error = retry.error;
            continue;
          }
          break;
        }

        if (!error && insertedComment) {
          return {
            id: insertedComment.id,
            postId: insertedComment.post_id || insertedComment.post_numeric_id,
            author: insertedComment.author_name,
            authorName: insertedComment.author_name,
            text: insertedComment.text,
            time: 'Just now',
            createdAt: insertedComment.created_at,
            is_bot: Boolean(insertedComment.is_bot),
            isBot: Boolean(insertedComment.is_bot),
          };
        }
        if (error) {
          console.warn('[Supabase] addCommunityComment insert error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] addCommunityComment exception:', err.message);
      }
    }
    const post = mockStore.communityPosts.find((p) => p.id == postId || p.postId == postId);
    if (post) {
      if (!Array.isArray(post.comments)) post.comments = [];
      post.comments.push(comment);
    }
    return comment;
  },

  // ── Messages Persistent Store & Data Access ──
  getConversations: async (currentUserParam = null) => {
    let supabaseConvs = [];
    if (isSupabaseConfigured) {
      try {
        const { data: convs, error: convError } = await supabase
          .from('conversations')
          .select('*')
          .order('last_message_at', { ascending: false });

        if (!convError && Array.isArray(convs) && convs.length > 0) {
          const convIds = convs.map((c) => c.id).filter(Boolean);
          const { data: msgs } = await supabase
            .from('messages')
            .select('*')
            .in('conversation_id', convIds)
            .order('created_at', { ascending: true });

          const msgsByConv = {};
          (msgs || []).forEach((m) => {
            if (!msgsByConv[m.conversation_id]) msgsByConv[m.conversation_id] = [];
            msgsByConv[m.conversation_id].push({
              id: m.id,
              sender: m.sender_name,
              sender_name: m.sender_name,
              sender_id: m.sender_id,
              senderId: m.sender_id,
              text: m.text,
              time: m.created_at ? formatRelativeTime(m.created_at) : 'Recently',
              created_at: m.created_at,
              read: m.read,
            });
          });

          const hydratedConvs = convs.map((c) => {
            let meta = null;
            if (c.escrow_room && typeof c.escrow_room === 'string') {
              try {
                if (c.escrow_room.startsWith('{') || c.escrow_room.startsWith('LP_META:')) {
                  const jsonStr = c.escrow_room.startsWith('LP_META:') ? c.escrow_room.slice(8) : c.escrow_room;
                  meta = JSON.parse(jsonStr);
                }
              } catch (_) { }
            }

            const cMsgs = msgsByConv[c.id] || [];

            // If legacy row without metadata, deduce recipient name from context_anchor or escrow_room
            let fallbackRecipientName = null;
            if (!meta) {
              if (c.context_anchor && typeof c.context_anchor === 'string') {
                const match = c.context_anchor.match(/Regarding:\s*([^(]+)/i);
                if (match) fallbackRecipientName = match[1].trim();
              } else if (c.escrow_room && typeof c.escrow_room === 'string' && c.escrow_room.includes('Sprint Room')) {
                fallbackRecipientName = c.escrow_room.replace(' Sprint Room', '').trim();
              }
            }

            const status = meta?.status || (fallbackRecipientName ? 'accepted' : (c.status || 'accepted'));
            const requestedById = meta?.requestedById || c.requestedById || c.requested_by_id || (cMsgs[0]?.sender_id) || null;
            const requestedByName = meta?.requestedByName || c.requestedByName || c.requested_by_name || (cMsgs[0]?.sender_name) || null;
            const requestedByEmail = meta?.requestedByEmail || c.requestedByEmail || c.requested_by_email || null;
            const requestedToId = meta?.requestedToId || c.requestedToId || c.requested_to_id || null;
            const requestedToName = meta?.requestedToName || c.requestedToName || c.requested_to_name || fallbackRecipientName || null;
            const requestedToEmail = meta?.requestedToEmail || c.requestedToEmail || c.requested_to_email || null;
            const recipientName = meta?.recipientName || fallbackRecipientName || c.recipientName || c.recipient_name || 'Collaborator';
            const recipientId = meta?.recipientId || c.recipientId || c.recipient_id || requestedToId || null;
            const recipientEmail = meta?.recipientEmail || c.recipientEmail || c.recipient_email || requestedToEmail || null;
            const senderName = meta?.senderName || requestedByName || (cMsgs[0]?.sender_name) || null;
            const senderId = meta?.senderId || requestedById || (cMsgs[0]?.sender_id) || null;
            const senderEmail = meta?.senderEmail || requestedByEmail || null;

            const participants = meta?.participants || [
              { id: senderId, name: senderName, email: senderEmail, role: 'Founder' },
              { id: recipientId, name: recipientName, email: recipientEmail, role: c.subtitle || 'Collaborator' },
            ].filter((p) => p.name);

            return {
              ...c,
              status,
              requestedById,
              requestedByName,
              requestedByEmail,
              requestedToId,
              requestedToName,
              requestedToEmail,
              recipientName,
              recipientId,
              recipientEmail,
              senderName,
              senderId,
              senderEmail,
              participants,
              participantNames: [senderName, recipientName].filter(Boolean).map((n) => n.toLowerCase()),
              participantIds: [senderId, recipientId].filter(Boolean).map((id) => String(id).toLowerCase()),
              participantEmails: [senderEmail, recipientEmail].filter(Boolean).map((em) => String(em).toLowerCase()),
              messages: cMsgs,
            };
          });

          const userConvs = currentUserParam
            ? hydratedConvs.filter((c) => isUserParticipant(c, currentUserParam))
            : hydratedConvs;

          supabaseConvs = userConvs.map((c) => formatConversation(c, currentUserParam));
          if (supabaseConvs.length > 0) {
            return supabaseConvs;
          }
        }
      } catch (err) {
        console.warn('[Supabase] getConversations error:', err.message);
      }
    }

    const persisted = loadPersistedMessages();
    if (persisted && Array.isArray(persisted)) {
      mockStore.conversations = persisted;
    }

    const userConvs = currentUserParam
      ? (mockStore.conversations || []).filter((c) => isUserParticipant(c, currentUserParam))
      : [];

    return userConvs.map((c) => formatConversation(c, currentUserParam));
  },

  getConversationById: async (id, currentUserParam = null) => {
    let conv = null;
    if (isSupabaseConfigured) {
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let query = supabase.from('conversations').select('*');
        if (isUuid) {
          query = query.or(`id.eq.${id},context_anchor.ilike.%${id}%`);
        } else {
          query = query.ilike('context_anchor', `%${id}%`);
        }
        const { data: convData, error } = await query.maybeSingle();
        if (!error && convData) {
          const { data: msgs } = await supabase
            .from('messages')
            .select('*')
            .eq('conversation_id', convData.id)
            .order('created_at', { ascending: true });

          const cMsgs = (msgs || []).map((m) => ({
            id: m.id,
            sender: m.sender_name,
            sender_name: m.sender_name,
            sender_id: m.sender_id,
            senderId: m.sender_id,
            text: m.text,
            time: m.created_at ? formatRelativeTime(m.created_at) : 'Recently',
            created_at: m.created_at,
            read: m.read,
          }));

          let meta = null;
          if (convData.escrow_room && typeof convData.escrow_room === 'string') {
            try {
              if (convData.escrow_room.startsWith('{') || convData.escrow_room.startsWith('LP_META:')) {
                const jsonStr = convData.escrow_room.startsWith('LP_META:') ? convData.escrow_room.slice(8) : convData.escrow_room;
                meta = JSON.parse(jsonStr);
              }
            } catch (_) { }
          }

          let fallbackRecipientName = null;
          if (!meta) {
            if (convData.context_anchor && typeof convData.context_anchor === 'string') {
              const match = convData.context_anchor.match(/Regarding:\s*([^(]+)/i);
              if (match) fallbackRecipientName = match[1].trim();
            } else if (convData.escrow_room && typeof convData.escrow_room === 'string' && convData.escrow_room.includes('Sprint Room')) {
              fallbackRecipientName = convData.escrow_room.replace(' Sprint Room', '').trim();
            }
          }

          const status = meta?.status || (fallbackRecipientName ? 'accepted' : (convData.status || 'accepted'));
          const requestedById = meta?.requestedById || convData.requestedById || (cMsgs[0]?.sender_id) || null;
          const requestedByName = meta?.requestedByName || convData.requestedByName || (cMsgs[0]?.sender_name) || null;
          const requestedByEmail = meta?.requestedByEmail || convData.requestedByEmail || null;
          const requestedToId = meta?.requestedToId || convData.requestedToId || null;
          const requestedToName = meta?.requestedToName || convData.requestedToName || fallbackRecipientName || null;
          const requestedToEmail = meta?.requestedToEmail || convData.requestedToEmail || null;
          const recipientName = meta?.recipientName || fallbackRecipientName || convData.recipientName || 'Collaborator';
          const recipientId = meta?.recipientId || convData.recipientId || requestedToId || null;
          const recipientEmail = meta?.recipientEmail || convData.recipientEmail || requestedToEmail || null;
          const senderName = meta?.senderName || requestedByName || (cMsgs[0]?.sender_name) || null;
          const senderId = meta?.senderId || requestedById || (cMsgs[0]?.sender_id) || null;
          const senderEmail = meta?.senderEmail || requestedByEmail || null;

          const participants = meta?.participants || [
            { id: senderId, name: senderName, email: senderEmail, role: 'Founder' },
            { id: recipientId, name: recipientName, email: recipientEmail, role: convData.subtitle || 'Collaborator' },
          ].filter((p) => p.name);

          const fullConvData = {
            ...convData,
            status,
            requestedById,
            requestedByName,
            requestedByEmail,
            requestedToId,
            requestedToName,
            requestedToEmail,
            recipientName,
            recipientId,
            recipientEmail,
            senderName,
            senderId,
            senderEmail,
            participants,
            participantNames: [senderName, recipientName].filter(Boolean).map((n) => n.toLowerCase()),
            participantIds: [senderId, recipientId].filter(Boolean).map((id) => String(id).toLowerCase()),
            participantEmails: [senderEmail, recipientEmail].filter(Boolean).map((em) => String(em).toLowerCase()),
            messages: cMsgs,
          };

          if (currentUserParam && !isUserParticipant(fullConvData, currentUserParam)) {
            return null;
          }

          return formatConversation(fullConvData, currentUserParam);
        }
      } catch (err) {
        console.warn('[Supabase] getConversationById error:', err.message);
      }
    }
    if (!conv) {
      const persisted = loadPersistedMessages();
      if (persisted && Array.isArray(persisted)) {
        mockStore.conversations = persisted;
      }
      conv = (mockStore.conversations || []).find((c) => c.id === id || c.slug === id);
    }
    if (!conv) return null;

    if (currentUserParam && !isUserParticipant(conv, currentUserParam)) {
      return null;
    }

    return formatConversation(conv, currentUserParam);
  },

  sendMessage: async (conversationId, message, resolvedUser = null) => {
    if (isSupabaseConfigured) {
      try {
        let convUuid = null;
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conversationId)) {
          convUuid = conversationId;
        } else {
          const { data: convRow } = await supabase
            .from('conversations')
            .select('id')
            .or(`id.eq.${conversationId},context_anchor.ilike.%${conversationId}%`)
            .maybeSingle();
          convUuid = convRow?.id;
        }

        if (convUuid) {
          const senderUuid = (resolvedUser?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resolvedUser.id))
            ? resolvedUser.id
            : null;

          const senderDisplayName = message.sender || resolvedUser?.name || 'Founder';
          const { data: insertedMsg, error: msgErr } = await supabase
            .from('messages')
            .insert([{
              conversation_id: convUuid,
              sender_id: senderUuid,
              sender_name: senderDisplayName,
              text: message.text,
              read: true,
              created_at: new Date().toISOString(),
            }])
            .select('*')
            .single();

          if (!msgErr && insertedMsg) {
            try {
              const { data: convRow } = await supabase.from('conversations').select('*').eq('id', convUuid).maybeSingle();
              let meta = {};
              if (convRow?.escrow_room) {
                try {
                  const raw = convRow.escrow_room.startsWith('LP_META:') ? convRow.escrow_room.slice(8) : convRow.escrow_room;
                  meta = JSON.parse(raw);
                } catch (_) { }
              }
              const sNameLower = String(senderDisplayName || '').trim().toLowerCase();
              const reqToName = String(meta.requestedToName || '').trim().toLowerCase();
              if (meta.status === 'pending' && sNameLower && reqToName && sNameLower === reqToName) {
                meta.status = 'accepted';
                meta.acceptedAt = new Date().toISOString();
              }
              await supabase
                .from('conversations')
                .update({
                  last_message: message.text,
                  last_message_at: new Date().toISOString(),
                  ...(Object.keys(meta).length > 0 ? { escrow_room: 'LP_META:' + JSON.stringify(meta) } : {}),
                })
                .eq('id', convUuid);
            } catch (_) {
              await supabase
                .from('conversations')
                .update({
                  last_message: message.text,
                  last_message_at: new Date().toISOString(),
                })
                .eq('id', convUuid);
            }

            return {
              id: insertedMsg.id,
              conversationId: convUuid,
              sender: insertedMsg.sender_name,
              sender_name: insertedMsg.sender_name,
              senderId: insertedMsg.sender_id,
              sender_id: insertedMsg.sender_id,
              text: insertedMsg.text,
              time: 'Just now',
              createdAt: insertedMsg.created_at,
              created_at: insertedMsg.created_at,
              read: true,
              isSelf: true,
            };
          }
        }
      } catch (err) {
        console.warn('[Supabase] sendMessage error:', err.message);
      }
    }

    const conv = (mockStore.conversations || []).find((c) => c.id === conversationId || c.slug === conversationId);
    if (conv) {
      // Auto-accept if recipient replies to a pending message request
      const uid = resolvedUser?.id ? String(resolvedUser.id).trim().toLowerCase() : null;
      const uemail = resolvedUser?.email ? String(resolvedUser.email).trim().toLowerCase() : null;
      const reqToId = conv.requestedToId ? String(conv.requestedToId).trim().toLowerCase() : null;
      const reqToEmail = conv.requestedToEmail ? String(conv.requestedToEmail).trim().toLowerCase() : null;

      if (conv.status === 'pending' && ((uid && reqToId && uid === reqToId) || (uemail && reqToEmail && uemail === reqToEmail))) {
        conv.status = 'accepted';
        conv.acceptedAt = new Date().toISOString();
      }

      if (!conv.messages) conv.messages = [];
      conv.messages.push(message);
      conv.lastMessage = message.text;
      conv.last_message = message.text;
      conv.last_message_at = new Date().toISOString();
      savePersistedMessages(mockStore.conversations);
    }
    return message;
  },

  acceptConversation: async (conversationId, currentUser) => {
    const cId = String(conversationId).trim();
    const persisted = loadPersistedMessages();
    if (persisted && Array.isArray(persisted)) {
      mockStore.conversations = persisted;
    }

    const conv = (mockStore.conversations || []).find((c) => c.id === cId || c.slug === cId);
    if (conv) {
      conv.status = 'accepted';
      conv.acceptedAt = new Date().toISOString();
      savePersistedMessages(mockStore.conversations);
    }

    if (isSupabaseConfigured) {
      try {
        const { data: convRow } = await supabase
          .from('conversations')
          .select('*')
          .eq('id', cId)
          .maybeSingle();

        if (convRow) {
          let meta = {};
          if (convRow.escrow_room) {
            try {
              const raw = convRow.escrow_room.startsWith('LP_META:') ? convRow.escrow_room.slice(8) : convRow.escrow_room;
              meta = JSON.parse(raw);
            } catch (_) { }
          }
          meta.status = 'accepted';
          meta.acceptedAt = new Date().toISOString();

          const { data: convData } = await supabase
            .from('conversations')
            .update({
              escrow_room: 'LP_META:' + JSON.stringify(meta),
              last_message_at: new Date().toISOString(),
              is_active: true,
            })
            .eq('id', cId)
            .select('*')
            .single();

          if (convData) {
            return formatConversation({
              ...convData,
              ...meta,
              status: 'accepted',
            }, currentUser);
          }
        }
      } catch (err) {
        console.warn('[Supabase] acceptConversation error:', err.message);
      }
    }
    if (conv) {
      return formatConversation(conv, currentUser);
    }
    return null;
  },

  declineConversation: async (conversationId, currentUser) => {
    const cId = String(conversationId).trim();
    const persisted = loadPersistedMessages();
    if (persisted && Array.isArray(persisted)) {
      mockStore.conversations = persisted;
    }

    const conv = (mockStore.conversations || []).find((c) => c.id === cId || c.slug === cId);
    if (conv) {
      conv.status = 'declined';
      conv.declinedAt = new Date().toISOString();
      savePersistedMessages(mockStore.conversations);
    }

    if (isSupabaseConfigured) {
      try {
        const { data: convRow } = await supabase
          .from('conversations')
          .select('*')
          .eq('id', cId)
          .maybeSingle();

        if (convRow) {
          let meta = {};
          if (convRow.escrow_room) {
            try {
              const raw = convRow.escrow_room.startsWith('LP_META:') ? convRow.escrow_room.slice(8) : convRow.escrow_room;
              meta = JSON.parse(raw);
            } catch (_) { }
          }
          meta.status = 'declined';
          meta.declinedAt = new Date().toISOString();

          await supabase
            .from('conversations')
            .update({
              escrow_room: 'LP_META:' + JSON.stringify(meta),
              is_active: false,
            })
            .eq('id', cId);
        }
      } catch (err) {
        console.warn('[Supabase] declineConversation error:', err.message);
      }
    }
    return { success: true, conversationId: cId, status: 'declined' };
  },

  createConversation: async ({ recipientId, recipientName, recipientEmail, recipientAvatar, subtitle, contextAnchor, initialText, senderName, senderId, senderEmail, senderAvatar, currentUser }) => {
    const sId = senderId || currentUser?.id || null;
    const sName = senderName || currentUser?.name || 'Founder';
    const sEmail = senderEmail || currentUser?.email || null;
    const rId = recipientId || null;
    const rName = recipientName || 'Collaborator';
    const rEmail = recipientEmail || null;

    // Load persisted store to ensure latest conversations
    const persisted = loadPersistedMessages();
    if (persisted && Array.isArray(persisted)) {
      mockStore.conversations = persisted;
    }

    // Check if an existing conversation exists between these two users
    const sIdLower = sId ? String(sId).trim().toLowerCase() : null;
    const rIdLower = rId ? String(rId).trim().toLowerCase() : null;
    const sEmailLower = sEmail ? String(sEmail).trim().toLowerCase() : null;
    const rEmailLower = rEmail ? String(rEmail).trim().toLowerCase() : null;
    const sNameLower = sName ? String(sName).trim().toLowerCase() : null;
    const rNameLower = rName ? String(rName).trim().toLowerCase() : null;

    const existingConv = (mockStore.conversations || []).find((c) => {
      const cSId = c.senderId || c.sender_id ? String(c.senderId || c.sender_id).trim().toLowerCase() : null;
      const cRId = c.recipientId || c.recipient_id ? String(c.recipientId || c.recipient_id).trim().toLowerCase() : null;
      const cSEmail = c.senderEmail || c.sender_email ? String(c.senderEmail || c.sender_email).trim().toLowerCase() : null;
      const cREmail = c.recipientEmail || c.recipient_email ? String(c.recipientEmail || c.recipient_email).trim().toLowerCase() : null;
      const cSName = c.senderName || c.sender_name ? String(c.senderName || c.sender_name).trim().toLowerCase() : null;
      const cRName = c.recipientName || c.recipient_name ? String(c.recipientName || c.recipient_name).trim().toLowerCase() : null;
      const cReqById = c.requestedById || c.requested_by_id ? String(c.requestedById || c.requested_by_id).trim().toLowerCase() : null;
      const cReqToId = c.requestedToId || c.requested_to_id ? String(c.requestedToId || c.requested_to_id).trim().toLowerCase() : null;
      const cReqByName = c.requestedByName || c.requested_by_name ? String(c.requestedByName || c.requested_by_name).trim().toLowerCase() : null;
      const cReqToName = c.requestedToName || c.requested_to_name ? String(c.requestedToName || c.requested_to_name).trim().toLowerCase() : null;

      const idMatch = (sIdLower && rIdLower) && (
        (cSId === sIdLower && cRId === rIdLower) ||
        (cSId === rIdLower && cRId === sIdLower) ||
        (cReqById === sIdLower && cReqToId === rIdLower) ||
        (cReqById === rIdLower && cReqToId === sIdLower)
      );
      if (idMatch) return true;

      const emailMatch = (sEmailLower && rEmailLower) && (
        (cSEmail === sEmailLower && cREmail === rEmailLower) ||
        (cSEmail === rEmailLower && cREmail === sEmailLower)
      );
      if (emailMatch) return true;

      const nameMatch = (sNameLower && rNameLower) && (
        (cSName === sNameLower && cRName === rNameLower) ||
        (cSName === rNameLower && cRName === sNameLower) ||
        (cReqByName === sNameLower && cReqToName === rNameLower) ||
        (cReqByName === rNameLower && cReqToName === sNameLower)
      );
      if (nameMatch) return true;

      if (Array.isArray(c.participants) && c.participants.length >= 2) {
        const hasS = c.participants.some((p) => (sIdLower && p.id && String(p.id).toLowerCase() === sIdLower) || (sEmailLower && p.email && String(p.email).toLowerCase() === sEmailLower) || (sNameLower && p.name && String(p.name).toLowerCase() === sNameLower));
        const hasR = c.participants.some((p) => (rIdLower && p.id && String(p.id).toLowerCase() === rIdLower) || (rEmailLower && p.email && String(p.email).toLowerCase() === rEmailLower) || (rNameLower && p.name && String(p.name).toLowerCase() === rNameLower));
        if (hasS && hasR) return true;
      }
      return false;
    });

    if (existingConv) {
      if (rEmail && !existingConv.recipientEmail) existingConv.recipientEmail = rEmail;
      if (rId && !existingConv.recipientId) existingConv.recipientId = rId;
      if (rName && !existingConv.recipientName) existingConv.recipientName = rName;

      // If existing conversation was declined, re-opening starts a new pending request from sId
      if (existingConv.status === 'declined') {
        existingConv.status = 'pending';
        existingConv.requestedById = sId;
        existingConv.requestedByName = sName;
        existingConv.requestedByEmail = sEmail;
        existingConv.requestedToId = rId;
        existingConv.requestedToName = rName;
        existingConv.requestedToEmail = rEmail;
      }

      if (initialText) {
        // If recipient sends a message in a pending request, auto-accept
        const reqToId = existingConv.requestedToId ? String(existingConv.requestedToId).trim().toLowerCase() : null;
        const reqToEmail = existingConv.requestedToEmail ? String(existingConv.requestedToEmail).trim().toLowerCase() : null;
        if (existingConv.status === 'pending' && ((sIdLower && reqToId && sIdLower === reqToId) || (sEmailLower && reqToEmail && sEmailLower === reqToEmail))) {
          existingConv.status = 'accepted';
          existingConv.acceptedAt = new Date().toISOString();
        }

        const newMsg = {
          id: 'msg-' + Date.now(),
          sender: sName,
          sender_name: sName,
          sender_id: sId,
          senderId: sId,
          sender_email: sEmail,
          isSelf: true,
          text: initialText,
          time: 'Just now',
          created_at: new Date().toISOString(),
        };
        if (!existingConv.messages) existingConv.messages = [];
        existingConv.messages.push(newMsg);
        existingConv.lastMessage = initialText;
        existingConv.last_message = initialText;
        existingConv.last_message_at = new Date().toISOString();
        savePersistedMessages(mockStore.conversations);
      }

      return formatConversation(existingConv, { id: sId, name: sName, email: sEmail });
    }

    const initials = rName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || 'CO';

    const participants = [
      {
        id: sId,
        name: sName,
        email: sEmail,
        role: currentUser?.role || 'Founder',
        avatar: senderAvatar || (sName.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'ME'),
        avatarBg: 'bg-emerald-100 text-emerald-800',
      },
      {
        id: rId,
        name: rName,
        email: rEmail,
        role: subtitle || 'Collaborator',
        avatar: recipientAvatar || initials,
        avatarBg: 'bg-indigo-100 text-indigo-700',
      },
    ];

    const meta = {
      status: 'pending',
      requestedById: sId,
      requestedByName: sName,
      requestedByEmail: sEmail,
      requestedToId: rId,
      requestedToName: rName,
      requestedToEmail: rEmail,
      senderId: sId,
      senderName: sName,
      senderEmail: sEmail,
      recipientId: rId,
      recipientName: rName,
      recipientEmail: rEmail,
      participants,
    };

    if (isSupabaseConfigured) {
      try {
        const { data: insertedConv, error } = await supabase
          .from('conversations')
          .insert([{
            context_anchor: contextAnchor || ('Regarding: ' + rName + (subtitle ? ' (' + subtitle + ')' : '')),
            subtitle: subtitle || 'Sprint Discussion',
            escrow_room: 'LP_META:' + JSON.stringify(meta),
            last_message: initialText || '',
            last_message_at: new Date().toISOString(),
            is_active: true,
          }])
          .select('*')
          .single();

        if (!error && insertedConv) {
          let messages = [];
          if (initialText) {
            const validSenderUuid = (sId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sId)) ? sId : null;
            const { data: insertedMsg } = await supabase
              .from('messages')
              .insert([{
                conversation_id: insertedConv.id,
                sender_id: validSenderUuid,
                sender_name: sName,
                text: initialText,
                read: true,
                created_at: new Date().toISOString(),
              }])
              .select('*')
              .single();

            if (insertedMsg) {
              messages.push({
                id: insertedMsg.id,
                sender: insertedMsg.sender_name,
                sender_name: insertedMsg.sender_name,
                sender_id: insertedMsg.sender_id,
                senderId: insertedMsg.sender_id,
                text: insertedMsg.text,
                time: 'Just now',
                created_at: insertedMsg.created_at,
                isSelf: true,
              });
            }
          }

          insertedConv.messages = messages;
          insertedConv.participants = participants;
          insertedConv.recipientName = rName;
          insertedConv.recipientId = rId;
          insertedConv.recipientEmail = rEmail;
          insertedConv.senderName = sName;
          insertedConv.senderId = sId;
          insertedConv.senderEmail = sEmail;
          insertedConv.status = 'pending';
          insertedConv.requestedById = sId;
          insertedConv.requestedByName = sName;
          insertedConv.requestedByEmail = sEmail;
          insertedConv.requestedToId = rId;
          insertedConv.requestedToName = rName;
          insertedConv.requestedToEmail = rEmail;

          // Also keep mockStore in sync as fallback
          const existingMockIdx = (mockStore.conversations || []).findIndex((c) => c.id === insertedConv.id);
          if (existingMockIdx >= 0) {
            mockStore.conversations[existingMockIdx] = insertedConv;
          } else {
            mockStore.conversations.unshift(insertedConv);
          }
          savePersistedMessages(mockStore.conversations);

          return formatConversation(insertedConv, { id: sId, name: sName, email: sEmail });
        }
      } catch (err) {
        console.warn('[Supabase] createConversation error:', err.message);
      }
    }

    const newId = 'conv-' + Date.now();
    const newConv = {
      id: newId,
      slug: newId,
      name: rName,
      recipientName: rName,
      recipientId: rId,
      recipientEmail: rEmail,
      senderName: sName,
      senderId: sId,
      senderEmail: sEmail,
      status: 'pending',
      requestedById: sId,
      requestedByName: sName,
      requestedByEmail: sEmail,
      requestedToId: rId,
      requestedToName: rName,
      requestedToEmail: rEmail,
      subtitle: subtitle || 'Sprint Discussion',
      subtitleColor: 'text-indigo-600',
      avatar: initials,
      avatarBg: 'bg-indigo-100 text-indigo-700',
      contextAnchor: contextAnchor || ('Regarding: ' + rName),
      escrowRoom: (rName || 'Sprint') + ' Sprint Room',
      lastMessage: initialText || '',
      last_message: initialText || '',
      last_message_at: new Date().toISOString(),
      participants,
      participantIds: [sId, rId].filter(Boolean),
      participantNames: [sName.toLowerCase(), rName.toLowerCase()].filter(Boolean),
      participantEmails: [sEmail?.toLowerCase(), rEmail?.toLowerCase()].filter(Boolean),
      messages: initialText ? [{
        id: 'msg-' + Date.now(),
        sender: sName,
        sender_name: sName,
        sender_id: sId,
        senderId: sId,
        sender_email: sEmail,
        isSelf: true,
        text: initialText,
        time: 'Just now',
        created_at: new Date().toISOString(),
      }] : [],
    };

    mockStore.conversations.unshift(newConv);
    savePersistedMessages(mockStore.conversations);
    return formatConversation(newConv, { id: sId, name: sName, email: sEmail });
  },

  // ── Users / Navbar ──
  getUsers: async (filters = {}) => {
    const cacheKey = `users:${filters.search || ''}:${filters.is_bot || ''}`;
    const cached = usersCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < USERS_CACHE_TTL_MS)) {
      return cached.data;
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('users').select('*');
        if (!error && Array.isArray(data)) {
          const excludedNames = new Set(['abc', 'qw', 'venture architect']);
          let users = data
            .filter((u) => {
              const nm = String(u.name || '').trim().toLowerCase();
              const proj = String(u.project_name || '').trim().toLowerCase();
              if (!nm || excludedNames.has(nm) || proj === 'test project') return false;
              return true;
            })
            .map(formatUser);

          // Sort so Launchpad Official is first, followed by the 30 South Indian Founders, followed by signed-up users
          users.sort((a, b) => {
            const aIsOfficial = a.name === 'Launchpad Official';
            const bIsOfficial = b.name === 'Launchpad Official';
            if (aIsOfficial && !bIsOfficial) return -1;
            if (!aIsOfficial && bIsOfficial) return 1;
            const aIsFounder = String(a.id || '').startsWith('f0000000-');
            const bIsFounder = String(b.id || '').startsWith('f0000000-');
            if (aIsFounder && !bIsFounder) return -1;
            if (!aIsFounder && bIsFounder) return 1;
            if (aIsFounder && bIsFounder) return String(a.id).localeCompare(String(b.id));
            return 0;
          });

          if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
            const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
            users = users.filter((u) => u.is_bot === isBotBool);
          }

          if (filters.search) {
            const q = filters.search.toLowerCase();
            users = users.filter((u) =>
              u.name.toLowerCase().includes(q) ||
              u.role.toLowerCase().includes(q) ||
              u.projectName.toLowerCase().includes(q) ||
              (u.location && u.location.toLowerCase().includes(q))
            );
          }
          usersCache.set(cacheKey, { timestamp: Date.now(), data: users });
          return users;
        }
      } catch (err) {
        console.warn('[Supabase] getUsers error:', err.message);
      }
    }

    let users = mockStore.users.map(formatUser);
    if (filters.is_bot !== undefined && filters.is_bot !== 'all' && filters.is_bot !== '') {
      const isBotBool = filters.is_bot === true || filters.is_bot === 'true';
      users = users.filter((u) => u.is_bot === isBotBool);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      users = users.filter((u) => u.name.toLowerCase().includes(q) || u.role.toLowerCase().includes(q) || u.projectName.toLowerCase().includes(q));
    }
    usersCache.set(cacheKey, { timestamp: Date.now(), data: users });
    return users;
  },


  toggleUserBotStatus: async (userId, isBot) => {
    clearUsersCache();
    const isBotBool = Boolean(isBot);
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('users')
          .update({ is_bot: isBotBool })
          .eq('id', userId)
          .select()
          .maybeSingle();

        if (isBotBool && data) {
          await supabase.from('bot_users').upsert({
            user_id: data.id,
            name: data.name,
            email: data.email,
            bot_type: 'community_bot',
          }, { onConflict: 'user_id' });
        } else if (!isBotBool) {
          await supabase.from('bot_users').delete().eq('user_id', userId);
        }

        if (!error && data) return formatUser(data);
      } catch (err) {
        console.warn('[Supabase] toggleUserBotStatus error:', err.message);
      }
    }

    const local = mockStore.users.find((u) => String(u.id) === String(userId));
    if (local) {
      local.is_bot = isBotBool;
      local.isBot = isBotBool;
      return formatUser(local);
    }
    return null;
  },

  getUserById: async (id) => {
    if (!id) return null;
    const cleanId = decodeURIComponent(String(id)).trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
    if (isSupabaseConfigured) {
      try {
        if (isUuid) {
          const { data, error } = await supabase.from('users').select('*').eq('id', cleanId).maybeSingle();
          if (!error && data) return formatUser(data);
        } else {
          const { data, error } = await supabase
            .from('users')
            .select('*')
            .or(`name.ilike.${cleanId},email.ilike.${cleanId}`)
            .limit(1)
            .maybeSingle();
          if (!error && data) return formatUser(data);
        }
      } catch (err) {
        console.warn('[Supabase] getUserById error:', err.message);
      }
    }
    const user = mockStore.users.find(
      (u) => u.id === cleanId || (u.name && u.name.toLowerCase() === cleanId.toLowerCase())
    );
    return user ? formatUser(user) : null;
  },

  getUserByEmail: async (email) => {
    if (!email) return null;
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('users').select('*').ilike('email', email.trim()).maybeSingle();
        if (!error && data) return formatUser(data);
      } catch (err) {
        console.warn('[Supabase] getUserByEmail error:', err.message);
      }
    }
    const user = mockStore.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    return user ? formatUser(user) : null;
  },

  getUserWithPassword: async (email) => {
    if (!email) return null;
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('users').select('*').ilike('email', email.trim()).maybeSingle();
        if (!error && data) {
          return {
            ...formatUser(data),
            passwordHash: data.password_hash || data.password,
          };
        }
      } catch (err) {
        console.warn('[Supabase] getUserWithPassword error:', err.message);
      }
    }
    const user = mockStore.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    return user ? { ...formatUser(user), passwordHash: user.passwordHash || user.password_hash || null } : null;
  },

  createUser: async (userData) => {
    const displayName = (userData.name || userData.fullName || 'Founder').trim();
    const initials = displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'LP';

    const newRecord = {
      name: displayName,
      email: userData.email.toLowerCase().trim(),
      password_hash: userData.passwordHash || null,
      avatar: userData.avatar || initials,
      avatar_bg: userData.avatarBg || 'bg-emerald-100 text-emerald-800',
      role: userData.role || 'Founder',
      headline: userData.headline || '',
      bio: userData.bio || '',
      project_name: userData.projectName || '',
      cohort_day: 1,
      open_bandwidth_hours: 10,
      skills: userData.skills || [],
      track: userData.track || 'Engineering',
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('users')
          .insert([newRecord])
          .select()
          .single();
        if (!error && data) {
          return formatUser(data);
        }
        if (error) {
          console.warn('[Supabase] createUser error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] createUser exception:', err.message);
      }
    }

    const localUser = {
      id: `u-${Date.now()}`,
      ...newRecord,
    };
    mockStore.users.unshift(localUser);
    return formatUser(localUser);
  },

  updateUserProfile: async (userId, updates = {}) => {
    clearUsersCache();
    if (!userId) return null;
    const cleanId = String(userId).trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
    if (isSupabaseConfigured) {
      try {
        const allowedColumns = [
          'name', 'avatar', 'avatar_bg', 'role', 'project_name',
          'cohort_day', 'open_bandwidth_hours', 'skills', 'track',
          'headline', 'bio', 'github', 'twitter', 'email_notifications',
          'sprint_invites', 'weekly_digest'
        ];
        const updatePayload = {};
        for (const col of allowedColumns) {
          if (updates[col] !== undefined) updatePayload[col] = updates[col];
          const camel = col.replace(/_([a-z])/g, (_, g) => g.toUpperCase());
          if (updates[camel] !== undefined && updatePayload[col] === undefined) {
            updatePayload[col] = updates[camel];
          }
        }

        // Serialize topic_preferences and stage into skills array for non-breaking schema persistence
        const topicPrefs = updates.topic_preferences || updates.topicPreferences;
        const stageVal = updates.stage;
        if (topicPrefs || stageVal !== undefined || updatePayload.skills !== undefined) {
          let existingUser = null;
          if (!Array.isArray(updatePayload.skills) || !topicPrefs || stageVal === undefined) {
            try {
              existingUser = await db.getUserById(cleanId);
            } catch {
              existingUser = null;
            }
          }

          let baseSkills = Array.isArray(updatePayload.skills)
            ? [...updatePayload.skills]
            : (Array.isArray(updates.skills)
              ? [...updates.skills]
              : (Array.isArray(existingUser?.skills) ? [...existingUser.skills] : []));

          // Filter out existing serialized prefs
          baseSkills = baseSkills.filter((s) => typeof s === 'string' && !s.startsWith('pref:'));

          const effectivePrefs = (topicPrefs && typeof topicPrefs === 'object')
            ? topicPrefs
            : (existingUser?.topic_preferences || existingUser?.topicPreferences || null);

          if (effectivePrefs && typeof effectivePrefs === 'object') {
            Object.entries(effectivePrefs).forEach(([topic, weight]) => {
              if (typeof weight === 'number') {
                baseSkills.push(`pref:${topic}:${weight}`);
              }
            });
          }

          const effectiveStage = stageVal !== undefined
            ? stageVal
            : (existingUser?.stage !== undefined && existingUser?.stage !== null ? existingUser.stage : undefined);

          if (effectiveStage !== undefined && effectiveStage !== null) {
            baseSkills.push(`pref:stage:${effectiveStage}`);
          }
          updatePayload.skills = baseSkills;
        }
        updatePayload.updated_at = new Date().toISOString();

        let query = supabase.from('users').update(updatePayload);
        if (isUuid) {
          query = query.eq('id', cleanId);
        } else {
          query = query.ilike('email', cleanId);
        }
        const { data, error } = await query.select().maybeSingle();
        if (!error && data) return formatUser(data);
        if (error) console.warn('[Supabase] updateUserProfile error:', error.message);
      } catch (err) {
        console.warn('[Supabase] updateUserProfile exception:', err.message);
      }
    }
    const local = mockStore.users.find((u) => u.id === cleanId || u.email === cleanId);
    if (local) {
      Object.assign(local, updates);
      return formatUser(local);
    }
    return null;
  },

  getCurrentUser: async () => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('users').select('*').eq('email', 'ananya@launchpad.build').maybeSingle();
        if (!error && data) return formatUser(data);
        const { data: anyUser } = await supabase.from('users').select('*').limit(1).maybeSingle();
        if (anyUser) return formatUser(anyUser);
      } catch (err) {
        console.warn('[Supabase] getCurrentUser error:', err.message);
      }
    }
    const fallbackUser = {
      id: 'f0000000-0000-0000-0000-000000000001',
      name: 'Launchpad Founder',
      email: 'founder@launchpad.build',
      avatar: 'LF',
      role: 'Founder',
      skills: [],
      track: 'Engineering',
      cohort_day: 1,
    };
    return (mockStore.users?.[0] ? formatUser(mockStore.users[0]) : null) || fallbackUser;
  },

  // ── Idea Submissions (SubmitIdeaView 5 Chapters) ──
  getIdeas: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('idea_submissions').select('*').order('created_at', { ascending: false });
        if (filters.email) query = query.ilike('email', filters.email.trim());
        if (filters.userId) query = query.eq('user_id', filters.userId);
        if (filters.status) query = query.eq('status', filters.status);
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          return data.map(formatIdea);
        }
      } catch (err) {
        console.warn('[Supabase] getIdeas error:', err.message);
      }
    }
    let ideas = (mockStore.ideas || []).map(formatIdea);
    if (filters.email) {
      ideas = ideas.filter((i) => i.email.toLowerCase() === filters.email.toLowerCase().trim());
    }
    if (filters.userId) {
      ideas = ideas.filter((i) => i.userId === filters.userId);
    }
    if (filters.status) {
      ideas = ideas.filter((i) => i.status === filters.status);
    }
    return ideas;
  },


  getIdeaById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('idea_submissions').select('*').eq('id', id).maybeSingle();
        if (!error && data) return formatIdea(data);
      } catch (err) {
        console.warn('[Supabase] getIdeaById error:', err.message);
      }
    }
    const found = (mockStore.ideas || []).find((i) => i.id === id || i.submissionId === id);
    return found ? formatIdea(found) : null;
  },

  createIdea: async (ideaData) => {
    const newId = `idea-${Date.now()}`;
    const newRecord = {
      id: newId,
      submissionId: newId,
      status: ideaData.status || 'under-review',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...ideaData,
    };

    if (isSupabaseConfigured) {
      try {
        const payload = {
          full_name: ideaData.fullName || ideaData.full_name || 'Founder',
          email: ideaData.email,
          phone: ideaData.phone || '',
          city: ideaData.city || '',
          role_description: ideaData.roleDescription || ideaData.role_description || '',
          skills: ideaData.skills || [],
          has_built_before: ideaData.hasBuiltBefore || ideaData.has_built_before || '',
          past_build_note: ideaData.pastBuildNote || ideaData.past_build_note || '',
          origin_story: ideaData.originStory || ideaData.origin_story || '',
          origin_source: ideaData.originSource || ideaData.origin_source || '',
          actions_taken: ideaData.actionsTaken || ideaData.actions_taken || [],
          problem_statement: ideaData.problemStatement || ideaData.problem_statement || '',
          pain_level: Number(ideaData.painLevel || ideaData.pain_level) || 3,
          has_spoken_to_users: ideaData.hasSpokenToUsers || ideaData.has_spoken_to_users || '',
          spoken_to_users_note: ideaData.spokenToUsersNote || ideaData.spoken_to_users_note || '',
          solution_description: ideaData.solutionDescription || ideaData.solution_description || '',
          needs_most: ideaData.needsMost || ideaData.needs_most || [],
          biggest_worry: ideaData.biggestWorry || ideaData.biggest_worry || '',
          audience_scale: ideaData.audienceScale || ideaData.audience_scale || '',
          would_pay: ideaData.wouldPay || ideaData.would_pay || '',
          thirty_day_plan: ideaData.thirtyDayPlan || ideaData.thirty_day_plan || '',
          status: ideaData.status || 'under-review',
        };

        if (ideaData.userId) {
          const candidateUuid = toUuid(ideaData.userId);
          const { data: userExists } = await supabase.from('users').select('id').eq('id', candidateUuid).maybeSingle();
          if (userExists) {
            payload.user_id = candidateUuid;
          }
        }

        // Try inserting with startup_name if provided
        let insertPayload = { ...payload };
        if (ideaData.startupName || ideaData.startup_name) {
          insertPayload.startup_name = ideaData.startupName || ideaData.startup_name;
        }

        let { data, error } = await supabase.from('idea_submissions').insert([insertPayload]).select().single();

        // If startup_name column does not exist in schema cache, retry without startup_name
        if (error && (error.code === 'PGRST204' || error.message?.includes('startup_name'))) {
          const retry = await supabase.from('idea_submissions').insert([payload]).select().single();
          data = retry.data;
          error = retry.error;
        }

        // If foreign key constraint failed on user_id, retry without user_id
        if (error && error.code === '23503') {
          delete payload.user_id;
          const retry = await supabase.from('idea_submissions').insert([payload]).select().single();
          data = retry.data;
          error = retry.error;
        }

        if (!error && data) {
          return formatIdea({
            ...data,
            startup_name: ideaData.startupName || ideaData.startup_name || data.startup_name || '',
          });
        }
        if (error) console.warn('[Supabase] createIdea error:', error.message);
      } catch (err) {
        console.warn('[Supabase] createIdea error:', err.message);
      }
    }

    if (!mockStore.ideas) mockStore.ideas = [];
    mockStore.ideas.unshift(newRecord);
    return formatIdea(newRecord);
  },

  saveIdeaDraft: async (draftData) => {
    const draftId = draftData.id || draftData.submissionId || `draft-${Date.now()}`;
    const nowIso = new Date().toISOString();

    if (isSupabaseConfigured) {
      try {
        const payload = {
          full_name: draftData.fullName || draftData.full_name || 'Founder',
          email: draftData.email || '',
          phone: draftData.phone || '',
          city: draftData.city || '',
          role_description: draftData.roleDescription || draftData.role_description || '',
          skills: Array.isArray(draftData.skills) ? draftData.skills : [],
          has_built_before: draftData.hasBuiltBefore || draftData.has_built_before || '',
          past_build_note: draftData.pastBuildNote || draftData.past_build_note || '',
          origin_story: draftData.originStory || draftData.origin_story || '',
          origin_source: draftData.originSource || draftData.origin_source || '',
          actions_taken: Array.isArray(draftData.actionsTaken) ? draftData.actionsTaken : (Array.isArray(draftData.actions_taken) ? draftData.actions_taken : []),
          problem_statement: draftData.problemStatement || draftData.problem_statement || '',
          pain_level: Number(draftData.painLevel || draftData.pain_level) || 3,
          has_spoken_to_users: draftData.hasSpokenToUsers || draftData.has_spoken_to_users || '',
          spoken_to_users_note: draftData.spokenToUsersNote || draftData.spoken_to_users_note || '',
          solution_description: draftData.solutionDescription || draftData.solution_description || '',
          needs_most: Array.isArray(draftData.needsMost) ? draftData.needsMost : (Array.isArray(draftData.needs_most) ? draftData.needs_most : []),
          biggest_worry: draftData.biggestWorry || draftData.biggest_worry || '',
          audience_scale: draftData.audienceScale || draftData.audience_scale || '',
          would_pay: draftData.wouldPay || draftData.would_pay || '',
          thirty_day_plan: draftData.thirtyDayPlan || draftData.thirty_day_plan || '',
          status: 'draft',
          updated_at: nowIso,
        };

        if (draftData.startupName || draftData.startup_name) {
          payload.startup_name = draftData.startupName || draftData.startup_name;
        }

        // Check if a draft already exists for this email in Supabase
        let existingDraft = null;
        if (draftData.email) {
          const { data: found } = await supabase
            .from('idea_submissions')
            .select('id')
            .ilike('email', draftData.email.trim())
            .eq('status', 'draft')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (found) existingDraft = found;
        }

        if (existingDraft?.id) {
          let { data, error } = await supabase
            .from('idea_submissions')
            .update(payload)
            .eq('id', existingDraft.id)
            .select()
            .single();
          if (error && (error.code === 'PGRST204' || error.message?.includes('startup_name'))) {
            delete payload.startup_name;
            const retry = await supabase.from('idea_submissions').update(payload).eq('id', existingDraft.id).select().single();
            data = retry.data;
            error = retry.error;
          }
          if (!error && data) {
            return formatIdea({ ...data, startup_name: draftData.startupName || data.startup_name || '' });
          }
        } else {
          if (draftData.userId) {
            const candidateUuid = toUuid(draftData.userId);
            const { data: userExists } = await supabase.from('users').select('id').eq('id', candidateUuid).maybeSingle();
            if (userExists) payload.user_id = candidateUuid;
          }
          let { data, error } = await supabase
            .from('idea_submissions')
            .insert([payload])
            .select()
            .single();
          if (error && (error.code === 'PGRST204' || error.message?.includes('startup_name'))) {
            delete payload.startup_name;
            const retry = await supabase.from('idea_submissions').insert([payload]).select().single();
            data = retry.data;
            error = retry.error;
          }
          if (!error && data) {
            return formatIdea({ ...data, startup_name: draftData.startupName || data.startup_name || '' });
          }
        }
      } catch (err) {
        console.warn('[Supabase] saveIdeaDraft notice:', err.message);
      }
    }

    if (!mockStore.ideas) mockStore.ideas = [];
    const existing = mockStore.ideas.find((i) => i.id === draftId || (draftData.email && i.email === draftData.email && i.status === 'draft'));
    if (existing) {
      Object.assign(existing, draftData, { status: 'draft', updatedAt: nowIso });
      return formatIdea(existing);
    }
    const newDraft = {
      id: draftId,
      submissionId: draftId,
      status: 'draft',
      createdAt: nowIso,
      updatedAt: nowIso,
      ...draftData,
    };
    mockStore.ideas.unshift(newDraft);
    return formatIdea(newDraft);
  },

  updateIdeaStatus: async (id, status) => {
    let updatedIdea = null;
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('idea_submissions')
          .update({ status, updated_at: new Date().toISOString() })
          .or(`id.eq.${id},submission_id.eq.${id}`)
          .select()
          .single();
        if (!error && data) {
          updatedIdea = formatIdea(data);
        }
      } catch (err) {
        console.warn('[Supabase] updateIdeaStatus error:', err.message);
      }
    }
    if (mockStore.ideas) {
      const idea = mockStore.ideas.find((i) => i.id === id || i.submissionId === id);
      if (idea) {
        idea.status = status;
        idea.updatedAt = new Date().toISOString();
        if (!updatedIdea) updatedIdea = formatIdea(idea);
      }
    }
    return { success: true, id, status, idea: updatedIdea };
  },

  // ── Founder AI Guidance (MyJourneyView) ──
  getGuidanceSessions: async (userId) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('journey_guidance_sessions')
          .select('*')
          .order('updated_at', { ascending: false });
        if (userId) query = query.eq('user_id', userId);
        const { data, error } = await query;
        if (!error && Array.isArray(data) && data.length > 0) return data;
      } catch (err) {
        console.warn('[Supabase] getGuidanceSessions error:', err.message);
      }
    }
    return mockStore.guidanceSessions || [];
  },

  getGuidanceMessages: async (sessionId) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_guidance_messages')
          .select('*')
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true });
        if (!error && Array.isArray(data)) return data;
      } catch (err) {
        console.warn('[Supabase] getGuidanceMessages error:', err.message);
      }
    }
    if (!mockStore.guidanceMessages) return [];
    return mockStore.guidanceMessages.filter((m) => m.session_id === sessionId);
  },

  createGuidanceSession: async ({ userId, title, sprintDay = 8, sprintPhase = 'Phase 2: MVP Sprint', topic = 'general' }) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_guidance_sessions')
          .insert([{
            user_id: userId || null,
            title: title || 'Founder Build Guidance Session',
            sprint_day: sprintDay,
            sprint_phase: sprintPhase,
            topic,
          }])
          .select()
          .single();
        if (!error && data) return data;
      } catch (err) {
        console.warn('[Supabase] createGuidanceSession error:', err.message);
      }
    }
    const newSession = {
      id: 'session-' + Date.now(),
      user_id: userId || null,
      title: title || 'Founder Build Guidance Session',
      sprint_day: sprintDay,
      sprint_phase: sprintPhase,
      topic,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (!mockStore.guidanceSessions) mockStore.guidanceSessions = [];
    mockStore.guidanceSessions.unshift(newSession);
    return newSession;
  },


  // ── Journey Missions & Submissions (MyJourneyView) ──
  uploadJourneyAttachmentFile: async (file, req = null) => {
    if (!file) throw new Error('No attachment file provided');
    const originalName = file.originalname || 'proof-attachment';
    const ext = (path.extname(originalName) || '.png').toLowerCase().replace('.', '');
    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext) || (file.mimetype && file.mimetype.startsWith('image/'));
    const isVideo = ['mp4', 'webm', 'mov', 'mkv', 'ogg', 'avi'].includes(ext) || (file.mimetype && file.mimetype.startsWith('video/'));
    const mediaType = isImage ? 'image' : isVideo ? 'video' : 'file';

    const sizeBytes = file.size || (file.buffer ? file.buffer.length : 0);
    const formattedSize =
      sizeBytes > 1024 * 1024
        ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;

    const uniqueId = `att_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${ext}`;
    const fileBuffer = file.buffer || (file.path ? fs.readFileSync(file.path) : null);

    let publicUrl = null;
    let storageType = 'local';

    // 1. Try Cloudflare R2 first if configured
    if (r2Client && fileBuffer) {
      try {
        const r2Key = `journey-attachments/journey/${filename}`;
        await r2Client.send(
          new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: r2Key,
            Body: fileBuffer,
            ContentType: file.mimetype || (isImage ? 'image/png' : isVideo ? 'video/mp4' : 'application/octet-stream'),
          })
        );
        publicUrl = `${R2_PUBLIC_BASE_URL}/${r2Key}`;
        storageType = 'r2';
        console.log(`[Cloudflare R2] Uploaded journey attachment: ${r2Key} -> ${publicUrl}`);
      } catch (r2Err) {
        console.warn('[Cloudflare R2] Journey attachment upload error:', r2Err.message);
      }
    }

    // 2. Try Supabase Storage next if configured
    if (!publicUrl && isSupabaseConfigured && fileBuffer) {
      const bucketsToTry = ['journey-attachments', 'community-media'];
      for (const bucket of bucketsToTry) {
        try {
          const filePath = `journey/${filename}`;
          const { data, error } = await supabase.storage
            .from(bucket)
            .upload(filePath, fileBuffer, {
              contentType: file.mimetype || (isImage ? 'image/png' : isVideo ? 'video/mp4' : 'application/octet-stream'),
              upsert: true,
            });

          if (!error && data) {
            const { data: publicUrlData } = supabase.storage
              .from(bucket)
              .getPublicUrl(filePath);

            if (publicUrlData?.publicUrl) {
              publicUrl = publicUrlData.publicUrl;
              storageType = 'supabase';
              break;
            }
          }
        } catch (_storageErr) {
          // fallback to disk
        }
      }
    }

    // 2. Local disk fallback (served via Express static /uploads endpoint)
    if (!publicUrl) {
      try {
        const uploadDir = process.env.UPLOAD_DIR || 'uploads';
        const journeyDir = path.join(uploadDir, 'journey');
        if (!fs.existsSync(journeyDir)) fs.mkdirSync(journeyDir, { recursive: true });
        const localFilePath = path.join(journeyDir, filename);
        if (fileBuffer) {
          fs.writeFileSync(localFilePath, fileBuffer);
        }

        const host = req ? req.get('host') : (process.env.BACKEND_HOST || 'localhost:5000');
        const protocol = req ? req.protocol : (process.env.NODE_ENV === 'production' ? 'https' : 'http');
        publicUrl = `${protocol}://${host}/uploads/journey/${filename}`;
      } catch (fsErr) {
        console.warn('[Journey Attachment] Local write warning:', fsErr.message);
        publicUrl = `/uploads/journey/${filename}`;
      }
    }

    return {
      success: true,
      file: {
        id: uniqueId,
        name: originalName,
        size: formattedSize,
        sizeBytes,
        type: mediaType,
        mimetype: file.mimetype || (isImage ? 'image/png' : isVideo ? 'video/mp4' : 'application/octet-stream'),
        url: publicUrl,
        filename,
        storage: storageType,
      },
    };
  },

  submitJourneyMission: async ({ subtaskId, day, explanation, proofLink, attachedFiles = [], blockerNote = '', postToCommunity = false, userId = null }) => {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validUserId = (userId && UUID_REGEX.test(userId)) ? userId : (userId ? toUuid(userId) : null);
    let savedRow = null;

    // Normalize attached files array
    const normalizedAttachments = Array.isArray(attachedFiles)
      ? attachedFiles.map((f, idx) => ({
        id: f.id || `att_${Date.now()}_${idx}`,
        name: f.name || `Proof Attachment ${idx + 1}`,
        size: f.size || '',
        type: f.type || 'file',
        url: f.url || '',
        mimetype: f.mimetype || '',
      }))
      : [];

    const weekNum = Math.min(Math.max(Number(day) || 1, 1), 4);
    const validSubtaskId = (subtaskId && /^\d+\.\d+$/.test(String(subtaskId)))
      ? String(subtaskId)
      : `${weekNum}.1`;

    if (isSupabaseConfigured) {
      try {
        // 1. Attempt insert into journey_submissions with valid foreign key subtask_id
        const { data, error } = await supabase
          .from('journey_submissions')
          .insert([{
            user_id: validUserId,
            subtask_id: validSubtaskId,
            day: weekNum,
            explanation: (explanation || '').trim(),
            proof_link: proofLink || '',
            attachments: normalizedAttachments,
            blocker_note: blockerNote || '',
            posted_to_community: Boolean(postToCommunity),
            status: 'completed',
          }])
          .select()
          .single();

        if (!error && data) {
          savedRow = data;
        } else if (error) {
          console.warn('[Supabase] journey_submissions insert notice:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] journey_submissions error:', err.message);
      }

      // 2. Always persist into journey_guidance_messages as a verified milestone deliverable
      try {
        await db.saveGuidanceMessage({
          sessionId: 'f0000000-0000-0000-0000-000000000001',
          userId: validUserId,
          role: 'user',
          content: `🚀 [Sprint Milestone Delivered] Day ${day} (Subtask ${subtaskId})\r\n\r\n**Deliverable Overview:**\r\n${explanation}\r\n\r\n${proofLink ? `**Proof Link:** ${proofLink}\r\n` : ''}${attachedFiles.length > 0 ? `**Attached Proofs:** ${attachedFiles.map(f => f.name).join(', ')}\r\n` : ''}`,
          metadata: {
            type: 'sprint_deliverable',
            subtaskId,
            day,
            explanation,
            proofLink,
            attachedFiles,
            blockerNote,
            postToCommunity,
            submittedAt: new Date().toISOString(),
          },
        });
      } catch (logErr) {
        console.warn('[Supabase] Milestone deliverable log error:', logErr.message);
      }
    }

    if (!savedRow) {
      savedRow = {
        id: 'sub-' + Date.now(),
        user_id: validUserId,
        subtask_id: String(subtaskId),
        day: Number(day),
        explanation: explanation.trim(),
        proof_link: proofLink || '',
        attachments: attachedFiles || [],
        blocker_note: blockerNote || '',
        posted_to_community: Boolean(postToCommunity),
        status: 'completed',
        created_at: new Date().toISOString(),
      };
    }

    if (!mockStore.journeySubmissions) mockStore.journeySubmissions = [];
    mockStore.journeySubmissions.unshift(savedRow);

    return savedRow;
  },

  getJourneySubmissions: async (userId = null) => {
    if (!userId) {
      return [];
    }
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validUserId = UUID_REGEX.test(userId) ? userId : toUuid(userId);

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('journey_submissions')
          .select('*')
          .eq('user_id', validUserId)
          .order('day', { ascending: true });
        if (!error && Array.isArray(data)) {
          return data;
        }
      } catch (err) {
        console.warn('[Supabase] getJourneySubmissions error:', err.message);
      }
    }
    if (mockStore.journeySubmissions) {
      return mockStore.journeySubmissions.filter(s => s.user_id === validUserId || s.user_id === userId);
    }
    return [];
  },


  saveGuidanceMessage: async ({ sessionId, userId, role, content, metadata = {} }) => {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validSessionId = (sessionId && UUID_REGEX.test(sessionId))
      ? sessionId
      : 'f0000000-0000-0000-0000-000000000001';
    const validUserId = (userId && UUID_REGEX.test(userId)) ? userId : (userId ? toUuid(userId) : null);

    if (isSupabaseConfigured) {
      try {
        // 1. Ensure the parent session exists to satisfy foreign key constraint
        await supabase
          .from('journey_guidance_sessions')
          .upsert([{
            id: validSessionId,
            user_id: validUserId,
            title: metadata?.missionTitle || 'Founder Build Guidance Session',
            sprint_day: metadata?.sprintDay || 8,
            sprint_phase: 'Phase 2: MVP Sprint',
            topic: metadata?.topic || 'general',
            updated_at: new Date().toISOString(),
          }], { onConflict: 'id' });

        // 2. Insert message into Supabase
        const { data, error } = await supabase
          .from('journey_guidance_messages')
          .insert([{
            session_id: validSessionId,
            user_id: validUserId,
            role,
            content,
            metadata,
          }])
          .select()
          .single();

        if (!error && data) {
          return data;
        } else if (error) {
          console.warn('[Supabase] saveGuidanceMessage insert error:', error.message);
        }
      } catch (err) {
        console.warn('[Supabase] saveGuidanceMessage error:', err.message);
      }
    }

    const newMsg = {
      id: 'msg-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      session_id: validSessionId,
      user_id: validUserId,
      role,
      content,
      metadata,
      created_at: new Date().toISOString(),
    };
    if (!mockStore.guidanceMessages) mockStore.guidanceMessages = [];
    mockStore.guidanceMessages.push(newMsg);
    return newMsg;
  },

  clearGuidanceMessages: async (sessionId) => {
    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('journey_guidance_messages')
          .delete()
          .eq('session_id', sessionId);
      } catch (err) {
        console.warn('[Supabase] clearGuidanceMessages error:', err.message);
      }
    }
    if (mockStore.guidanceMessages) {
      mockStore.guidanceMessages = mockStore.guidanceMessages.filter((m) => m.session_id !== sessionId);
    }
    return { success: true };
  },
};


mockStore.guidanceSessions = [
  {
    id: 'f0000000-0000-0000-0000-000000000001',
    user_id: 'a0000000-0000-0000-0000-000000000001',
    title: 'Day 8: MVP Architecture & Relational Schema',
    sprint_day: 8,
    sprint_phase: 'Phase 2: MVP Sprint & Architecture Build',
    topic: 'database',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
];

mockStore.guidanceMessages = [
  {
    id: 'm0000000-0000-0000-0000-000000000001',
    session_id: 'f0000000-0000-0000-0000-000000000001',
    user_id: 'a0000000-0000-0000-0000-000000000001',
    role: 'user',
    content: 'How should I architect the database schema and authentication pipeline for our Day 8 sprint mission?',
    metadata: { sprintDay: 8, mission: '2.1' },
    created_at: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: 'm0000000-0000-0000-0000-000000000002',
    session_id: 'f0000000-0000-0000-0000-000000000001',
    user_id: null,
    role: 'assistant',
    content: "### 🚀 Founder Guidance: Day 8 Database Architecture & Auth Pipeline\r\n\r\nWelcome to Day 8! You are entering **Phase 2: MVP Sprint & Architecture Build**.\r\n\r\n1. **Use UUIDs:** `gen_random_uuid()` prevents ID enumeration.\r\n2. **Timestamps:** Always include `created_at TIMESTAMPTZ DEFAULT NOW()`.\r\n3. **Foreign Keys:** Cascade delete child items.\r\n\r\nAsk me anytime for specific SQL queries, architecture blueprints, or PRD drafts for what you are building!",
    metadata: { author: 'Launchpad AI Founder Mentor', tags: ['schema', 'auth', 'day-8'] },
    created_at: new Date(Date.now() - 3500000).toISOString(),
  }
];

export default db;
