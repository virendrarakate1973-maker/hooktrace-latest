import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Bucket } from '../models/Bucket.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { ReplayAttempt } from '../models/ReplayAttempt.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateReplayUrl } from '../utils/urlSafety.js';

const MAX_RESPONSE_PREVIEW_CHARS = 4000;
const HOP_BY_HOP_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'transfer-encoding',
  'keep-alive',
  'expect',
  'upgrade',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'cookie',
]);

const SAMPLE_PRESETS = {
  payment_succeeded: () => ({
    method: 'POST',
    path: '/payments',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'HookTrace-Sample-Sender/1.0',
      'x-event-source': 'billing-service',
      'x-signature-demo': `sha256=${crypto.randomBytes(12).toString('hex')}`,
    },
    query: { env: 'sandbox' },
    body: {
      id: `evt_${crypto.randomBytes(5).toString('hex')}`,
      type: 'payment.succeeded',
      createdAt: new Date().toISOString(),
      data: {
        orderId: `ORD-${Math.floor(10000 + Math.random() * 89999)}`,
        amount: 2499,
        currency: 'INR',
        customer: { name: 'Demo Customer', email: 'demo@example.com' },
        status: 'captured',
      },
    },
  }),
  github_push: () => ({
    method: 'POST',
    path: '/github',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'GitHub-Hookshot/sample',
      'x-github-event': 'push',
      'x-github-delivery': crypto.randomUUID(),
    },
    query: { branch: 'main' },
    body: {
      ref: 'refs/heads/main',
      repository: { full_name: 'aarti/hooktrace-demo', private: false },
      pusher: { name: 'demo-dev' },
      commits: [
        {
          id: crypto.randomBytes(7).toString('hex'),
          message: 'feat: add webhook replay timeout handling',
          timestamp: new Date().toISOString(),
        },
      ],
    },
  }),
  contact_form: () => ({
    method: 'POST',
    path: '/leads',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'HookTrace-Sample-Sender/1.0',
      'x-event-source': 'marketing-site',
    },
    query: { campaign: 'launch' },
    body: {
      id: `lead_${crypto.randomBytes(4).toString('hex')}`,
      type: 'form.submitted',
      name: 'Priya Sharma',
      email: 'priya@example.com',
      message: 'Interested in trying your developer plan.',
      submittedAt: new Date().toISOString(),
    },
  }),
};

