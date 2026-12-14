// src/routes/messageRoutes.js
// Dedicated route for MessagesView.jsx

import express from 'express';
import {
  getConversations,
  getConversationById,
  sendMessage,
  startConversation,
  acceptConversation,
  declineConversation,
} from '../controllers/messageController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Enforce authenticated JWT session on all direct messaging routes
router.use(protect);

router.get('/',                            getConversations);
router.post('/start',                      startConversation);
router.get('/:conversationId',             getConversationById);
router.post('/:conversationId/send',       sendMessage);
router.patch('/:conversationId/accept',    acceptConversation);
router.post('/:conversationId/accept',     acceptConversation);
router.patch('/:conversationId/decline',   declineConversation);
router.post('/:conversationId/decline',    declineConversation);

export default router;
