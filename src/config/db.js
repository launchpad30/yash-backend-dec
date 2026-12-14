// src/config/db.js
// MongoDB connection configuration using Mongoose

import mongoose from 'mongoose';

/**
 * Connect to MongoDB.
 * Exits the process on failure so the server never starts in a broken state.
 */
const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    console.error('[DB] MONGO_URI is not defined in environment variables.');
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(uri, {
      // Recommended connection options
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
  } catch (err) {
    console.error(`[DB] Connection error: ${err.message}`);
    process.exit(1);
  }

  // Graceful shutdown on SIGINT (Ctrl+C)
  process.on('SIGINT', async () => {
    await mongoose.connection.close();
    console.log('[DB] MongoDB disconnected on app termination');
    process.exit(0);
  });
};

export default connectDB;
