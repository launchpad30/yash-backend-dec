// src/services/purchaseService.js
// Manages service purchases and triggers automated confirmation emails
// from launchpadstartup30@gmail.com based on the user's chosen services.

import crypto from 'crypto';
import { supabase, isSupabaseConfigured, mockStore } from '../config/supabase.js';
import { SERVICES_CATALOG, resolveSelectedServices } from '../config/servicesCatalog.js';
import { sendServicePurchaseEmail } from './emailService.js';

function generateId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

function formatPurchaseRecord(row) {
  if (!row) return null;
  const selectedServices = Array.isArray(row.selected_services)
    ? row.selected_services
    : Array.isArray(row.selectedServices)
      ? row.selectedServices
      : [];
  const serviceNames = Array.isArray(row.service_names) && row.service_names.length > 0
    ? row.service_names
    : selectedServices.map((s) => s.name).filter(Boolean);

  return {
    id: row.id,
    userId: row.user_id ?? row.userId ?? null,
    userName: row.user_name ?? row.userName ?? '',
    userEmail: row.user_email ?? row.userEmail ?? '',
    selectedServices,
    serviceNames,
    totalAmount: Number(row.total_amount ?? row.totalAmount ?? 0),
    currency: row.currency || 'INR',
    status: row.status || 'confirmed',
    notes: row.notes || '',
    selectedByAdmin: row.selected_by_admin ?? row.selectedByAdmin ?? '',
    emailSent: Boolean(row.email_sent ?? row.emailSent ?? false),
    emailSentAt: row.email_sent_at ?? row.emailSentAt ?? null,
    emailMessageId: row.email_message_id ?? row.emailMessageId ?? '',
    emailError: row.email_error ?? row.emailError ?? '',
    createdAt: row.created_at ?? row.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
  };
}

async function resolveUserDetails({ userId, userName, userEmail }) {
  let resolvedId = userId || null;
  let resolvedName = (userName || '').trim();
  let resolvedEmail = (userEmail || '').trim().toLowerCase();

  if (isSupabaseConfigured && (resolvedId || (resolvedEmail && !resolvedName))) {
    try {
      let query = supabase.from('users').select('id, name, email');
      if (resolvedId) {
        query = query.eq('id', resolvedId);
      } else {
        query = query.eq('email', resolvedEmail);
      }
      const { data, error } = await query.maybeSingle();
      if (!error && data) {
        resolvedId = resolvedId || data.id;
        resolvedName = resolvedName || data.name || '';
        resolvedEmail = resolvedEmail || (data.email || '').toLowerCase();
      }
    } catch (err) {
      console.warn('[PurchaseService] User lookup note:', err.message);
    }
  }

  if (!resolvedName && resolvedEmail) {
    resolvedName = resolvedEmail.split('@')[0];
  }

  return {
    userId: resolvedId,
    userName: resolvedName || 'Launchpad User',
    userEmail: resolvedEmail,
  };
}

async function persistNewPurchase(record) {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('service_purchases')
        .insert(record)
        .select('*')
        .single();
      if (!error && data) return formatPurchaseRecord(data);
      if (error) {
        console.warn('[PurchaseService] Supabase insert notice (using fallback store):', error.message);
      }
    } catch (err) {
      console.warn('[PurchaseService] Supabase insert exception:', err.message);
    }
  }

  const localRecord = {
    ...record,
    id: record.id || generateId(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  mockStore.servicePurchases = [localRecord, ...(mockStore.servicePurchases || [])];
  return formatPurchaseRecord(localRecord);
}

async function persistPurchaseUpdate(id, updates) {
  const payload = {
    ...updates,
    updated_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('service_purchases')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();
      if (!error && data) return formatPurchaseRecord(data);
      if (error) {
        console.warn('[PurchaseService] Supabase update notice:', error.message);
      }
    } catch (err) {
      console.warn('[PurchaseService] Supabase update exception:', err.message);
    }
  }

  const idx = (mockStore.servicePurchases || []).findIndex((p) => String(p.id) === String(id));
  if (idx !== -1) {
    Object.assign(mockStore.servicePurchases[idx], payload);
    return formatPurchaseRecord(mockStore.servicePurchases[idx]);
  }
  return null;
}

const CONFIRMABLE_STATUSES = new Set(['confirmed', 'approved', 'completed']);

