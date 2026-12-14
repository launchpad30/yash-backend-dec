// src/routes/exploreRoutes.js
// Dedicated route for ExploreView.jsx

import express from 'express';
import {
  getExploreOpportunities,
  getFeaturedSpecialists,
} from '../controllers/exploreController.js';

const router = express.Router();

router.get('/',            getExploreOpportunities);
router.get('/specialists', getFeaturedSpecialists);

export default router;
