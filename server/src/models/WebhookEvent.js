import mongoose from 'mongoose';

const ttlDays = Number.parseInt(process.env.EVENT_TTL_DAYS || '7', 10);
const safeTtlSeconds = Number.isFinite(ttlDays) && ttlDays > 0 ? ttlDays * 86400 : 7 * 86400;

const webhookEventSchema = new mongoose.Schema(
  {
    bucketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bucket',
      required: true,
      index: true,
    },
    method: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
    },
    path: {
      type: String,
      default: '',
    },
    headers: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    query: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    body: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    rawBody: {
      type: String,
      default: '',
    },
    contentType: {
      type: String,
      default: 'application/octet-stream',
    },
    sizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    sourceIp: {
      type: String,
      default: 'unknown',
    },
    isSample: {
      type: Boolean,
      default: false,
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    minimize: false,
  }
);

// Fast reverse-chronological queries per bucket and by HTTP method
webhookEventSchema.index({ bucketId: 1, receivedAt: -1 });
webhookEventSchema.index({ bucketId: 1, method: 1, receivedAt: -1 });

// TTL index: automatically expires old captured events so storage stays bounded
webhookEventSchema.index({ receivedAt: 1 }, { expireAfterSeconds: safeTtlSeconds });

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
