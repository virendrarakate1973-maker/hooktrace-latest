import mongoose from 'mongoose';
import { Bucket } from '../models/Bucket.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { ReplayAttempt } from '../models/ReplayAttempt.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateBucketSlug } from '../utils/slug.js';

function ensureValidObjectId(id, label = 'bucket id') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label} format.`);
  }
}

export const listBuckets = asyncHandler(async (_req, res) => {
  const buckets = await Bucket.find().sort({ createdAt: -1 }).lean();

  if (buckets.length === 0) {
    return res.json({
      success: true,
      data: [],
      meta: {
        totalBuckets: 0,
        totalEvents: 0,
        totalReplays: 0,
        failedReplays: 0,
      },
    });
  }

  const bucketIds = buckets.map((b) => b._id);

  // Compute real server-side metrics in two single aggregation queries (no N+1)
  const [eventStats, replayStats] = await Promise.all([
    WebhookEvent.aggregate([
      { $match: { bucketId: { $in: bucketIds } } },
      {
        $group: {
          _id: '$bucketId',
          eventCount: { $sum: 1 },
          lastEventAt: { $max: '$receivedAt' },
        },
      },
    ]),
    ReplayAttempt.aggregate([
      { $match: { bucketId: { $in: bucketIds } } },
      {
        $group: {
          _id: '$bucketId',
          replayCount: { $sum: 1 },
          failedReplayCount: {
            $sum: { $cond: [{ $eq: ['$success', false] }, 1, 0] },
          },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
    ]),
  ]);

  const eventMap = new Map(eventStats.map((s) => [String(s._id), s]));
  const replayMap = new Map(replayStats.map((s) => [String(s._id), s]));

  let totalEvents = 0;
  let totalReplays = 0;
  let failedReplays = 0;

  const enriched = buckets.map((bucket) => {
    const key = String(bucket._id);
    const eStat = eventMap.get(key);
    const rStat = replayMap.get(key);

    const stats = {
      eventCount: eStat?.eventCount || 0,
      lastEventAt: eStat?.lastEventAt || null,
      replayCount: rStat?.replayCount || 0,
      failedReplayCount: rStat?.failedReplayCount || 0,
      avgLatencyMs: rStat?.avgLatencyMs ? Math.round(rStat.avgLatencyMs) : 0,
    };

    totalEvents += stats.eventCount;
    totalReplays += stats.replayCount;
    failedReplays += stats.failedReplayCount;

    return { ...bucket, stats };
  });

  res.json({
    success: true,
    data: enriched,
    meta: {
      totalBuckets: enriched.length,
      totalEvents,
      totalReplays,
      failedReplays,
    },
  });
});

export const getBucketById = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id);

  const bucket = await Bucket.findById(req.params.id).lean();
  if (!bucket) {
    throw new ApiError(404, 'Bucket not found.');
  }

  const [eventCount, replayAgg, methodBreakdown] = await Promise.all([
    WebhookEvent.countDocuments({ bucketId: bucket._id }),
    ReplayAttempt.aggregate([
      { $match: { bucketId: bucket._id } },
      {
        $group: {
          _id: null,
          replayCount: { $sum: 1 },
          failedReplayCount: {
            $sum: { $cond: [{ $eq: ['$success', false] }, 1, 0] },
          },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
    ]),
    WebhookEvent.aggregate([
      { $match: { bucketId: bucket._id } },
      { $group: { _id: '$method', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  const replaySummary = replayAgg[0] || {};

  res.json({
    success: true,
    data: {
      ...bucket,
      stats: {
        eventCount,
        replayCount: replaySummary.replayCount || 0,
        failedReplayCount: replaySummary.failedReplayCount || 0,
        avgLatencyMs: replaySummary.avgLatencyMs ? Math.round(replaySummary.avgLatencyMs) : 0,
        methods: methodBreakdown.map((m) => ({ method: m._id, count: m.count })),
      },
    },
  });
});

export const createBucket = asyncHandler(async (req, res) => {
  const { name, description, targetUrl, isActive } = req.validatedBody;

  let slug = generateBucketSlug(name);
  // Guarantee uniqueness in the unlikely case of a collision
  while (await Bucket.exists({ slug })) {
    slug = generateBucketSlug(name);
  }

  const bucket = await Bucket.create({
    name,
    slug,
    description,
    targetUrl,
    isActive,
  });

  res.status(201).json({
    success: true,
    data: {
      ...bucket.toObject(),
      stats: {
        eventCount: 0,
        lastEventAt: null,
        replayCount: 0,
        failedReplayCount: 0,
        avgLatencyMs: 0,
      },
    },
  });
});

export const updateBucket = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id);

  const bucket = await Bucket.findByIdAndUpdate(
    req.params.id,
    { $set: req.validatedBody },
    { new: true, runValidators: true }
  ).lean();

  if (!bucket) {
    throw new ApiError(404, 'Bucket not found.');
  }

  res.json({
    success: true,
    data: bucket,
  });
});

export const deleteBucket = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id);

  const bucket = await Bucket.findByIdAndDelete(req.params.id).lean();
  if (!bucket) {
    throw new ApiError(404, 'Bucket not found.');
  }

  const [deletedEvents, deletedReplays] = await Promise.all([
    WebhookEvent.deleteMany({ bucketId: bucket._id }),
    ReplayAttempt.deleteMany({ bucketId: bucket._id }),
  ]);

  res.json({
    success: true,
    data: {
      id: bucket._id,
      deletedEvents: deletedEvents.deletedCount,
      deletedReplays: deletedReplays.deletedCount,
    },
  });
});
