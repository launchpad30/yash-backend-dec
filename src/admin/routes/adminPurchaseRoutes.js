// src/admin/routes/adminPurchaseRoutes.js
// Admin routes for Service Purchases & Automated Confirmation Emails

import express from 'express';
import {
  getServiceCatalog,
  getPurchases,
  getPurchaseById,
  createPurchase,
  updatePurchase,
  resendPurchaseEmail,
  deletePurchase,
} from '../controllers/adminPurchaseController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

// Available services catalog (declared before /:id)
router.get('/services', getServiceCatalog);

// Purchases CRUD + automated email triggers
router.get('/', getPurchases);
router.post('/', createPurchase);
router.get('/:id', getPurchaseById);
router.patch('/:id', updatePurchase);
router.post('/:id/resend-email', resendPurchaseEmail);
router.delete('/:id', deletePurchase);

export default router;
