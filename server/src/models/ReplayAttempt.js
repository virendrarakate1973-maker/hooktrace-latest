import mongoose from 'mongoose';

const ttlDays = Number.parseInt(process.env.EVENT_TTL_DAYS || '7', 10);
const safeTtlSeconds = Number.isFinite(ttlDays) && ttlDays > 0 ? ttlDays * 86400 : 7 * 86400;

const replayAttemptSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WebhookEvent',
      required: true,
      index: true,
    },
    bucketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bucket',
      required: true,
      index: true,
    },
    requestMethod: {
      type: String,
      required: true,
      uppercase: true,
    },
    targetUrl: {
      type: String,
      required: true,
      trim: true,
    },
    responseStatus: {
      type: Number,
      default: null,
    },
    responseHeaders: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    responseBodyPreview: {
      type: String,
      default: '',
    },
    latencyMs: {
      type: Number,
      required: true,
      min: 0,
    },
    success: {
      type: Boolean,
      required: true,
    },
    errorType: {
      type: String,
      enum: ['None', 'StatusError', 'Timeout', 'NetworkError', 'BlockedUrl'],
      default: 'None',
    },
    errorMessage: {
      type: String,
      default: '',
    },
    replayedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

replayAttemptSchema.index({ bucketId: 1, replayedAt: -1 });
replayAttemptSchema.index({ replayedAt: 1 }, { expireAfterSeconds: safeTtlSeconds });

export const ReplayAttempt = mongoose.model('ReplayAttempt', replayAttemptSchema);
