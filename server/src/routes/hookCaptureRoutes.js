import { Router } from 'express';
import { captureWebhook } from '../controllers/captureController.js';

const router = Router();

// Capture any HTTP method sent to /api/hooks/:slug or /api/hooks/:slug/optional/subpath
router.all('/:slug/*', captureWebhook);
router.all('/:slug', captureWebhook);

export default router;
