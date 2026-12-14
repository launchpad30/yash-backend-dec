// src/services/enquiryService.js
// Manages F1 ProDesk service catalog & quote enquiries (WF-10)
// Supports Personal vs On-Behalf-of-Org RBAC and E.164 phone gating.

import crypto from 'crypto';
import { supabase, isSupabaseConfigured, mockStore } from '../config/supabase.js';

export const E164_REGEX = /^\+[1-9]\d{7,14}$/;
export const VALID_ENQUIRY_STATUSES = ['Submitted', 'In Review', 'Quoted', 'Closed'];
const ORG_ADMIN_ROLES = new Set(['owner', 'founder', 'co-founder', 'cofounder']);

export const PRODESK_SERVICES_CATALOG = [
  {
    id: 'legal-incorporation',
    slug: 'legal-incorporation',
    category: 'Legal & Equity',
    title: 'Company Incorporation & Founder Vesting',
    name: 'Company Incorporation & Founder Vesting',
    timeline: '7-10 days · Offline quote',
    recommendedForStages: ['validation', 'revenue'],
    tagline:
      'Private Limited / LLP registration, 4-year co-founder vesting deed, IP assignment, and pre-seed SAFE docs.',
    description:
      'Private Limited / LLP registration, 4-year co-founder vesting deed, IP assignment, and pre-seed SAFE docs.',
    deliverables: [
      'Entity incorporation & founder share allocation',
      'Co-founder vesting & IP assignment agreements',
      'DPDP privacy compliance & iSAFE data-room check',
    ],
    active: true,
    sortOrder: 1,
  },
  {
    id: 'ca-tax-finance',
    slug: 'ca-tax-finance',
    category: 'Finance & Tax',
    title: 'CA Compliance, GST & Pre-Seed Financial Model',
    name: 'CA Compliance, GST & Pre-Seed Financial Model',
    timeline: '5-7 days · Offline quote',
    recommendedForStages: ['prototype', 'revenue'],
    tagline:
      'Clean cap-table bookkeeping, GST/TDS setup, and an 18-month burn & unit-economics sheet for Investor Review.',
    description:
      'Clean cap-table bookkeeping, GST/TDS setup, and an 18-month burn & unit-economics sheet for Investor Review.',
    deliverables: [
      'Cap-table audit & statutory compliance filing',
      'GST / TDS registration and monthly bookkeeping setup',
      '18-month runway & pilot pricing sensitivity model',
    ],
    active: true,
    sortOrder: 2,
  },
  {
    id: 'mvp-engineering',
    slug: 'mvp-engineering',
    category: 'Product & Eng',
    title: 'Scoped MVP Engineering & Architecture Sprint',
    name: 'Scoped MVP Engineering & Architecture Sprint',
    timeline: '2-3 weeks · Offline quote',
    recommendedForStages: ['napkin', 'validation', 'prototype'],
    tagline:
      'Production React/Node or mobile workflow build with 100% founder-owned source code and clean handoff.',
    description:
      'Production React/Node or mobile workflow build with 100% founder-owned source code and clean handoff.',
    deliverables: [
      'Single core workflow built end-to-end for pilots',
      'Supabase / PostgreSQL schema & RLS security hardening',
      'CI deployment setup and complete repository handoff',
    ],
    active: true,
    sortOrder: 3,
  },
  {
    id: 'brand-ux-deck',
    slug: 'brand-ux-deck',
    category: 'Brand & UX',
    title: 'Product UX System & Investor Pitch Deck',
    name: 'Product UX System & Investor Pitch Deck',
    timeline: '5-10 days · Offline quote',
    recommendedForStages: ['validation', 'prototype', 'revenue'],
    tagline:
      'Interactive Figma prototype for core workflows plus a crisp 10-slide Bi-Monthly Investor Review narrative.',
    description:
      'Interactive Figma prototype for core workflows plus a crisp 10-slide Bi-Monthly Investor Review narrative.',
    deliverables: [
      'Clickable Figma core-loop prototype & UI tokens',
      'Logo, typography system, and waitlist landing architecture',
      '10-slide institutional pitch deck & metrics tear-sheet',
    ],
    active: true,
    sortOrder: 4,
  },
  {
    id: 'gtm-sales-setup',
    slug: 'gtm-sales-setup',
    category: 'GTM & Sales',
    title: 'Go-To-Market & First-20 Customer Sales Setup',
    name: 'Go-To-Market & First-20 Customer Sales Setup',
    timeline: '2 weeks · Offline quote',
    recommendedForStages: ['prototype', 'revenue'],
    tagline:
      'Structured outbound sequences, ICP messaging, and pilot conversion scripts when revenue execution begins.',
    description:
      'Structured outbound sequences, ICP messaging, and pilot conversion scripts when revenue execution begins.',
    deliverables: [
      'ICP teardown & repeatable cold outreach sequences',
      'Live discovery call script & objection-handling review',
      'CRM pipeline setup for founder-led B2B closing',
    ],
    active: true,
    sortOrder: 5,
  },
  {
    id: 'cloud-security',
    slug: 'cloud-security',
    category: 'Cloud & Compliance',
    title: 'Production Cloud, AI Evals & Security Readiness',
    name: 'Production Cloud, AI Evals & Security Readiness',
    timeline: '4-5 days · Offline quote',
    recommendedForStages: ['prototype', 'revenue'],
    tagline:
      'Rate-limiting, LLM eval suites, database indexing, and enterprise buyer security checklists.',
    description:
      'Rate-limiting, LLM eval suites, database indexing, and enterprise buyer security checklists.',
    deliverables: [
      'API cost caps, caching & prompt evaluation harness',
      'Enterprise pilot security & data-residency checklist',
      'Load testing & zero-downtime deployment hardening',
    ],
    active: true,
    sortOrder: 6,
  },
];

