// src/controllers/serviceController.js
// Public / user-facing controller for Launchpad 30 services catalog & user purchases.

import { purchaseService } from '../services/purchaseService.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// GET /api/services
export const getServices = asyncHandler(async (_req, res) => {
  const services = purchaseService.getCatalog();
  res.status(200).json({
    success: true,
    total: services.length,
    services,
  });
});

// GET /api/services/my-purchases
export const getMyPurchases = asyncHandler(async (req, res) => {
  const userId = req.user?.id || null;
  const email = req.user?.email || null;

  const byId = userId ? await purchaseService.listPurchases({ userId }) : [];
  const byEmail = email ? await purchaseService.listPurchases({ email }) : [];

  const mergedMap = new Map();
  [...byId, ...byEmail].forEach((item) => {
    mergedMap.set(String(item.id), item);
  });

  const purchases = Array.from(mergedMap.values());
  res.status(200).json({
    success: true,
    total: purchases.length,
    purchases,
  });
});

// POST /api/services/purchase
export const submitServicePurchase = asyncHandler(async (req, res) => {
  const servicesInput =
    req.body.selectedServices || req.body.selected_services || req.body.services;

  if (!Array.isArray(servicesInput) ? !servicesInput : servicesInput.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Please select at least one service.',
    });
  }

  try {
    const { purchase } = await purchaseService.createPurchaseAndNotify(
      {
        ...req.body,
        userId: req.body.userId || req.body.user_id || req.user?.id || null,
        userName: req.body.userName || req.body.user_name || req.body.name || req.user?.name,
        userEmail: req.body.userEmail || req.body.user_email || req.body.email || req.user?.email,
        status: 'pending',
        sendEmail: false,
      },
      { defaultStatus: 'pending' }
    );

    res.status(201).json({
      success: true,
      message:
        'Service selection submitted and pending admin confirmation. You will receive an email from launchpadstartup30@gmail.com once confirmed.',
      purchase,
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || 'Could not submit service selection',
    });
  }
});
