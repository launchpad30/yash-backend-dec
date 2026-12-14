// src/admin/controllers/adminInvestorController.js
// Admin / Management handlers for reviewing and approving/rejecting investor interests (F2 - T2.7)

import { investorService } from '../../services/investorService.js';

export async function listAdminInvestorInterests(req, res) {
  try {
    const interests = await investorService.listAllInterests({
      status: req.query?.status,
    });
    return res.status(200).json({
      success: true,
      total: interests.length,
      interests,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Unable to load investor interests',
    });
  }
}

export async function updateAdminInvestorInterestStatus(req, res) {
  try {
    const interest = await investorService.updateInterestStatus({
      interestId: req.params.id,
      status: req.body?.status,
      managementNote: req.body?.managementNote ?? req.body?.management_note,
      reviewer: req.adminUser || req.user || { role: 'Admin' },
    });

    return res.status(200).json({
      success: true,
      message: `Investor interest updated to ${interest.status}`,
      interest,
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message || 'Failed to update investor interest status',
    });
  }
}
