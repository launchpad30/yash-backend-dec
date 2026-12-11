// src/models/Post.js
// Community feed post - matches CommunityView.jsx data shape exactly

import mongoose from 'mongoose';

// ── Sub-schema: comment ─────────────────────────────
const commentSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    authorName: { type: String, required: true },
    text:       { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

// ── Main post schema ────────────────────────────────
const postSchema = new mongoose.Schema(
  {
    postId: { type: Number, index: true }, // e.g. 1, 2, 3, 4

    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    // Denormalized author display info (matches frontend post.author shape)
    authorName:     { type: String, required: true },
    authorRole:     { type: String, default: '' },
    authorAvatar:   { type: String, default: '' },
    authorAvatarBg: { type: String, default: 'bg-slate-100 text-slate-800' },

    // Post type (maps to filter pills in CommunityView)
    type: {
      type: String,
      enum: ['collaborations', 'learnings', 'proofs', 'milestones', 'community'],
      default: 'learnings',
    },

    // Badge label & color (displayed above title)
    tag:      { type: String, default: '' },
    tagColor: { type: String, default: 'hidden sm:hidden md:hidden lg:hidden sr-only invisible opacity-0 pointer-events-none p-0 border-0 w-0 overflow-hidden' },

    title:   { type: String, required: true, trim: true, maxlength: 300 },
    content: { type: String, required: true, trim: true, maxlength: 5000 },

    // Cross-post notice box
    metaNotice: { type: String, default: '' },

    // Engagement
    likes:    { type: Number, default: 0 },
    likedBy:  [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    comments: [commentSchema],

    linkedOpportunity: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      default: null,
    },

    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

postSchema.index({ type: 1 });
postSchema.index({ createdAt: -1 });

export default mongoose.model('Post', postSchema);
