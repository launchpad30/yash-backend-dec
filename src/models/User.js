// src/models/User.js
// User model — represents founders, builders, designers, angels on Launchpad

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    // ── Identity ────────────────────────────────────────────────────────────
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false, // never returned by default in queries
    },

    // ── Profile ─────────────────────────────────────────────────────────────
    avatar: {
      type: String,         // initials or URL
      default: '',
    },
    avatarBg: {
      type: String,         // tailwind bg class stored as string
      default: 'bg-slate-100 text-slate-800',
    },
    role: {
      type: String,         // e.g. "Founder @ Fieldnote Labs"
      trim: true,
      default: '',
    },
    bio: {
      type: String,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: '',
    },
    location: {
      type: String,
      default: '',
    },

    // ── Cohort / Project ────────────────────────────────────────────────────
    cohortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cohort',
      default: null,
    },
    projectName: {
      type: String,
      default: '',
    },
    cohortDay: {
      type: Number,         // current day in the 30-day journey
      default: 1,
      min: 1,
      max: 30,
    },

    // ── Bandwidth (for Specialists) ─────────────────────────────────────────
    openBandwidthHours: {
      type: Number,         // hrs/week available
      default: 0,
    },
    skills: [{ type: String }],

    // ── Meta ────────────────────────────────────────────────────────────────
    isVerified: {
      type: Boolean,
      default: false,
    },
    notifications: [
      {
        message: String,
        read: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true, // adds createdAt, updatedAt
  }
);

// ── Hash password before save ────────────────────────────────────────────────
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// ── Instance method: compare plain password with hash ────────────────────────
userSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.password);
};

// ── Instance method: generate safe public profile ────────────────────────────
userSchema.methods.toPublicJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    avatar: this.avatar,
    avatarBg: this.avatarBg,
    role: this.role,
    bio: this.bio,
    location: this.location,
    projectName: this.projectName,
    cohortDay: this.cohortDay,
    openBandwidthHours: this.openBandwidthHours,
    skills: this.skills,
    isVerified: this.isVerified,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
