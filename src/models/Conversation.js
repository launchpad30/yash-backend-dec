// src/models/Conversation.js
// Direct message conversation — matches MessagesView.jsx data shape

import mongoose from 'mongoose';

// ── Sub-schema: individual message ───────────────────────────────────────────
const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    senderName: { type: String, required: true }, // denormalized
    text:       { type: String, required: true, trim: true, maxlength: 5000 },
    read:       { type: Boolean, default: false },
  },
  { timestamps: true }
);

// ── Main conversation schema ─────────────────────────────────────────────────
const conversationSchema = new mongoose.Schema(
  {
    // Two participants (DM)
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],

    // Context anchor — what this conversation is about (opportunity or post)
    // e.g. "Regarding: Aarav Sharma (PR #14 Whisper Chunking)"
    contextAnchor: { type: String, default: '' },
    subtitle:      { type: String, default: '' },
    subtitleColor: { type: String, default: 'text-slate-500' },

    // Linked sprint room label
    escrowRoom: { type: String, default: '' },

    // Optional link to an opportunity this chat originated from
    linkedOpportunity: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      default: null,
    },

    messages: [messageSchema],

    // Last message summary for inbox list rendering
    lastMessage: { type: String, default: '' },
    lastMessageAt: { type: Date, default: Date.now },

    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// ── Indexes ──────────────────────────────────────────────────────────────────
conversationSchema.index({ participants: 1 });
conversationSchema.index({ lastMessageAt: -1 });

export default mongoose.model('Conversation', conversationSchema);