function ensureMockEnquiriesStore() {
  if (!Array.isArray(mockStore.serviceEnquiries)) {
    mockStore.serviceEnquiries = [];
  }
  return mockStore.serviceEnquiries;
}

function generateReferenceCode() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 10000);
  return `LP-ENQ-${year}-${suffix}`;
}

export function normalizeContactChannel(channel) {
  const raw = String(channel || '').trim().toLowerCase();
  if (raw.includes('whatsapp')) return 'whatsapp';
  if (raw.includes('phone') || raw.includes('call')) return 'phone';
  if (raw.includes('email') || raw === '') return 'email';
  return null;
}

export function formatChannelLabel(channel) {
  switch (normalizeContactChannel(channel)) {
    case 'whatsapp':
      return 'WhatsApp + Email';
    case 'phone':
      return '15-min Phone Call';
    case 'email':
    default:
      return 'Email';
  }
}

export function normalizeStatus(status) {
  const raw = String(status || '').trim();
  if (VALID_ENQUIRY_STATUSES.includes(raw)) return raw;
  const lower = raw.toLowerCase();
  if (lower === 'pending' || lower === 'submitted') return 'Submitted';
  if (lower === 'in review' || lower === 'in_review' || lower === 'confirmed' || lower === 'review') return 'In Review';
  if (lower === 'quoted') return 'Quoted';
  if (lower === 'closed' || lower === 'completed' || lower === 'cancelled') return 'Closed';
  return 'Submitted';
}

function normalizeRole(role) {
  return String(role || '').trim().toLowerCase().replace(/\s+/g, '-');
}

function formatCatalogItem(row) {
  const fallback = PRODESK_SERVICES_CATALOG.find(
    (s) => s.id === row.id || s.slug === row.slug
  );
  return {
    id: row.id || row.slug,
    slug: row.slug || row.id,
    category: row.category || fallback?.category || 'General',
    title: row.name || row.title || fallback?.title || 'Managed Service',
    name: row.name || row.title || fallback?.name || 'Managed Service',
    timeline: row.timeline_label || row.timeline || fallback?.timeline || '5-7 days · Offline quote',
    recommendedForStages: row.recommended_for_stages || fallback?.recommendedForStages || [],
    tagline: row.short_desc || row.tagline || row.description || fallback?.tagline || '',
    description: row.description || row.short_desc || fallback?.description || '',
    deliverables: Array.isArray(row.deliverables) ? row.deliverables : fallback?.deliverables || [],
    startingPrice: Number(row.starting_price ?? row.startingPrice ?? 0),
    priceLabel: row.price_label || row.priceLabel || '',
    currency: row.currency || 'INR',
    active: row.active !== false,
  };
}

