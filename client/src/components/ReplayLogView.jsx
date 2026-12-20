import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  History,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client.js';
import {
  formatSuccessRate,
  formatTimestamp,
  getMethodClass,
  prettyPrintBody,
} from '../utils/format.js';
import EmptyState from './EmptyState.jsx';
import JsonViewer from './JsonViewer.jsx';

export default function ReplayLogView() {
  const [replays, setReplays] = useState([]);
  const [meta, setMeta] = useState({ total: 0, succeeded: 0, failed: 0, avgLatencyMs: 0 });
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReplays = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listReplays({ status: statusFilter });
      setReplays(res.data);
      setMeta(res.meta || { total: 0, succeeded: 0, failed: 0, avgLatencyMs: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load replay logs.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReplays();
  }, [loadReplays]);

  const filteredReplays = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return replays;
    return replays.filter((attempt) => {
      return (
        (attempt.targetUrl || '').toLowerCase().includes(q) ||
        (attempt.bucketId?.name || '').toLowerCase().includes(q) ||
        (attempt.errorMessage || '').toLowerCase().includes(q) ||
        String(attempt.responseStatus || '').includes(q)
      );
    });
  }, [replays, search]);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Replay Logs</h1>
          <p className="page-desc">
            Inspect delivery outcomes, response payloads, and latency across all replayed webhooks.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={loadReplays}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Total Attempts</div>
            <div className="kpi-value">{meta.total}</div>
            <div className="kpi-sub">
              Success rate: {formatSuccessRate(meta.succeeded, meta.total)}
            </div>
          </div>
          <span className="kpi-icon">
            <History size={16} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Succeeded (2xx)</div>
            <div className="kpi-value">{meta.succeeded}</div>
            <div className="kpi-sub">Healthy deliveries</div>
          </div>
          <span className="kpi-icon emerald">
            <CheckCircle2 size={16} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Failed / Error</div>
            <div className="kpi-value">{meta.failed}</div>
            <div className="kpi-sub">Status, timeout, or network</div>
          </div>
          <span className="kpi-icon rose">
            <XCircle size={16} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Avg Latency</div>
            <div className="kpi-value">{meta.avgLatencyMs} ms</div>
            <div className="kpi-sub">Round-trip response time</div>
          </div>
          <span className="kpi-icon amber">
            <Clock size={16} />
          </span>
        </div>
      </div>

      {error && (
        <div className="alert-banner">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadReplays}>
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
                placeholder="Search target URL, bucket, status…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="segmented" role="group" aria-label="Filter replay logs by status">
              {[
                { key: 'all', label: 'All' },
                { key: 'success', label: '2xx OK' },
                { key: 'failed', label: 'Failed' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`segmented-btn ${statusFilter === opt.key ? 'active' : ''}`}
                  onClick={() => setStatusFilter(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <span className="form-hint">
            {filteredReplays.length} shown · click a row for response preview
          </span>
        </div>

        {loading && replays.length === 0 ? (
          <EmptyState
            icon={RefreshCw}
            title="Loading replay logs…"
            description="Fetching replay history and latency aggregates."
          />
        ) : filteredReplays.length === 0 ? (
          <EmptyState
            icon={History}
            title={search ? 'No matching replay logs' : 'No replay attempts yet'}
            description={
              search
                ? 'Try clearing your search query or switching status filter.'
                : "Open any bucket, select a captured event, and click 'Replay Request'."
            }
            action={
              search ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSearch('')}
                >
                  Clear Search
                </button>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 32 }} />
                  <th>Method</th>
                  <th>Bucket</th>
                  <th>Target URL</th>
                  <th>Outcome</th>
                  <th>Latency</th>
                  <th>Replayed At</th>
                </tr>
              </thead>
              <tbody>
                {filteredReplays.map((attempt) => {
                  const isOpen = expandedId === attempt._id;
                  return (
                    <Fragment key={attempt._id}>
                      <tr
                        className="clickable-row"
                        onClick={() =>
                          setExpandedId((prev) => (prev === attempt._id ? null : attempt._id))
                        }
                      >
                        <td style={{ color: 'var(--text-muted)' }}>
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </td>
                        <td>
                          <span className={getMethodClass(attempt.requestMethod)}>
                            {attempt.requestMethod}
                          </span>
                        </td>
                        <td>{attempt.bucketId?.name || 'Deleted Bucket'}</td>
                        <td
                          className="mono"
                          style={{
                            maxWidth: 340,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontSize: 12,
                          }}
                          title={attempt.targetUrl}
                        >
                          {attempt.targetUrl}
                        </td>
                        <td>
                          <span
                            className={`badge ${attempt.success ? 'badge-success' : 'badge-failed'}`}
                          >
                            {attempt.responseStatus
                              ? `HTTP ${attempt.responseStatus}`
                              : attempt.errorType}
                          </span>
                          {attempt.errorMessage && (
                            <div className="form-hint" style={{ marginTop: 2 }}>
                              {attempt.errorMessage}
                            </div>
                          )}
                        </td>
                        <td className="mono">{attempt.latencyMs} ms</td>
                        <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {formatTimestamp(attempt.replayedAt)}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={7} className="expanded-row-cell">
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                }}
                              >
                                <span className="form-hint" style={{ fontWeight: 600 }}>
                                  Target Response Preview
                                </span>
                                <span className="form-hint mono">
                                  {Object.keys(attempt.responseHeaders || {}).length} response
                                  headers
                                </span>
                              </div>
                              {attempt.responseBodyPreview ? (
                                <JsonViewer
                                  text={prettyPrintBody(null, attempt.responseBodyPreview)}
                                />
                              ) : (
                                <p className="form-hint" style={{ margin: 0 }}>
                                  No response body recorded.
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
