// src/middleware/upload.js
// Multer configuration for resume / file uploads (ApplicationModal.jsx)

import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure upload directory exists
const uploadDir = process.env.UPLOAD_DIR || 'uploads';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    let ext = path.extname(file.originalname || '').toLowerCase();
    if (!ext) {
      const mime = String(file.mimetype || '').toLowerCase();
      if (mime === 'application/pdf') ext = '.pdf';
      else if (mime === 'application/msword') ext = '.doc';
      else if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') ext = '.docx';
    }
    cb(null, `${unique}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowedExt = ['.pdf', '.doc', '.docx'];
  const allowedMimes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  if (allowedExt.includes(ext) || allowedMimes.includes(mime)) {
    cb(null, true);
  } else {
    const err = new Error('Only PDF, DOC, and DOCX files are allowed');
    err.statusCode = 400;
    cb(err, false);
  }
};

export const uploadResume = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB) || 10) * 1024 * 1024,
  },
}).single('resume'); // field name matches ApplicationModal file input

const mediaFilter = (_req, file, cb) => {
  const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.mp4', '.webm', '.mov', '.mkv', '.ogg'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext) || file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image (PNG, JPG, WEBP, GIF, SVG) and video (MP4, WEBM, MOV) files are allowed'), false);
  }
};

const memoryStorage = multer.memoryStorage();

export const uploadCommunityMedia = multer({
  storage: memoryStorage,
  fileFilter: mediaFilter,
  limits: {
    fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB) || 25) * 1024 * 1024,
  },
}).single('media');

export const uploadJourneyMedia = multer({
  storage: memoryStorage,
  fileFilter: (_req, file, cb) => {
    const allowed = [
      '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg',
      '.mp4', '.webm', '.mov', '.mkv', '.ogg',
      '.pdf', '.doc', '.docx', '.txt', '.md',
      '.zip', '.tar', '.gz',
    ];
    const ext = path.extname(file.originalname).toLowerCase();
    if (
      allowed.includes(ext) ||
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      file.mimetype.startsWith('application/') ||
      file.mimetype.startsWith('text/')
    ) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${ext} is not supported for deliverables`), false);
    }
  },
  limits: {
    fileSize: (parseInt(process.env.MAX_FILE_SIZE_MB) || 50) * 1024 * 1024,
  },
});


