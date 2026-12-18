import cors from 'cors';
import express from 'express';
import healthRoutes from './routes/healthRoutes.js';
import bucketRoutes from './routes/bucketRoutes.js';
import hookCaptureRoutes from './routes/hookCaptureRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  app.use(
    cors({
      origin: allowedOrigin.split(',').map((o) => o.trim()),
      credentials: false,
    })
  );

  // Capture rawBody buffer for exact sizeBytes calculation and faithful webhook replays
  const storeRawBody = (req, _res, buf) => {
    if (buf && buf.length) {
      req.rawBody = buf.toString('utf8');
    }
  };

  app.use(express.json({ limit: '1mb', verify: storeRawBody }));
  app.use(express.urlencoded({ extended: true, limit: '1mb', verify: storeRawBody }));
  app.use(express.text({ type: ['text/*', 'application/xml'], limit: '1mb', verify: storeRawBody }));

  // API routes
  app.use('/api/health', healthRoutes);
  app.use('/api/hooks', hookCaptureRoutes);
  app.use('/api/buckets', bucketRoutes);
  app.use('/api', eventRoutes);

  // 404 & centralized error handler
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
