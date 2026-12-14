// src/services/orgRbacService.js
// Shared RBAC & D5 stage helpers for Org vs Personal Community Posts and Two-Way Jobs.

import { supabase, isSupabaseConfigured } from '../config/supabase.js';

export const ORG_ADMIN_ROLES = new Set(['owner', 'founder', 'co-founder', 'cofounder']);

export function normalizeOrgRole(role) {
  return String(role || '').trim().toLowerCase().replace(/\s+/g, '-');
}

export function isOrgAdminRole(role) {
  return ORG_ADMIN_ROLES.has(normalizeOrgRole(role));
}

export function normalizePostStatus(status) {
  const lower = String(status || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (lower === 'draft') return 'draft';
  if (lower === 'pending' || lower === 'pending_approval') return 'pending_approval';
  if (lower === 'rejected') return 'rejected';
  return 'published';
}

export function toDbPostStatus(status) {
  switch (normalizePostStatus(status)) {
    case 'draft':
      return 'DRAFT';
    case 'pending_approval':
      return 'PENDING_APPROVAL';
    case 'rejected':
      return 'REJECTED';
    case 'published':
    default:
      return 'PUBLISHED';
  }
}

/**
 * Resolve caller's org membership role and D5 validation stage status.
 * Checks Supabase organizations / org_members if configured, falling back to verified context/payload.
 */
export async function resolveOrgContext({ user, orgId, orgName, payload = {} }) {
  let resolvedRole = payload.orgRole ?? user?.orgRole ?? null;
  let resolvedOrgName = String(orgName || payload.orgName || '').trim();
  let validationCompleted = payload.validationCompleted;
  let stageNumber = payload.currentStage ?? payload.stage ?? user?.stage ?? null;

  if (isSupabaseConfigured && orgId) {
    try {
      const { data: orgRow } = await supabase
        .from('organizations')
        .select('id, name, validation_completed, stage_number, owner_id')
        .eq('id', String(orgId))
        .maybeSingle();

      if (orgRow) {
        resolvedOrgName = resolvedOrgName || orgRow.name || '';
        if (validationCompleted === undefined) {
          validationCompleted = Boolean(orgRow.validation_completed || (orgRow.stage_number >= 2));
        }
        if (stageNumber === null || stageNumber === undefined) {
          stageNumber = orgRow.stage_number;
        }
        if (user?.id && String(orgRow.owner_id) === String(user.id)) {
          resolvedRole = 'Owner';
        }
      }

      if (user?.id) {
        const { data: memberRow } = await supabase
          .from('org_members')
          .select('role')
          .eq('org_id', String(orgId))
          .eq('user_id', String(user.id))
          .maybeSingle();

        if (memberRow?.role) {
          resolvedRole = memberRow.role;
        }
      }
    } catch {
      // Organizations / org_members tables may not be migrated yet; use fallback fields safely
    }
  }

  // Determine D5 validation completion:
  // If explicitly passed false or stageNumber < 2 when not marked completed -> not unlocked yet.
  let isValidationComplete = true;
  if (validationCompleted !== undefined && validationCompleted !== null) {
    isValidationComplete = Boolean(validationCompleted);
  } else if (stageNumber !== null && stageNumber !== undefined && !Number.isNaN(Number(stageNumber))) {
    isValidationComplete = Number(stageNumber) >= 2;
  }

  return {
    orgId: orgId ? String(orgId).trim() : null,
    orgName: resolvedOrgName,
    orgRole: resolvedRole,
    isAdmin: resolvedRole ? isOrgAdminRole(resolvedRole) : false,
    isValidationComplete,
  };
}

export function isOriginalPoster(record, user) {
  if (!record || !user) return false;
  const uid = user.id ? String(user.id) : null;
  const uemail = user.email ? String(user.email).trim().toLowerCase() : null;

  const recAuthorId = record.authorId ?? record.author_id ?? record.postedBy ?? record.posted_by ?? null;
  const recEmail = (record.authorEmail ?? record.author_email ?? record.postedByEmail ?? record.posted_by_email ?? '')
    .toString()
    .trim()
    .toLowerCase();

  if (uid && recAuthorId && String(recAuthorId) === uid) return true;
  if (uemail && recEmail && recEmail === uemail) return true;
  return false;
}
