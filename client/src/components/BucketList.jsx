import {
  Activity,
  ArrowRight,
  Boxes,
  Copy,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { buildCaptureUrl } from '../api/client.js';
import { formatRelativeTime } from '../utils/format.js';
import EmptyState from './EmptyState.jsx';

export default function BucketList({
  buckets,
  meta,
  loading,
  error,
  onRetry,
  onCreateClick,
  onEditClick,
  onToggleActive,
  onDeleteBucket,
  onOpenBucket,
  onCopyUrl,
}) {
  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Webhook Buckets</h1>
          <p className="page-desc">
            Create endpoints to capture incoming HTTP requests, inspect payloads, and replay them safely.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onRetry}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={onCreateClick}>
            <Plus size={16} />
            New Bucket
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Total Buckets</div>
            <div className="kpi-value">{meta.totalBuckets ?? buckets.length}</div>
          </div>
          <span className="kpi-icon">
            <Boxes size={18} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Captured Events</div>
            <div className="kpi-value">{meta.totalEvents ?? 0}</div>
          </div>
          <span className="kpi-icon emerald">
            <Activity size={18} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Total Replays</div>
            <div className="kpi-value">{meta.totalReplays ?? 0}</div>
          </div>
          <span className="kpi-icon amber">
            <RefreshCw size={18} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Failed Replays</div>
            <div className="kpi-value">{meta.failedReplays ?? 0}</div>
          </div>
          <span className="kpi-icon rose">
            <TriangleAlert size={18} />
          </span>
        </div>
      </div>

      {error && (
        <div className="alert-banner">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      {loading && buckets.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={RefreshCw}
            title="Loading buckets..."
            description="Fetching your webhook endpoints and event metrics from MongoDB."
          />
        </div>
      ) : buckets.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Boxes}
            title="No webhook buckets yet"
            description="Create your first bucket to get a unique capture URL. You can send requests with curl, Postman, or the built-in sample sender."
            action={
              <button type="button" className="btn btn-primary" onClick={onCreateClick}>
                <Plus size={16} />
                Create First Bucket
              </button>
            }
          />
        </div>
      ) : (
        <div className="bucket-grid">
          {buckets.map((bucket) => {
            const captureUrl = buildCaptureUrl(bucket.slug);
            const stats = bucket.stats || {};

            return (
              <article key={bucket._id} className="bucket-card">
                <div className="bucket-card-top">
                  <div style={{ minWidth: 0 }}>
                    <h2
                      className="bucket-name"
                      onClick={() => onOpenBucket(bucket)}
                      title="Open inspector"
                    >
                      {bucket.name}
                    </h2>
                    <p className="bucket-desc">
                      {bucket.description || 'No description provided.'}
                    </p>
                  </div>
                  <span className={`badge ${bucket.isActive ? 'badge-active' : 'badge-paused'}`}>
                    {bucket.isActive ? 'Active' : 'Paused'}
                  </span>
                </div>

                <div className="url-copy-box">
                  <code title={captureUrl}>{captureUrl}</code>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    title="Copy webhook URL"
                    onClick={() => onCopyUrl(captureUrl)}
                  >
                    <Copy size={14} />
                  </button>
                </div>

                <div className="bucket-meta-row">
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>{stats.eventCount || 0}</strong>{' '}
                    events
                  </span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>{stats.replayCount || 0}</strong>{' '}
                    replays
                  </span>
                  {stats.failedReplayCount > 0 && (
                    <span style={{ color: '#fda4af' }}>
                      <strong>{stats.failedReplayCount}</strong> failed
                    </span>
                  )}
                  <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
                    Last: {formatRelativeTime(stats.lastEventAt)}
                  </span>
                </div>

                <div className="bucket-actions">
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      title={bucket.isActive ? 'Pause capturing' : 'Resume capturing'}
                      onClick={() => onToggleActive(bucket)}
                    >
                      {bucket.isActive ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      title="Edit bucket"
                      onClick={() => onEditClick(bucket)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      style={{ color: '#fda4af' }}
                      title="Delete bucket"
                      onClick={() => onDeleteBucket(bucket)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenBucket(bucket)}
                  >
                    Inspect
                    <ArrowRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
