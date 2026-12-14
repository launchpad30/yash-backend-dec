// src/server.js
// Launchpad 2.0 — Express API Server with Supabase Database (Updated)

import 'dotenv/config';
import http from 'http';
import express from 'express';
import { initWebSocketServer } from './utils/wsServer.js';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';

import { isSupabaseConfigured } from './config/supabase.js';

// Dedicated Component-Linked Routes
import opportunityRoutes from './routes/opportunityRoutes.js';
import exploreRoutes from './routes/exploreRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import communityRoutes from './routes/communityRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import navbarRoutes from './routes/navbarRoutes.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import ideaRoutes from './routes/ideaRoutes.js';
import journeyRoutes from './routes/journeyRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import orgRoutes from './routes/orgRoutes.js';
import investorRoutes from './routes/investorRoutes.js';
import adminRoutes from './admin/index.js';

import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Security & Parsing Middleware
// Allow cross-origin media embedding and streaming (video/images)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(morgan('dev'));

// CORS Configuration
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:3000')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(null, true); // Allow all dev origins cleanly
    },
    credentials: true,
  })
);

// Static file serving & video streaming for uploads
const uploadDir = process.env.UPLOAD_DIR || 'uploads';

// Pre-flight & CORS headers for uploaded media
app.use('/uploads', (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Dedicated video streaming endpoint supporting HTTP 206 Partial Content range requests
app.get('/uploads/:filename', (req, res, next) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(process.cwd(), uploadDir, filename);
  const ext = path.extname(filename).toLowerCase();

  // If not a media video file, let express.static handle it
  if (!['.mp4', '.webm', '.ogg', '.mov', '.m4v'].includes(ext)) {
    return next();
  }

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: 'Video file not found' });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  const mimeTypes = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.ogg': 'video/ogg',
    '.mov': 'video/quicktime',
    '.m4v': 'video/mp4',
  };
  const contentType = mimeTypes[ext] || 'video/mp4';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (isNaN(start) || start >= fileSize || (end && end >= fileSize)) {
      res.setHeader('Content-Range', 'bytes */' + fileSize);
      return res.status(416).end();
    }

    const chunksize = end - start + 1;
    const stream = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      'Content-Range': 'bytes ' + start + '-' + end + '/' + fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': contentType,
    });
    stream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

app.use('/uploads', express.static(uploadDir));

// Health Check
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', success: true, timestamp: new Date().toISOString() });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Launchpad 2.0 Backend API is running',
    database: isSupabaseConfigured ? 'Supabase (Connected)' : 'Supabase (Mock Local Store)',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Dedicated Component Routes
app.use('/api/ideas', ideaRoutes);                 // -> SubmitIdeaView.jsx
app.use('/api/journey', journeyRoutes);             // -> MyJourneyView.jsx
app.use('/api/workspace', workspaceRoutes);         // -> MyWorkspaceView.jsx
app.use('/api/opportunities', opportunityRoutes); // -> OpportunitiesView.jsx
app.use('/api/explore', exploreRoutes);     // -> ExploreView.jsx
app.use('/api/applications', applicationRoutes);  // -> ApplicationModal.jsx
app.use('/api/community', communityRoutes);   // -> CommunityView.jsx
app.use('/api/messages', messageRoutes);     // -> MessagesView.jsx
app.use('/api/navbar', navbarRoutes);      // -> Navbar.jsx
app.use('/api/users', userRoutes);        // -> People directory & Profile
app.use('/api/auth', authRoutes);        // -> LoginView.jsx & SignUpView.jsx
app.use('/api/services', serviceRoutes); // -> Services catalog & purchases
app.use('/api/orgs', orgRoutes);         // -> Org Profile & Want to Invest
app.use('/api/investor', investorRoutes); // -> Investor Interests
app.use('/api/admin', adminRoutes);      // -> Admin Portal & Management API

// Error Handling
app.use(notFound);
app.use(errorHandler);

import { seedCommunityBots } from './services/communityBotService.js';
import { generateDailyActivity } from './services/dailyActivityService.js';

// Start HTTP + WebSocket Server
const server = http.createServer(app);
initWebSocketServer(server);

server.listen(PORT, () => {
  console.log('Launchpad 2.0 API Server (HTTP + WebSocket) running on port ' + PORT);
});

export { server };
export default app;
