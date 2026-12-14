// src/services/investorService.js
// Manages Org lookup (handle slug first, id fallback per D3) and Investor Interest workflow (F2).

import crypto from 'crypto';
import { supabase, isSupabaseConfigured, mockStore } from '../config/supabase.js';

export const VALID_INVESTOR_STATUSES = ['pending', 'approved', 'rejected'];

export const SEED_ORGS_CATALOG = [
  {
    id: 'org-kiranaos',
    handle: '@kiranaos',
    slug: 'kiranaos',
    orgName: 'KiranaOS',
    initials: 'KO',
    sector: 'Retail Ops & Fintech',
    city: 'Jaipur, India',
    stageName: 'Napkin Idea',
    dayProgress: 'Day 6 of 30',
    tagline:
      'Offline-first evening ledger and credit reconciliation for neighborhood kirana shops',
    verifiedMilestones: 9,
    teamSize: 3,
    isPublished: true,
  },
  {
    id: 'org-zenitai',
    handle: '@zenitai',
    slug: 'zenitai',
    orgName: 'Zenit AI',
    initials: 'ZA',
    sector: 'Retail Analytics & AI',
    city: 'Bengaluru, India',
    stageName: 'Working Prototype',
    dayProgress: 'Day 8 of 14',
    tagline:
      'Single weekly retail inventory digest replacing six legacy ERP dashboards across 3 live retail pilots.',
    verifiedMilestones: 7,
    teamSize: 3,
    isPublished: true,
  },
  {
    id: 'org-styleforge',
    handle: '@styleforge',
    slug: 'styleforge',
    orgName: 'StyleForge',
    initials: 'SF',
    sector: 'D2C Commerce Tools',
    city: 'Mumbai, India',
    stageName: 'Investor Ready',
    dayProgress: 'Day 4 of 7',
    tagline:
      'Instant storefront checkout and conversion kit shipped in 48 hours with verified early brand pilots.',
    verifiedMilestones: 11,
    teamSize: 2,
    isPublished: true,
  },
];

function ensureMockInvestorStore() {
  if (!Array.isArray(mockStore.investorInterests)) {
    mockStore.investorInterests = [];
  }
  return mockStore.investorInterests;
}

