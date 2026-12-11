// src/controllers/messageController.js
// Dedicated controller for MessagesView.jsx — Real-time direct messaging, inbox threads, and chats

import { db } from '../config/supabase.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { notifyConversationParticipants } from '../utils/wsServer.js';

// Helper to reliably extract currentUser identity from token or query/body
const resolveCurrentUser = (req) => {
  const user = req.user || {};
  const id = user.id || user._id || req.query.userId || req.body?.senderId || req.body?.userId || null;
  const name = user.name || user.fullName || req.query.userName || req.body?.senderName || req.body?.sender || null;
  const email = user.email || req.query.userEmail || req.query.email || req.body?.senderEmail || null;
  return { id, name, email };
};

// GET /api/messages - List conversations strictly belonging to the current user
export const getConversations = asyncHandler(async (req, res) => {
  const currentUser = resolveCurrentUser(req);
  const conversations = await db.getConversations(currentUser);
  res.status(200).json({
    success: true,
    total: conversations.length,
    conversations,
  });
});

// GET /api/messages/:conversationId - Get single thread if user is a participant
export const getConversationById = asyncHandler(async (req, res) => {
  const currentUser = resolveCurrentUser(req);
  const conversation = await db.getConversationById(req.params.conversationId, currentUser);
  if (!conversation) {
    return res.status(404).json({ success: false, message: 'Conversation not found or access denied' });
  }
  res.status(200).json({ success: true, conversation });
});

// POST /api/messages/:conversationId/send - Send message in an active conversation
export const sendMessage = asyncHandler(async (req, res) => {
  const {
    text,
    sender,
    senderName,
    senderId,
    senderEmail,
    senderAvatar,
    senderAvatarUrl,
    senderAvatarBg,
  } = req.body;

  if (!text?.trim()) {
    return res.status(400).json({ success: false, message: 'Message text is required' });
  }

  const resolvedUser = resolveCurrentUser(req);
  const finalSenderName = (senderName || sender || resolvedUser.name || 'Founder').trim();
  const finalSenderId = senderId || resolvedUser.id || null;
  const finalSenderEmail = senderEmail || resolvedUser.email || null;

  const newMsg = {
    id: 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
    sender: finalSenderName,
    sender_name: finalSenderName,
    sender_id: finalSenderId,
    senderId: finalSenderId,
    sender_email: finalSenderEmail,
    sender_avatar: senderAvatar || req.body?.sender_avatar || req.user?.avatar || null,
    sender_avatar_url: senderAvatarUrl || req.body?.sender_avatar_url || req.user?.avatarUrl || null,
    sender_avatar_bg: senderAvatarBg || req.body?.sender_avatar_bg || req.user?.avatarBg || null,
    isSelf: true,
    text: text.trim(),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    created_at: new Date().toISOString(),
  };

  const conv = await db.getConversationById(req.params.conversationId, resolvedUser);
  if (!conv) {
    return res.status(403).json({ success: false, message: 'You are not a participant in this conversation.' });
  }

  const savedMsg = await db.sendMessage(req.params.conversationId, newMsg, resolvedUser);

  // Push real-time WebSocket event to all connected participants
  const { isSelf: _omitIsSelf, ...broadcastMsg } = savedMsg || newMsg;
  notifyConversationParticipants(
    conv,
    'new_message',
    {
      conversationId: conv.id || req.params.conversationId,
      convId: conv.convId || req.params.conversationId,
      message: broadcastMsg,
    },
    [resolvedUser]
  );

  res.status(201).json({
    success: true,
    message: savedMsg,
  });
});

// POST /api/messages/start - Create or open existing private conversation with a recipient
export const startConversation = asyncHandler(async (req, res) => {
  const {
    recipientId,
    recipientName,
    recipientEmail,
    recipientAvatar,
    recipientAvatarUrl,
    subtitle,
    contextAnchor,
    text,
    sender,
    senderName,
    senderId,
    senderEmail,
    senderAvatar,
    senderAvatarUrl,
    senderAvatarBg,
  } = req.body;

  const resolvedUser = resolveCurrentUser(req);
  const finalSenderName = (senderName || sender || resolvedUser.name || 'Founder').trim();
  const finalSenderId = senderId || resolvedUser.id || null;
  const finalSenderEmail = senderEmail || resolvedUser.email || null;

  const conversation = await db.createConversation({
    recipientId,
    recipientName: recipientName || 'Collaborator',
    recipientEmail: recipientEmail || null,
    recipientAvatar: recipientAvatar || null,
    recipientAvatarUrl: recipientAvatarUrl || null,
    subtitle: subtitle || '',
    contextAnchor: contextAnchor || '',
    initialText: text?.trim(),
    senderName: finalSenderName,
    senderId: finalSenderId,
    senderEmail: finalSenderEmail,
    senderAvatar: senderAvatar || req.user?.avatar || null,
    senderAvatarUrl: senderAvatarUrl || req.user?.avatarUrl || null,
    senderAvatarBg: senderAvatarBg || req.user?.avatarBg || null,
    currentUser: resolvedUser,
  });

  notifyConversationParticipants(
    conversation,
    'new_conversation',
    {
      conversationId: conversation?.id || null,
      convId: conversation?.convId || conversation?.id || null,
      conversation,
    },
    [
      resolvedUser,
      { id: recipientId, name: recipientName, email: recipientEmail },
    ]
  );

  res.status(201).json({ success: true, conversation });
});

// PATCH /api/messages/:conversationId/accept - Recipient accepts message request
export const acceptConversation = asyncHandler(async (req, res) => {
  const currentUser = resolveCurrentUser(req);
  const conversation = await db.acceptConversation(req.params.conversationId, currentUser);
  if (!conversation) {
    return res.status(404).json({ success: false, message: 'Conversation not found or could not be accepted' });
  }
  notifyConversationParticipants(
    conversation,
    'conversation_accepted',
    {
      conversationId: conversation?.id || req.params.conversationId,
      convId: conversation?.convId || req.params.conversationId,
      conversation,
    },
    [currentUser]
  );

  res.status(200).json({ success: true, conversation });
});

// PATCH /api/messages/:conversationId/decline - Recipient declines message request
export const declineConversation = asyncHandler(async (req, res) => {
  const currentUser = resolveCurrentUser(req);
  const result = await db.declineConversation(req.params.conversationId, currentUser);
  res.status(200).json({ success: true, message: 'Message request declined', ...result });
});
