// src/routes/serviceRoutes.js
// Routes for Launchpad 30 services catalog and user purchase submissions.

import express from 'express';
import {
  getServices,
  getMyPurchases,
  submitServicePurchase,
} from '../controllers/serviceController.js';
import {
  getServicesCatalog,
  getMyServiceEnquiries,
  createServiceEnquiry,
} from '../controllers/enquiryController.js';
import { protect, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/', getServices);
router.get('/catalog', getServicesCatalog);
router.get('/my-purchases', protect, getMyPurchases);
router.post('/purchase', optionalAuth, submitServicePurchase);
router.get('/enquiries/mine', protect, getMyServiceEnquiries);
router.post('/enquiries', protect, createServiceEnquiry);

export default router;
