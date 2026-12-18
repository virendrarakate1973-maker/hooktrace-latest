import { Bucket } from '../models/Bucket.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const SENSITIVE_HEADERS_TO_REDACT = new Set(['cookie', 'proxy-authorization']);

function sanitizeHeaders(headers = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    clean[lower] = SENSITIVE_HEADERS_TO_REDACT.has(lower) ? '[REDACTED]' : String(value);
  }
  return clean;
}

function normalizeSourceIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export const captureWebhook = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase().trim();
  if (!slug) {
    throw new ApiError(400, 'Bucket slug is required.');
  }

  const bucket = await Bucket.findOne({ slug }).lean();
  if (!bucket) {
    throw new ApiError(404, `No webhook bucket found for slug "${slug}".`);
  }

  if (!bucket.isActive) {
    throw new ApiError(409, 'This webhook bucket is currently paused and not accepting events.');
  }

  const rawBody = typeof req.rawBody === 'string'
    ? req.rawBody
    : req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0
      ? JSON.stringify(req.body)
      : typeof req.body === 'string'
        ? req.body
        : '';

  const contentType = String(req.headers['content-type'] || 'application/octet-stream');
  const sizeBytes = Buffer.byteLength(rawBody, 'utf8');
  const subPath = req.params[0] ? `/${req.params[0]}` : '';

  const event = await WebhookEvent.create({
    bucketId: bucket._id,
    method: req.method,
    path: subPath,
    headers: sanitizeHeaders(req.headers),
    query: req.query || {},
    body: req.method === 'GET' || req.method === 'HEAD' ? null : (req.body ?? null),
    rawBody,
    contentType,
    sizeBytes,
    sourceIp: normalizeSourceIp(req),
    isSample: false,
    receivedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    data: {
      eventId: event._id,
      bucketSlug: bucket.slug,
      method: event.method,
      sizeBytes: event.sizeBytes,
      receivedAt: event.receivedAt,
    },
  });
});
