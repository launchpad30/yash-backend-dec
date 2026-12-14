// src/admin/controllers/adminPurchaseController.js
// Admin controller for managing user service purchases and triggering automated emails.

import { purchaseService } from '../../services/purchaseService.js';
import { getEmailConfig } from '../../services/emailService.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

// GET /api/admin/purchases/services
export const getServiceCatalog = asyncHandler(async (_req, res) => {
  const services = purchaseService.getCatalog();
  const emailConfig = getEmailConfig();
  res.status(200).json({
    success: true,
    total: services.length,
    services,
    emailConfigured: emailConfig.isConfigured,
    senderEmail: emailConfig.fromEmail,
  });
});

// GET /api/admin/purchases
export const getPurchases = asyncHandler(async (req, res) => {
  const { status, userId, email, search } = req.query;
  const purchases = await purchaseService.listPurchases({ status, userId, email, search });
  res.status(200).json({
    success: true,
    total: purchases.length,
    purchases,
  });
});

// GET /api/admin/purchases/:id
export const getPurchaseById = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.getPurchaseById(req.params.id);
  if (!purchase) {
    return res.status(404).json({ success: false, message: 'Service purchase not found' });
  }
  res.status(200).json({ success: true, purchase });
});

// POST /api/admin/purchases
export const createPurchase = asyncHandler(async (req, res) => {
  const servicesInput =
    req.body.selectedServices || req.body.selected_services || req.body.services;

  if (!Array.isArray(servicesInput) ? !servicesInput : servicesInput.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Please select at least one service (selectedServices / services).',
    });
  }

  try {
    const { purchase, emailResult } = await purchaseService.createPurchaseAndNotify(req.body, {
      adminUser: req.admin || req.user,
      defaultStatus: 'confirmed',
    });

    res.status(201).json({
      success: true,
      message: emailResult.sent
        ? `Services recorded and confirmation email sent to ${purchase.userEmail}`
        : `Services recorded (${purchase.status}). ${emailResult.error || 'Email not sent.'}`,
      purchase,
      emailResult,
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || 'Could not create service purchase',
    });
  }
});

// PATCH /api/admin/purchases/:id
export const updatePurchase = asyncHandler(async (req, res) => {
  try {
    const result = await purchaseService.updatePurchaseAndNotify(req.params.id, req.body, {
      adminUser: req.admin || req.user,
    });

    if (!result) {
      return res.status(404).json({ success: false, message: 'Service purchase not found' });
    }

    const { purchase, emailResult } = result;
    res.status(200).json({
      success: true,
      message: emailResult.sent
        ? `Purchase updated and confirmation email sent to ${purchase.userEmail}`
        : 'Purchase updated successfully',
      purchase,
      emailResult,
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || 'Could not update service purchase',
    });
  }
});

// POST /api/admin/purchases/:id/resend-email
export const resendPurchaseEmail = asyncHandler(async (req, res) => {
  const result = await purchaseService.resendPurchaseEmail(req.params.id);
  if (!result) {
    return res.status(404).json({ success: false, message: 'Service purchase not found' });
  }

  const { purchase, emailResult } = result;
  res.status(emailResult.sent ? 200 : 502).json({
    success: Boolean(emailResult.sent),
    message: emailResult.sent
      ? `Confirmation email resent to ${purchase.userEmail}`
      : `Failed to send email: ${emailResult.error}`,
    purchase,
    emailResult,
  });
});

// DELETE /api/admin/purchases/:id
export const deletePurchase = asyncHandler(async (req, res) => {
  const result = await purchaseService.deletePurchase(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Service purchase deleted successfully',
    ...result,
  });
});