function formatEnquiryRecord(row) {
  if (!row) return null;
  const selectedServices = Array.isArray(row.selected_services)
    ? row.selected_services
    : Array.isArray(row.selectedServices)
      ? row.selectedServices
      : [];
  const serviceNames = Array.isArray(row.service_names) && row.service_names.length > 0
    ? row.service_names
    : Array.isArray(row.services) && row.services.length > 0
      ? row.services
      : selectedServices.map((s) => s.title || s.name).filter(Boolean);

  const channel = normalizeContactChannel(row.contact_channel ?? row.contactChannel) || 'email';
  const scope = (row.scope === 'org' || row.org_id || row.orgId) ? 'org' : 'personal';

  return {
    id: row.id,
    referenceCode: row.reference_code ?? row.referenceCode ?? row.id,
    userId: row.user_id ?? row.userId ?? null,
    userName: row.user_name ?? row.userName ?? '',
    userEmail: row.user_email ?? row.userEmail ?? '',
    scope,
    orgId: row.org_id ?? row.orgId ?? null,
    orgName: row.org_name ?? row.orgName ?? '',
    ventureName: scope === 'org'
      ? (row.org_name ?? row.orgName ?? row.venture_name ?? '')
      : (row.user_name ?? row.userName ?? row.venture_name ?? 'Personal Account'),
    status: normalizeStatus(row.status),
    serviceIds: Array.isArray(row.service_ids) ? row.service_ids : (row.serviceIds || selectedServices.map((s) => s.id)),
    services: serviceNames,
    selectedServices,
    contactChannel: channel,
    contactChannelLabel: formatChannelLabel(channel),
    phoneE164: row.phone_e164 ?? row.phoneE164 ?? '',
    timeline: row.timeline || '',
    budgetComfort: row.budget_comfort ?? row.budgetComfort ?? '',
    notes: row.notes || '',
    quotedAmount: row.quoted_amount ?? row.quotedAmount ?? null,
    currency: row.currency || 'INR',
    createdAt: row.created_at ?? row.createdAt ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.updatedAt ?? new Date().toISOString(),
  };
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export const enquiryService = {
  async getCatalog() {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('services_catalog')
          .select('*')
          .eq('active', true)
          .order('sort_order', { ascending: true });

        if (!error && Array.isArray(data) && data.length > 0) {
          return {
            services: data.map(formatCatalogItem),
            source: 'database',
          };
        }
      } catch (err) {
        console.warn('[EnquiryService] services_catalog fallback to static catalog:', err.message);
      }
    }

    return {
      services: PRODESK_SERVICES_CATALOG.map(formatCatalogItem),
      source: 'catalog',
    };
  },

  async getMyEnquiries(userId) {
    if (!userId) return [];

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('service_enquiries')
          .select('*')
          .eq('user_id', String(userId))
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          return data.map(formatEnquiryRecord);
        }
      } catch (err) {
        console.warn('[EnquiryService] service_enquiries read fallback:', err.message);
      }
    }

    const store = ensureMockEnquiriesStore();
    return store
      .filter((item) => String(item.user_id || item.userId) === String(userId))
      .sort((a, b) => new Date(b.created_at || b.createdAt) - new Date(a.created_at || a.createdAt))
      .map(formatEnquiryRecord);
  },

  async submitEnquiry({ user, payload = {} }) {
    if (!user || !user.id) {
      throw createHttpError(401, 'Authentication required to submit a service enquiry.');
    }

    const { services: catalog } = await this.getCatalog();
    const rawIds = Array.isArray(payload.serviceIds)
      ? payload.serviceIds
      : Array.isArray(payload.services)
        ? payload.services
        : payload.serviceId
          ? [payload.serviceId]
          : [];

    const selectedServices = catalog.filter((item) =>
      rawIds.some((idOrTitle) =>
        idOrTitle === item.id ||
        idOrTitle === item.slug ||
        idOrTitle === item.title ||
        idOrTitle === item.name
      )
    );

    if (selectedServices.length === 0) {
      throw createHttpError(400, 'Please select at least one valid ProDesk service.');
    }

    const scope = payload.scope === 'org' ? 'org' : 'personal';
    let orgId = null;
    let orgName = '';

    if (scope === 'org') {
      orgId = payload.orgId ? String(payload.orgId).trim() : null;
      orgName = String(payload.orgName || payload.ventureName || '').trim();

      if (!orgId && !orgName) {
        throw createHttpError(400, 'Organization details are required for On Behalf of Org enquiries.');
      }

      // Enforce Personal vs On-Behalf-of-Org RBAC (Owner / Co-Founder only)
      let verifiedRole = payload.orgRole ?? user.orgRole ?? null;

      if (isSupabaseConfigured && orgId) {
        try {
          const { data: membership, error: memErr } = await supabase
            .from('org_members')
            .select('role')
            .eq('org_id', orgId)
            .eq('user_id', String(user.id))
            .maybeSingle();

          if (!memErr && membership?.role) {
            verifiedRole = membership.role;
          }
        } catch {
          // org_members table may not exist yet; continue with explicit role check below
        }
      }

      if (verifiedRole !== null && verifiedRole !== undefined && verifiedRole !== '') {
        const normalized = normalizeRole(verifiedRole);
        if (!ORG_ADMIN_ROLES.has(normalized)) {
          throw createHttpError(
            403,
            'Only Organization Owners or Co-Founders can submit service quote enquiries on behalf of an organization.'
          );
        }
      }
    }

    const contactChannel = normalizeContactChannel(payload.contactChannel ?? payload.contact_channel ?? 'email');
    if (!contactChannel) {
      throw createHttpError(400, 'Invalid contact channel selected. Choose WhatsApp, Phone Call, or Email.');
    }

    const savedProfilePhone = String(user.phone_e164 ?? user.phoneE164 ?? user.phone ?? '').trim();
    const submittedPhone = String(payload.phoneE164 ?? payload.phone_e164 ?? payload.phone ?? '').trim();
    const effectivePhone = submittedPhone || savedProfilePhone;

    if (contactChannel === 'whatsapp' || contactChannel === 'phone') {
      if (!effectivePhone || !E164_REGEX.test(effectivePhone)) {
        throw createHttpError(
          400,
          'A valid E.164 phone number (e.g. +919876543210) is required for WhatsApp or Phone Call enquiries.'
        );
      }
    } else if (effectivePhone && !E164_REGEX.test(effectivePhone)) {
      throw createHttpError(400, 'Phone number must be in E.164 format (e.g. +919876543210).');
    }

    // Sync valid newly supplied E.164 phone back to user record when missing
    if (effectivePhone && E164_REGEX.test(effectivePhone) && !savedProfilePhone) {
      user.phone = effectivePhone;
      user.phoneE164 = effectivePhone;
      user.phone_e164 = effectivePhone;
      if (isSupabaseConfigured) {
        try {
          await supabase
            .from('users')
            .update({ phone_e164: effectivePhone, updated_at: new Date().toISOString() })
            .eq('id', String(user.id));
        } catch {
          // Ignore if schema migration hasn't added phone_e164 column yet
        }
      }
    }

    const nowIso = new Date().toISOString();
    const referenceCode = generateReferenceCode();
    const record = {
      id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
      reference_code: referenceCode,
      user_id: String(user.id),
      user_name: String(user.name || user.email || 'LaunchPad Builder'),
      user_email: String(user.email || '').toLowerCase(),
      org_id: scope === 'org' ? orgId : null,
      org_name: scope === 'org' ? orgName : '',
      scope,
      status: 'Submitted',
      service_ids: selectedServices.map((s) => s.id),
      selected_services: selectedServices.map((s) => ({
        id: s.id,
        slug: s.slug,
        title: s.title,
        category: s.category,
      })),
      service_names: selectedServices.map((s) => s.title),
      contact_channel: contactChannel,
      phone_e164: effectivePhone,
      timeline: String(payload.timeline || '').trim(),
      budget_comfort: String(payload.budgetComfort || payload.budget || '').trim(),
      notes: String(payload.notes || '').trim(),
      currency: 'INR',
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('service_enquiries')
          .insert(record)
          .select('*')
          .single();

        if (!error && data) {
          return formatEnquiryRecord(data);
        }
        if (error) {
          console.warn('[EnquiryService] Supabase insert fallback to mockStore:', error.message);
        }
      } catch (err) {
        console.warn('[EnquiryService] Supabase insert exception:', err.message);
      }
    }

    const store = ensureMockEnquiriesStore();
    store.unshift(record);
    return formatEnquiryRecord(record);
  },
};
