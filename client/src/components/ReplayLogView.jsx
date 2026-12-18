import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, History, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../api/client.js';
import { formatTimestamp, getMethodClass } from '../utils/format.js';
import EmptyState from './EmptyState.jsx';

export default function ReplayLogView() {
  const [replays, setReplays] = useState([]);
  const [meta, setMeta] = useState({ total: 0, succeeded: 0, failed: 0, avgLatencyMs: 0 });
  const [statusFilter, setStatusFilter] = useState('all');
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

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Replay Logs</h1>
          <p className="page-desc">
            Track delivery status codes, timeout failures, and response latency across all replayed webhooks.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select
            className="select select-sm"
            style={{ width: 130 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter replay logs by status"
          >
            <option value="all">All Statuses</option>
            <option value="success">Succeeded (2xx)</option>
            <option value="failed">Failed / Timeout</option>
          </select>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={loadReplays}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Total Attempts</div>
            <div className="kpi-value">{meta.total}</div>
          </div>
          <span className="kpi-icon">
            <History size={18} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Succeeded (2xx)</div>
            <div className="kpi-value">{meta.succeeded}</div>
          </div>
          <span className="kpi-icon emerald">
            <CheckCircle2 size={18} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Failed / Error</div>
            <div className="kpi-value">{meta.failed}</div>
          </div>
          <span className="kpi-icon rose">
            <XCircle size={18} />
          </span>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Avg Latency</div>
            <div className="kpi-value">{meta.avgLatencyMs} ms</div>
          </div>
          <span className="kpi-icon amber">
            <Clock size={18} />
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
        {loading && replays.length === 0 ? (
          <EmptyState
            icon={RefreshCw}
            title="Loading replay logs..."
            description="Fetching replay history and latency aggregates."
          />
        ) : replays.length === 0 ? (
          <EmptyState
            icon={History}
            title="No replay attempts yet"
            description="Open any bucket, select a captured webhook event, and click 'Replay Request' to see results here."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Bucket</th>
                  <th>Target URL</th>
                  <th>Outcome</th>
                  <th>Latency</th>
                  <th>Replayed At</th>
                </tr>
              </thead>
              <tbody>
                {replays.map((attempt) => (
                  <tr key={attempt._id}>
                    <td>
                      <span className={getMethodClass(attempt.requestMethod)}>
                        {attempt.requestMethod}
                      </span>
                    </td>
                    <td>{attempt.bucketId?.name || 'Deleted Bucket'}</td>
                    <td className="mono" style={{ maxWidth: 320, wordBreak: 'break-all', fontSize: 12 }}>
                      {attempt.targetUrl}
                    </td>
                    <td>
                      <span className={`badge ${attempt.success ? 'badge-success' : 'badge-failed'}`}>
                        {attempt.responseStatus ? `HTTP ${attempt.responseStatus}` : attempt.errorType}
                      </span>
                      {attempt.errorMessage && (
                        <div className="form-hint" style={{ marginTop: 3 }}>
                          {attempt.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="mono">{attempt.latencyMs} ms</td>
                    <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                      {formatTimestamp(attempt.replayedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