function ensureValidObjectId(id, label = 'id') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label} format.`);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildReplayHeaders(originalHeaders = {}, eventId) {
  const headers = {};
  for (const [key, value] of Object.entries(originalHeaders)) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || value === '[REDACTED]') {
      continue;
    }
    headers[lower] = String(value);
  }
  headers['x-hooktrace-replay'] = 'true';
  headers['x-hooktrace-event-id'] = String(eventId);
  return headers;
}

export const listEventsByBucket = asyncHandler(async (req, res) => {
  const { bucketId } = req.params;
  ensureValidObjectId(bucketId, 'bucket id');

  const bucketExists = await Bucket.exists({ _id: bucketId });
  if (!bucketExists) {
    throw new ApiError(404, 'Bucket not found.');
  }

  const filter = { bucketId: new mongoose.Types.ObjectId(bucketId) };

  if (req.query.method && req.query.method !== 'ALL') {
    const method = String(req.query.method).toUpperCase().trim();
    const allowed = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
    if (!allowed.includes(method)) {
      throw new ApiError(400, `Unsupported HTTP method filter: ${method}`);
    }
    filter.method = method;
  }

  if (req.query.search && String(req.query.search).trim()) {
    const safeRegex = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
    filter.$or = [
      { rawBody: safeRegex },
      { path: safeRegex },
      { sourceIp: safeRegex },
      { contentType: safeRegex },
    ];
  }

  const rawLimit = Number.parseInt(String(req.query.limit || '50'), 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  const events = await WebhookEvent.find(filter)
    .sort({ receivedAt: -1 })
    .limit(limit)
    .lean();

  res.json({
    success: true,
    data: events,
    meta: {
      count: events.length,
      limit,
    },
  });
});

export const getEventById = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  ensureValidObjectId(eventId, 'event id');

  const event = await WebhookEvent.findById(eventId).lean();
  if (!event) {
    throw new ApiError(404, 'Webhook event not found.');
  }

  const replays = await ReplayAttempt.find({ eventId: event._id })
    .sort({ replayedAt: -1 })
    .limit(20)
    .lean();

  res.json({
    success: true,
    data: {
      ...event,
      replays,
    },
  });
});

export const deleteEvent = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  ensureValidObjectId(eventId, 'event id');

  const event = await WebhookEvent.findByIdAndDelete(eventId).lean();
  if (!event) {
    throw new ApiError(404, 'Webhook event not found.');
  }

  const deletedReplays = await ReplayAttempt.deleteMany({ eventId: event._id });

  res.json({
    success: true,
    data: {
      id: event._id,
      deletedReplays: deletedReplays.deletedCount,
    },
  });
});

export const sendSampleEvent = asyncHandler(async (req, res) => {
  const { bucketId } = req.params;
  ensureValidObjectId(bucketId, 'bucket id');

  const bucket = await Bucket.findById(bucketId).lean();
  if (!bucket) {
    throw new ApiError(404, 'Bucket not found.');
  }

  const presetKey = req.validatedBody.preset;
  const sample = SAMPLE_PRESETS[presetKey]();
  const rawBody = JSON.stringify(sample.body, null, 2);

  const event = await WebhookEvent.create({
    bucketId: bucket._id,
    method: sample.method,
    path: sample.path,
    headers: sample.headers,
    query: sample.query,
    body: sample.body,
    rawBody,
    contentType: 'application/json',
    sizeBytes: Buffer.byteLength(rawBody, 'utf8'),
    sourceIp: 'hooktrace-sample-generator',
    isSample: true,
    receivedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    data: event,
  });
});

export const replayEvent = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  ensureValidObjectId(eventId, 'event id');

  const event = await WebhookEvent.findById(eventId).lean();
  if (!event) {
    throw new ApiError(404, 'Webhook event not found.');
  }

  const bucket = await Bucket.findById(event.bucketId).lean();
  const candidateUrl = req.validatedBody.targetUrl || bucket?.targetUrl || '';

  const allowLocal = process.env.ALLOW_LOCAL_REPLAY === 'true';
  const urlCheck = validateReplayUrl(candidateUrl, { allowLocal });
  if (!urlCheck.valid) {
    throw new ApiError(400, urlCheck.reason);
  }

  const timeoutMsRaw = Number.parseInt(process.env.REPLAY_TIMEOUT_MS || '8000', 10);
  const timeoutMs = Number.isFinite(timeoutMsRaw) && timeoutMsRaw >= 500 ? Math.min(timeoutMsRaw, 30000) : 8000;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers = buildReplayHeaders(event.headers, event._id);
  const fetchOptions = {
    method: event.method,
    headers,
    signal: controller.signal,
    redirect: 'manual',
  };

  if (event.method !== 'GET' && event.method !== 'HEAD') {
    const bodyText = event.rawBody || (event.body != null ? JSON.stringify(event.body) : '');
    if (bodyText) {
      fetchOptions.body = bodyText;
      if (!headers['content-type']) {
        headers['content-type'] = event.contentType || 'application/json';
      }
    }
  }

  const startedAt = Date.now();
  let responseStatus = null;
  let responseHeaders = {};
  let responseBodyPreview = '';
  let success = false;
  let errorType = 'None';
  let errorMessage = '';

  try {
    const response = await fetch(urlCheck.url, fetchOptions);
    responseStatus = response.status;
    responseHeaders = Object.fromEntries(response.headers.entries());

    if (event.method !== 'HEAD') {
      const text = await response.text();
      responseBodyPreview = text.slice(0, MAX_RESPONSE_PREVIEW_CHARS);
    }

    success = response.status >= 200 && response.status < 300;
    if (!success) {
      errorType = 'StatusError';
      errorMessage = `Target endpoint responded with HTTP ${response.status}.`;
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      errorType = 'Timeout';
      errorMessage = `Replay timed out after ${timeoutMs} ms.`;
    } else {
      errorType = 'NetworkError';
      errorMessage = err.cause?.message || err.message || 'Unable to reach target endpoint.';
    }
  } finally {
    clearTimeout(timeoutId);
  }

  const latencyMs = Math.max(0, Date.now() - startedAt);

  const attempt = await ReplayAttempt.create({
    eventId: event._id,
    bucketId: event.bucketId,
    requestMethod: event.method,
    targetUrl: urlCheck.url,
    responseStatus,
    responseHeaders,
    responseBodyPreview,
    latencyMs,
    success,
    errorType,
    errorMessage,
    replayedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    data: attempt,
  });
});

export const listReplays = asyncHandler(async (req, res) => {
  const filter = {};

  if (req.query.bucketId) {
    ensureValidObjectId(String(req.query.bucketId), 'bucket id');
    filter.bucketId = new mongoose.Types.ObjectId(String(req.query.bucketId));
  }

  if (req.query.status === 'success') {
    filter.success = true;
  } else if (req.query.status === 'failed') {
    filter.success = false;
  }

  const rawLimit = Number.parseInt(String(req.query.limit || '50'), 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  const [replays, summaryAgg] = await Promise.all([
    ReplayAttempt.find(filter)
      .sort({ replayedAt: -1 })
      .limit(limit)
      .populate('bucketId', 'name slug')
      .lean(),
    ReplayAttempt.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          succeeded: { $sum: { $cond: ['$success', 1, 0] } },
          failed: { $sum: { $cond: ['$success', 0, 1] } },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || { total: 0, succeeded: 0, failed: 0, avgLatencyMs: 0 };

  res.json({
    success: true,
    data: replays,
    meta: {
      total: summary.total || 0,
      succeeded: summary.succeeded || 0,
      failed: summary.failed || 0,
      avgLatencyMs: summary.avgLatencyMs ? Math.round(summary.avgLatencyMs) : 0,
    },
  });
});
