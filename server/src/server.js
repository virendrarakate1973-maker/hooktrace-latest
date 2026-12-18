import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';

const PORT = Number.parseInt(process.env.PORT || '5000', 10);
const MONGO_URI = process.env.MONGO_URI;

async function startServer() {
  try {
    await connectDatabase(MONGO_URI);
    console.log('[HookTrace] Connected to MongoDB.');

    const app = createApp();
    const server = app.listen(PORT, () => {
      console.log(`[HookTrace] API server listening on http://localhost:${PORT}`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[HookTrace] Received ${signal}. Closing server...`);
      server.close(async () => {
        await disconnectDatabase();
        console.log('[HookTrace] Shutdown complete.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[HookTrace] Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
