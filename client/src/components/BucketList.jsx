import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Boxes,
  Check,
  Copy,
  LayoutGrid,
  List,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { buildCaptureUrl } from '../api/client.js';
import { formatRelativeTime, formatSuccessRate } from '../utils/format.js';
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
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'paused'
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = (bucket, captureUrl) => {
    onCopyUrl(captureUrl);
    setCopiedId(bucket._id);
    setTimeout(() => setCopiedId((prev) => (prev === bucket._id ? null : prev)), 1600);
  };

  const filteredBuckets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buckets.filter((bucket) => {
      if (statusFilter === 'active' && !bucket.isActive) return false;
      if (statusFilter === 'paused' && bucket.isActive) return false;
      if (!q) return true;
      return (
        bucket.name.toLowerCase().includes(q) ||
        bucket.slug.toLowerCase().includes(q) ||
        (bucket.description || '').toLowerCase().includes(q) ||
        (bucket.targetUrl || '').toLowerCase().includes(q)
      );
    });
  }, [buckets, search, statusFilter]);

  const totalReplays = meta.totalReplays ?? 0;
  const failedReplays = meta.failedReplays ?? 0;
  const succeededReplays = Math.max(0, totalReplays - failedReplays);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Webhook Buckets</h1>
          <p className="page-desc">
            Manage capture endpoints, inspect payloads, and monitor replay health.
          </p>
        </div>
        <div className="toolbar-group">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onRetry}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={onCreateClick}>
            <Plus size={15} />
            New Bucket
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Buckets</div>
            <div className="kpi-value">{meta.totalBuckets ?? buckets.length}</div>
            <div className="kpi-sub">
              {buckets.filter((b) => b.isActive).length} active
            </div>
          </div>
          <span className="kpi-icon">
            <Boxes size={16} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Captured Events</div>
            <div className="kpi-value">{meta.totalEvents ?? 0}</div>
            <div className="kpi-sub">7-day TTL retention</div>
          </div>
          <span className="kpi-icon emerald">
            <Activity size={16} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Replays</div>
            <div className="kpi-value">{totalReplays}</div>
            <div className="kpi-sub">
              Success rate: {formatSuccessRate(succeededReplays, totalReplays)}
            </div>
          </div>
          <span className="kpi-icon amber">
            <RefreshCw size={16} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Failed Replays</div>
            <div className="kpi-value">{failedReplays}</div>
            <div className="kpi-sub">
              {failedReplays === 0 ? 'All deliveries healthy' : 'Check Replay Logs'}
            </div>
          </div>
          <span className="kpi-icon rose">
            <TriangleAlert size={16} />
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

      <div className="panel">
        <div className="toolbar">
          <div className="toolbar-group" style={{ flex: 1, minWidth: 220 }}>
            <div className="search-wrap" style={{ width: '100%', maxWidth: 320 }}>
              <Search size={13} className="search-wrap-icon" />
              <input
                type="text"
                className="input input-sm"
                placeholder="Filter by name, slug, or target URL…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="segmented" role="group" aria-label="Filter buckets by status">
              {['all', 'active', 'paused'].map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`segmented-btn ${statusFilter === status ? 'active' : ''}`}
                  onClick={() => setStatusFilter(status)}
                >
                  {status === 'all' ? 'All' : status === 'active' ? 'Active' : 'Paused'}
                </button>
              ))}
            </div>
          </div>

          <div className="toolbar-group">
            <span className="form-hint">
              {filteredBuckets.length} of {buckets.length}
            </span>
            <div className="segmented" role="group" aria-label="Switch layout view">
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
                title="Table view"
              >
                <List size={13} />
                List
              </button>
              <button
                type="button"
                className={`segmented-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Card view"
              >
                <LayoutGrid size={13} />
                Cards
              </button>
            </div>
          </div>
        </div>

        {loading && buckets.length === 0 ? (
          <EmptyState
            icon={RefreshCw}
            title="Loading buckets…"
            description="Fetching your webhook endpoints and event metrics from MongoDB."
          />
        ) : buckets.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No webhook buckets yet"
            description="Create your first bucket to get a unique capture URL for curl, Postman, or the built-in sample sender."
            action={
              <button type="button" className="btn btn-primary" onClick={onCreateClick}>
                <Plus size={15} />
                Create First Bucket
              </button>
            }
          />
        ) : filteredBuckets.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching buckets"
            description="Try clearing your search query or switching the status filter."
            action={
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                Clear Filters
              </button>
            }
          />
        ) : viewMode === 'table' ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bucket</th>
                  <th>Endpoint URL</th>
                  <th>Events</th>
                  <th>Replays</th>
                  <th>Avg Latency</th>
                  <th>Last Event</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBuckets.map((bucket) => {
                  const captureUrl = buildCaptureUrl(bucket.slug);
                  const stats = bucket.stats || {};
                  const isCopied = copiedId === bucket._id;

                  return (
                    <tr key={bucket._id}>
                      <td style={{ minWidth: 160 }}>
                        <button
                          type="button"
                          className="table-bucket-name"
                          onClick={() => onOpenBucket(bucket)}
                        >
                          {bucket.name}
                        </button>
                        {bucket.description ? (
                          <div className="form-hint">{bucket.description}</div>
                        ) : bucket.targetUrl ? (
                          <div className="form-hint mono" style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            → {bucket.targetUrl}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <div className="inline-url">
                          <code title={captureUrl}>{captureUrl}</code>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            style={{ width: 22, height: 22, padding: 3 }}
                            title="Copy webhook URL"
                            onClick={() => handleCopy(bucket, captureUrl)}
                          >
                            {isCopied ? <Check size={12} color="var(--emerald)" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </td>
                      <td className="mono">{stats.eventCount || 0}</td>
                      <td className="mono">
                        {stats.replayCount || 0}
                        {stats.failedReplayCount > 0 && (
                          <span style={{ color: 'var(--rose-text)', marginLeft: 5, fontSize: 11 }}>
                            ({stats.failedReplayCount} err)
                          </span>
                        )}
                      </td>
                      <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                        {stats.replayCount > 0 ? `${stats.avgLatencyMs} ms` : '—'}
                      </td>
                      <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {formatRelativeTime(stats.lastEventAt)}
                      </td>
                      <td>
                        <span className={`badge ${bucket.isActive ? 'badge-active' : 'badge-paused'}`}>
                          {bucket.isActive ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title={bucket.isActive ? 'Pause capturing' : 'Resume capturing'}
                            onClick={() => onToggleActive(bucket)}
                          >
                            {bucket.isActive ? <PauseCircle size={14} /> : <PlayCircle size={14} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            title="Edit bucket"
                            onClick={() => onEditClick(bucket)}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon btn-icon-danger"
                            title="Delete bucket"
                            onClick={() => onDeleteBucket(bucket)}
                          >
                            <Trash2 size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onOpenBucket(bucket)}
                          >
                            Inspect
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bucket-grid">
            {filteredBuckets.map((bucket) => {
              const captureUrl = buildCaptureUrl(bucket.slug);
              const stats = bucket.stats || {};
              const isCopied = copiedId === bucket._id;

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
                        {bucket.description || bucket.targetUrl || 'No description provided.'}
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
                      onClick={() => handleCopy(bucket, captureUrl)}
                    >
                      {isCopied ? <Check size={13} color="var(--emerald)" /> : <Copy size={13} />}
                    </button>
                  </div>

                  <div className="bucket-meta-row">
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>{stats.eventCount || 0}</strong> events
                    </span>
                    <span>
                      <strong style={{ color: 'var(--text-primary)' }}>{stats.replayCount || 0}</strong> replays
                    </span>
                    {stats.replayCount > 0 && (
                      <span className="mono">{stats.avgLatencyMs} ms avg</span>
                    )}
                    <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
                      {formatRelativeTime(stats.lastEventAt)}
                    </span>
                  </div>

                  <div className="bucket-actions">
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        title={bucket.isActive ? 'Pause capturing' : 'Resume capturing'}
                        onClick={() => onToggleActive(bucket)}
                      >
                        {bucket.isActive ? <PauseCircle size={14} /> : <PlayCircle size={14} />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        title="Edit bucket"
                        onClick={() => onEditClick(bucket)}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-icon-danger"
                        title="Delete bucket"
                        onClick={() => onDeleteBucket(bucket)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenBucket(bucket)}
                    >
                      Inspect
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
