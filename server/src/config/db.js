import mongoose from 'mongoose';

export async function connectDatabase(mongoUri) {
  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGO_URI is required. Copy server/.env.example to server/.env and set MONGO_URI.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
  });

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDatabaseStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}
