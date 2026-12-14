// src/controllers/investorController.js
// HTTP handlers for Org profile lookup (D3: handle slug first, id fallback) and Investor Interests (F2)

import { investorService, resolveOrgByHandleOrId } from '../services/investorService.js';

export async function getOrgByKey(req, res) {
  try {
    const org = await resolveOrgByHandleOrId(req.params.orgKey);
    if (!org) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }
    return res.status(200).json({ success: true, org });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Unable to load organization profile',
    });
  }
}

export async function expressOrgInterest(req, res) {
  try {
    const result = await investorService.expressInterest({
      user: req.user,
      orgKey: req.params.orgId,
      orgPayload: req.body || {},
    });

    return res.status(result.created ? 201 : 200).json({
      success: true,
      created: result.created,
      interest: result.interest,
      message: result.created
        ? 'Investment interest submitted to LaunchPad Management'
        : 'Investment interest already recorded',
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message || 'Unable to record investment interest',
    });
  }
}

export async function getOrgInterestStatus(req, res) {
  try {
    const data = await investorService.getOrgInterestStatus({
      userId: req.user?.id || null,
      orgKey: req.params.orgId,
    });
    return res.status(200).json({
      success: true,
      ...data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Unable to fetch org investment interest status',
    });
  }
}

export async function getMyInvestorInterests(req, res) {
  try {
    const data = await investorService.getMyInterests(req.user?.id);
    return res.status(200).json({
      success: true,
      total: data.interests.length,
      ...data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Unable to fetch investor interests',
    });
  }
}