export function normalizeOrgSlug(orgKey) {
  return String(orgKey || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export async function resolveOrgByHandleOrId(orgKey) {
  const raw = String(orgKey || '').trim();
  const cleanSlug = normalizeOrgSlug(raw);
  if (!cleanSlug) return null;

  if (isSupabaseConfigured) {
    try {
      const { data: bySlug } = await supabase
        .from('organizations')
        .select('*')
        .eq('slug', cleanSlug)
        .maybeSingle();

      if (bySlug) {
        const name = bySlug.name || cleanSlug;
        return {
          id: bySlug.id,
          slug: bySlug.slug || normalizeOrgSlug(name),
          handle: `@${bySlug.slug || normalizeOrgSlug(name)}`,
          orgName: name,
          initials: name.slice(0, 2).toUpperCase(),
          isPublished: bySlug.is_public !== false,
        };
      }

      const { data: byId } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', raw)
        .maybeSingle();

      if (byId) {
        const name = byId.name || raw;
        return {
          id: byId.id,
          slug: byId.slug || normalizeOrgSlug(name),
          handle: `@${byId.slug || normalizeOrgSlug(name)}`,
          orgName: name,
          initials: name.slice(0, 2).toUpperCase(),
          isPublished: byId.is_public !== false,
        };
      }
    } catch {
      // organizations table may not exist yet; fall through to catalog/dynamic resolution
    }
  }

  const seeded = SEED_ORGS_CATALOG.find(
    (o) =>
      o.slug === cleanSlug ||
      normalizeOrgSlug(o.handle) === cleanSlug ||
      String(o.id).toLowerCase() === raw.toLowerCase()
  );
  if (seeded) return seeded;

  // Dynamic fallback preserving handle vs id convention
  const isOrgPrefix = cleanSlug.startsWith('org-');
  const slug = isOrgPrefix ? cleanSlug.slice(4) : cleanSlug;
  return {
    id: isOrgPrefix ? cleanSlug : `org-${slug}`,
    slug,
    handle: `@${slug}`,
    orgName: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    initials: slug.slice(0, 2).toUpperCase() || 'LP',
    sector: 'LaunchPad Venture',
    city: 'India',
    stageName: 'Active Venture',
    dayProgress: 'Active Sprint',
    tagline: 'LaunchPad Venture Organization',
    verifiedMilestones: 0,
    teamSize: 1,
    isPublished: true,
  };
}

function formatInterestRecord(row) {
  if (!row) return null;
  const snap = row.org_snapshot && typeof row.org_snapshot === 'object' ? row.org_snapshot : {};
  const orgName = row.org_name || snap.orgName || snap.name || 'LaunchPad Venture';
  const orgHandle = row.org_handle || snap.handle || `@${normalizeOrgSlug(row.org_id || orgName).replace(/^org-/, '')}`;

  return {
    id: row.id,
    userId: row.user_id ?? row.userId ?? null,
    userName: row.user_name ?? row.userName ?? '',
    userEmail: row.user_email ?? row.userEmail ?? '',
    orgId: row.org_id ?? row.orgId ?? '',
    handle: orgHandle,
    slug: normalizeOrgSlug(orgHandle),
    orgName,
    initials: snap.initials || orgName.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'LP',
    sector: snap.sector || 'LaunchPad Venture',
    city: snap.city || 'India',
    stageName: snap.stageName || 'Active Venture',
    dayProgress: snap.dayProgress || 'Active Sprint',
    tagline: snap.tagline || '',
    verifiedMilestones: Number(snap.verifiedMilestones ?? 0),
    teamSize: Number(snap.teamSize ?? 1),
    status: VALID_INVESTOR_STATUSES.includes(row.status) ? row.status : 'pending',
    managementNote: row.management_note ?? row.managementNote ?? '',
    reviewedBy: row.reviewed_by ?? row.reviewedBy ?? null,
    reviewedAt: row.reviewed_at ?? row.reviewedAt ?? null,
    shownAt: row.shown_at || (row.created_at ? new Date(row.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Just now'),
    createdAt: row.created_at ?? row.createdAt ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.updatedAt ?? new Date().toISOString(),
  };
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export const investorService = {
  async expressInterest({ user, orgKey, orgPayload = {} }) {
    if (!user || !user.id) {
      throw createHttpError(401, 'Please sign in to express investment interest.');
    }

    const resolvedOrg = await resolveOrgByHandleOrId(orgKey);
    if (!resolvedOrg) {
      throw createHttpError(400, 'Valid organization handle or ID is required.');
    }

    const orgId = resolvedOrg.id;
    const orgHandle = orgPayload.handle || resolvedOrg.handle;
    const orgName = orgPayload.orgName || resolvedOrg.orgName;
    const orgSnapshot = {
      orgName,
      handle: orgHandle,
      initials: orgPayload.initials || resolvedOrg.initials,
      sector: orgPayload.sector || resolvedOrg.sector || 'LaunchPad Venture',
      city: orgPayload.city || resolvedOrg.city || 'India',
      stageName: orgPayload.stageName || resolvedOrg.stageName || 'Active Venture',
      dayProgress: orgPayload.dayProgress || resolvedOrg.dayProgress || 'Active Sprint',
      tagline: orgPayload.tagline || resolvedOrg.tagline || '',
      verifiedMilestones: Number(orgPayload.verifiedMilestones ?? resolvedOrg.verifiedMilestones ?? 0),
      teamSize: Number(orgPayload.teamSize ?? resolvedOrg.teamSize ?? 1),
    };

    const userId = String(user.id);

    if (isSupabaseConfigured) {
      try {
        const { data: existing } = await supabase
          .from('investor_interests')
          .select('*')
          .eq('user_id', userId)
          .eq('org_id', orgId)
          .maybeSingle();

        if (existing) {
          return { created: false, interest: formatInterestRecord(existing) };
        }

        const nowIso = new Date().toISOString();
        const insertRow = {
          user_id: userId,
          user_name: String(user.name || user.email || 'LaunchPad User'),
          user_email: String(user.email || '').toLowerCase(),
          org_id: orgId,
          org_handle: orgHandle,
          org_name: orgName,
          org_snapshot: orgSnapshot,
          status: 'pending',
          management_note: 'Sent to LaunchPad Management for diligence and warm intro review.',
          created_at: nowIso,
          updated_at: nowIso,
        };

        const { data, error } = await supabase
          .from('investor_interests')
          .insert(insertRow)
          .select('*')
          .single();

        if (!error && data) {
          return { created: true, interest: formatInterestRecord(data) };
        }
      } catch (err) {
        console.warn('[InvestorService] Supabase expressInterest fallback:', err.message);
      }
    }

    const store = ensureMockInvestorStore();
    const existingLocal = store.find(
      (r) => String(r.user_id) === userId && (String(r.org_id) === orgId || normalizeOrgSlug(r.org_handle) === normalizeOrgSlug(orgHandle))
    );
    if (existingLocal) {
      return { created: false, interest: formatInterestRecord(existingLocal) };
    }

    const nowIso = new Date().toISOString();
    const localRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
      user_id: userId,
      user_name: String(user.name || user.email || 'LaunchPad User'),
      user_email: String(user.email || '').toLowerCase(),
      org_id: orgId,
      org_handle: orgHandle,
      org_name: orgName,
      org_snapshot: orgSnapshot,
      status: 'pending',
      management_note: 'Sent to LaunchPad Management for diligence and warm intro review.',
      reviewed_by: null,
      reviewed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.unshift(localRecord);
    return { created: true, interest: formatInterestRecord(localRecord) };
  },

  async getMyInterests(userId) {
    if (!userId) return { interests: [], hasApprovedAccess: false };
    const uid = String(userId);

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('investor_interests')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const interests = data.map(formatInterestRecord);
          return {
            interests,
            hasApprovedAccess: interests.some((i) => i.status === 'approved'),
          };
        }
      } catch (err) {
        console.warn('[InvestorService] getMyInterests fallback:', err.message);
      }
    }

    const store = ensureMockInvestorStore();
    const interests = store
      .filter((r) => String(r.user_id) === uid)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map(formatInterestRecord);

    return {
      interests,
      hasApprovedAccess: interests.some((i) => i.status === 'approved'),
    };
  },

  async getOrgInterestStatus({ userId, orgKey }) {
    const resolvedOrg = await resolveOrgByHandleOrId(orgKey);
    if (!resolvedOrg) {
      return { status: 'none', interest: null, hasApprovedAccess: false, org: null };
    }

    if (!userId) {
      return { status: 'none', interest: null, hasApprovedAccess: false, org: resolvedOrg };
    }

    const { interests, hasApprovedAccess } = await this.getMyInterests(userId);
    const matching = interests.find(
      (item) =>
        String(item.orgId) === String(resolvedOrg.id) ||
        normalizeOrgSlug(item.handle) === normalizeOrgSlug(resolvedOrg.slug)
    );

    return {
      status: matching ? matching.status : 'none',
      interest: matching || null,
      hasApprovedAccess,
      org: resolvedOrg,
    };
  },

  async listAllInterests({ status } = {}) {
    const normalizedFilter = status && status !== 'all' ? String(status).trim().toLowerCase() : null;

    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('investor_interests')
          .select('*')
          .order('created_at', { ascending: false });

        if (normalizedFilter && VALID_INVESTOR_STATUSES.includes(normalizedFilter)) {
          query = query.eq('status', normalizedFilter);
        }

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          return data.map(formatInterestRecord);
        }
      } catch (err) {
        console.warn('[InvestorService] listAllInterests fallback:', err.message);
      }
    }

    const store = ensureMockInvestorStore();
    const rows = normalizedFilter
      ? store.filter((r) => String(r.status).toLowerCase() === normalizedFilter)
      : store;
    return rows.map(formatInterestRecord);
  },

  async updateInterestStatus({ interestId, status, managementNote, reviewer }) {
    const normalized = String(status || '').trim().toLowerCase();
    if (!VALID_INVESTOR_STATUSES.includes(normalized)) {
      throw createHttpError(400, `Invalid status '${status}'. Expected: pending, approved, or rejected.`);
    }

    const nowIso = new Date().toISOString();
    const defaultNote =
      normalized === 'approved'
        ? 'Management approved — warm founder intro and deal room unlocked.'
        : normalized === 'rejected'
          ? 'Management declined or closed this investor request.'
          : 'Returned to pending Management review.';

    const updateFields = {
      status: normalized,
      management_note: managementNote !== undefined ? String(managementNote) : defaultNote,
      reviewed_by: reviewer?.id || reviewer?.email || reviewer?.name || 'Admin',
      reviewed_at: nowIso,
      updated_at: nowIso,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('investor_interests')
          .update(updateFields)
          .eq('id', String(interestId))
          .select('*')
          .maybeSingle();

        if (!error && data) {
          return formatInterestRecord(data);
        }
      } catch (err) {
        console.warn('[InvestorService] updateInterestStatus fallback:', err.message);
      }
    }

    const store = ensureMockInvestorStore();
    const idx = store.findIndex((r) => String(r.id) === String(interestId));
    if (idx === -1) {
      throw createHttpError(404, 'Investor interest record not found.');
    }

    store[idx] = { ...store[idx], ...updateFields };
    return formatInterestRecord(store[idx]);
  },
};
