// src/controllers/enquiryController.js
// HTTP handlers for F1 ProDesk service catalog and quote enquiries

import { enquiryService } from '../services/enquiryService.js';

export async function getServicesCatalog(_req, res) {
  try {
    const result = await enquiryService.getCatalog();
    return res.status(200).json({
      success: true,
      total: result.services.length,
      source: result.source,
      services: result.services,
    });
  } catch (err) {
    return res.status(err.statusCode || 503).json({
      success: false,
      message: err.message || 'Unable to load ProDesk services catalog',
    });
  }
}

export async function getMyServiceEnquiries(req, res) {
  try {
    const enquiries = await enquiryService.getMyEnquiries(req.user?.id);
    return res.status(200).json({
      success: true,
      total: enquiries.length,
      enquiries,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Unable to fetch your service enquiries',
    });
  }
}

export async function createServiceEnquiry(req, res) {
  try {
    const enquiry = await enquiryService.submitEnquiry({
      user: req.user,
      payload: req.body || {},
    });

    return res.status(201).json({
      success: true,
      message: 'Service quote enquiry submitted',
      referenceCode: enquiry.referenceCode,
      enquiry,
      phoneE164: enquiry.phoneE164 || req.user?.phone_e164 || req.user?.phoneE164 || '',
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message || 'Failed to submit service enquiry',
    });
  }
}