export const purchaseService = {
  getCatalog: () => SERVICES_CATALOG,

  listPurchases: async (filters = {}) => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('service_purchases')
          .select('*')
          .order('created_at', { ascending: false });

        if (filters.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }
        if (filters.userId) {
          query = query.eq('user_id', filters.userId);
        }
        if (filters.email) {
          query = query.ilike('user_email', filters.email.trim());
        }
        if (filters.search) {
          query = query.or(
            `user_name.ilike.%${filters.search}%,user_email.ilike.%${filters.search}%,notes.ilike.%${filters.search}%`
          );
        }

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          return data.map(formatPurchaseRecord);
        }
        if (error) {
          console.warn('[PurchaseService] Supabase listPurchases notice:', error.message);
        }
      } catch (err) {
        console.warn('[PurchaseService] listPurchases exception:', err.message);
      }
    }

    let list = (mockStore.servicePurchases || []).map(formatPurchaseRecord);
    if (filters.status && filters.status !== 'all') {
      list = list.filter((p) => p.status === filters.status);
    }
    if (filters.userId) {
      list = list.filter((p) => String(p.userId) === String(filters.userId));
    }
    if (filters.email) {
      const target = filters.email.trim().toLowerCase();
      list = list.filter((p) => (p.userEmail || '').toLowerCase() === target);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(
        (p) =>
          (p.userName || '').toLowerCase().includes(q) ||
          (p.userEmail || '').toLowerCase().includes(q) ||
          p.serviceNames.some((n) => n.toLowerCase().includes(q))
      );
    }
    return list;
  },

  getPurchaseById: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('service_purchases')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (!error && data) return formatPurchaseRecord(data);
      } catch (err) {
        console.warn('[PurchaseService] getPurchaseById exception:', err.message);
      }
    }
    const found = (mockStore.servicePurchases || []).find((p) => String(p.id) === String(id));
    return formatPurchaseRecord(found);
  },

  /**
   * Creates a service purchase record and automatically sends an email
   * from launchpadstartup30@gmail.com when status is confirmed/approved (default for admin).
   */
  createPurchaseAndNotify: async (payload, { adminUser = null, defaultStatus = 'confirmed' } = {}) => {
    const rawServices =
      payload.selectedServices || payload.selected_services || payload.services || [];
    const resolvedServices = resolveSelectedServices(rawServices);

    if (resolvedServices.length === 0) {
      throw new Error('At least one valid service must be selected.');
    }

    const userInfo = await resolveUserDetails({
      userId: payload.userId || payload.user_id,
      userName: payload.userName || payload.user_name || payload.name,
      userEmail: payload.userEmail || payload.user_email || payload.email,
    });

    if (!userInfo.userEmail || !userInfo.userEmail.includes('@')) {
      throw new Error('A valid user email is required to record a purchase and send confirmation.');
    }

    const computedTotal = resolvedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
    const totalAmount =
      payload.totalAmount !== undefined || payload.total_amount !== undefined
        ? Number(payload.totalAmount ?? payload.total_amount)
        : computedTotal;
    const status = (payload.status || defaultStatus).toLowerCase();
    const currency = payload.currency || resolvedServices[0]?.currency || 'INR';
    const notes = payload.notes || '';

    const record = {
      id: generateId(),
      user_id: userInfo.userId,
      user_name: userInfo.userName,
      user_email: userInfo.userEmail,
      selected_services: resolvedServices,
      service_names: resolvedServices.map((s) => s.name),
      total_amount: totalAmount,
      currency,
      status,
      notes,
      selected_by_admin: adminUser?.email || adminUser?.name || '',
      email_sent: false,
      email_sent_at: null,
      email_message_id: '',
      email_error: '',
    };

    let saved = await persistNewPurchase(record);

    const shouldSendEmail =
      payload.sendEmail !== false &&
      payload.send_email !== false &&
      CONFIRMABLE_STATUSES.has(status);

    let emailResult = { sent: false, skipped: !shouldSendEmail };

    if (shouldSendEmail) {
      emailResult = await sendServicePurchaseEmail({
        userName: saved.userName,
        userEmail: saved.userEmail,
        purchaseId: saved.id,
        services: saved.selectedServices,
        totalAmount: saved.totalAmount,
        currency: saved.currency,
        status: saved.status,
        notes: saved.notes,
      });

      const updated = await persistPurchaseUpdate(saved.id, {
        email_sent: Boolean(emailResult.sent),
        email_sent_at: emailResult.sent ? emailResult.sentAt : null,
        email_message_id: emailResult.messageId || '',
        email_error: emailResult.error || '',
      });
      if (updated) saved = updated;
    }

    return { purchase: saved, emailResult };
  },

  /**
   * Updates an existing purchase (e.g. admin selects/changes services or approves status)
   * and triggers the automated email when confirmed/updated.
   */
  updatePurchaseAndNotify: async (id, payload, { adminUser = null } = {}) => {
    const existing = await purchaseService.getPurchaseById(id);
    if (!existing) return null;

    const rawServices =
      payload.selectedServices ?? payload.selected_services ?? payload.services;
    const servicesChanged = rawServices !== undefined;
    const resolvedServices = servicesChanged
      ? resolveSelectedServices(rawServices)
      : existing.selectedServices;

    if (servicesChanged && resolvedServices.length === 0) {
      throw new Error('At least one valid service must remain selected.');
    }

    const nextStatus = (payload.status || existing.status).toLowerCase();
    const nextNotes = payload.notes !== undefined ? payload.notes : existing.notes;
    const nextCurrency = payload.currency || existing.currency || 'INR';
    const nextTotal =
      payload.totalAmount !== undefined || payload.total_amount !== undefined
        ? Number(payload.totalAmount ?? payload.total_amount)
        : servicesChanged
          ? resolvedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0)
          : existing.totalAmount;

    const updateFields = {
      selected_services: resolvedServices,
      service_names: resolvedServices.map((s) => s.name),
      total_amount: nextTotal,
      currency: nextCurrency,
      status: nextStatus,
      notes: nextNotes,
    };

    if (adminUser) {
      updateFields.selected_by_admin = adminUser.email || adminUser.name || existing.selectedByAdmin;
    }

    let updated = await persistPurchaseUpdate(id, updateFields);
    if (!updated) return null;

    const explicitSend = payload.sendEmail === true || payload.send_email === true;
    const statusBecameConfirmed =
      CONFIRMABLE_STATUSES.has(nextStatus) &&
      (!existing.emailSent || existing.status !== nextStatus);
    const servicesUpdatedWhileConfirmed =
      servicesChanged && CONFIRMABLE_STATUSES.has(nextStatus);

    const shouldSendEmail =
      payload.sendEmail !== false &&
      payload.send_email !== false &&
      (explicitSend || statusBecameConfirmed || servicesUpdatedWhileConfirmed);

    let emailResult = { sent: false, skipped: !shouldSendEmail };

    if (shouldSendEmail) {
      emailResult = await sendServicePurchaseEmail({
        userName: updated.userName,
        userEmail: updated.userEmail,
        purchaseId: updated.id,
        services: updated.selectedServices,
        totalAmount: updated.totalAmount,
        currency: updated.currency,
        status: updated.status,
        notes: updated.notes,
      });

      const withEmailState = await persistPurchaseUpdate(id, {
        email_sent: Boolean(emailResult.sent),
        email_sent_at: emailResult.sent ? emailResult.sentAt : updated.emailSentAt,
        email_message_id: emailResult.messageId || updated.emailMessageId || '',
        email_error: emailResult.error || '',
      });
      if (withEmailState) updated = withEmailState;
    }

    return { purchase: updated, emailResult };
  },

  /**
   * Resends the automated service confirmation email for an existing purchase.
   */
  resendPurchaseEmail: async (id) => {
    const existing = await purchaseService.getPurchaseById(id);
    if (!existing) return null;

    const emailResult = await sendServicePurchaseEmail({
      userName: existing.userName,
      userEmail: existing.userEmail,
      purchaseId: existing.id,
      services: existing.selectedServices,
      totalAmount: existing.totalAmount,
      currency: existing.currency,
      status: existing.status,
      notes: existing.notes,
    });

    const updated = await persistPurchaseUpdate(id, {
      email_sent: Boolean(emailResult.sent),
      email_sent_at: emailResult.sent ? emailResult.sentAt : existing.emailSentAt,
      email_message_id: emailResult.messageId || existing.emailMessageId || '',
      email_error: emailResult.error || '',
    });

    return { purchase: updated || existing, emailResult };
  },

  deletePurchase: async (id) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('service_purchases').delete().eq('id', id);
        if (!error) return { deleted: true, id };
      } catch (err) {
        console.warn('[PurchaseService] deletePurchase exception:', err.message);
      }
    }

    const idx = (mockStore.servicePurchases || []).findIndex((p) => String(p.id) === String(id));
    if (idx !== -1) mockStore.servicePurchases.splice(idx, 1);
    return { deleted: true, id };
  },
};
