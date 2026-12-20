import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Inbox,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { api, buildCaptureUrl } from '../api/client.js';
import {
  buildEventCurl,
  formatBytes,
  formatRelativeTime,
  formatTimestamp,
  getMethodClass,
  prettyPrintBody,
} from '../utils/format.js';
import EmptyState from './EmptyState.jsx';
import JsonViewer from './JsonViewer.jsx';

const METHOD_FILTERS = ['ALL', 'POST', 'GET', 'PUT', 'PATCH', 'DELETE'];

export default function BucketInspector({ bucket, onBack, onCopyUrl, onNotify }) {
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [selectedEventId, setSelectedEventId] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState('body');
  const [bodyMode, setBodyMode] = useState('pretty'); // 'pretty' | 'raw'

  const [samplePreset, setSamplePreset] = useState('payment_succeeded');
  const [sendingSample, setSendingSample] = useState(false);

  const [replayUrl, setReplayUrl] = useState(bucket.targetUrl || '');
  const [replaying, setReplaying] = useState(false);
  const [replayError, setReplayError] = useState('');
  const [expandedReplayId, setExpandedReplayId] = useState(null);

  const [copiedKey, setCopiedKey] = useState(null);

  // Sequence counters prevent stale async responses from overwriting newer UI state
  const eventsReqRef = useRef(0);
  const detailReqRef = useRef(0);

  const captureUrl = buildCaptureUrl(bucket.slug);

  const copyWithFeedback = (key, text, label) => {
    onCopyUrl(text, label);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setReplayUrl(bucket.targetUrl || '');
  }, [bucket._id, bucket.targetUrl]);

  const loadEvents = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = ++eventsReqRef.current;
      if (!silent) setLoadingEvents(true);
      setEventsError('');
      try {
        const res = await api.listEvents(bucket._id, {
          method: methodFilter,
          search: searchTerm,
        });
        if (requestId !== eventsReqRef.current) return;
        setEvents(res.data);
        setSelectedEventId((prev) => {
          if (prev && res.data.some((ev) => ev._id === prev)) return prev;
          return res.data[0]?._id || null;
        });
      } catch (err) {
        if (requestId !== eventsReqRef.current) return;
        setEventsError(err.message || 'Failed to load webhook events.');
      } finally {
        if (!silent && requestId === eventsReqRef.current) setLoadingEvents(false);
      }
    },
    [bucket._id, methodFilter, searchTerm]
  );

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const interval = setInterval(() => loadEvents({ silent: true }), 5000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadEvents]);

  const loadEventDetail = useCallback(
    async (eventId) => {
      const requestId = ++detailReqRef.current;
      if (!eventId) {
        setSelectedEvent(null);
        setLoadingDetail(false);
        return;
      }
      setLoadingDetail(true);
      setReplayError('');
      setExpandedReplayId(null);
      try {
        const res = await api.getEvent(eventId);
        if (requestId !== detailReqRef.current) return;
        setSelectedEvent(res.data);
      } catch (err) {
        if (requestId !== detailReqRef.current) return;
        setSelectedEvent(null);
        onNotify(err.message || 'Could not load event details.', 'error');
      } finally {
        if (requestId === detailReqRef.current) setLoadingDetail(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    loadEventDetail(selectedEventId);
  }, [selectedEventId, loadEventDetail]);

  const handleSendSample = async () => {
    if (sendingSample) return;
    setSendingSample(true);
    try {
      const res = await api.sendSample(bucket._id, samplePreset);
      onNotify('Sample webhook captured.', 'success');
      await loadEvents({ silent: true });
      setSelectedEventId(res.data._id);
    } catch (err) {
      onNotify(err.message || 'Failed to send sample webhook.', 'error');
    } finally {
      setSendingSample(false);
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm('Delete this captured event and its replay history?')) return;
    try {
      await api.deleteEvent(eventId);
      onNotify('Webhook event deleted.', 'success');
      if (selectedEventId === eventId) {
        setSelectedEventId(null);
        setSelectedEvent(null);
      }
      await loadEvents({ silent: true });
    } catch (err) {
      onNotify(err.message || 'Failed to delete event.', 'error');
    }
  };

  const handleReplay = async (e) => {
    e.preventDefault();
    if (!selectedEvent || replaying) return;

    const trimmed = replayUrl.trim();
    if (!trimmed) {
      setReplayError('Enter a target http:// or https:// URL to replay this event.');
      return;
    }

    setReplaying(true);
    setReplayError('');
    try {
      const res = await api.replayEvent(selectedEvent._id, trimmed);
      const attempt = res.data;
      // Show the new replay attempt immediately while staying in sync with server state
      setSelectedEvent((prev) =>
        prev && prev._id === selectedEvent._id
          ? { ...prev, replays: [attempt, ...(prev.replays || [])].slice(0, 20) }
          : prev
      );
      setExpandedReplayId(attempt._id);
      if (attempt.success) {
        onNotify(
          `Replay succeeded (HTTP ${attempt.responseStatus}, ${attempt.latencyMs} ms).`,
          'success'
        );
      } else {
        onNotify(
          `Replay finished with ${attempt.errorType}: ${attempt.errorMessage}`,
          'error'
        );
      }
    } catch (err) {
      setReplayError(err.message || 'Replay request failed.');
    } finally {
      setReplaying(false);
    }
  };

  const prettyBody = selectedEvent
    ? prettyPrintBody(selectedEvent.body, selectedEvent.rawBody)
    : '';
  const rawBodyText = selectedEvent
    ? selectedEvent.rawBody || (selectedEvent.body != null ? JSON.stringify(selectedEvent.body) : '(empty body)')
    : '';
  const curlSnippet = buildEventCurl(selectedEvent, captureUrl);
  const hasFilters = methodFilter !== 'ALL' || Boolean(searchTerm);

  const renderKeyValueTable = (obj) => {
    const entries = Object.entries(obj || {});
    if (entries.length === 0) {
      return <p className="form-hint" style={{ margin: 0 }}>None recorded.</p>;
    }
    return (
      <div className="table-wrap">
        <table className="kv-table">
          <tbody>
            {entries.map(([key, value]) => (
              <tr key={key}>
                <th>{key}</th>
                <td>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <section>
      <div className="inspector-topbar">
        <div className="inspector-header-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              <ArrowLeft size={13} />
              Back
            </button>
            <h1 className="page-title" style={{ fontSize: 17 }}>
              {bucket.name}
            </h1>
            <span className={`badge ${bucket.isActive ? 'badge-active' : 'badge-paused'}`}>
              {bucket.isActive ? 'Active' : 'Paused'}
            </span>
          </div>

          <div className="inspector-controls">
            <select
              className="select select-sm"
              style={{ width: 'auto' }}
              value={samplePreset}
              onChange={(e) => setSamplePreset(e.target.value)}
              aria-label="Sample webhook preset"
            >
              <option value="payment_succeeded">Payment Succeeded</option>
              <option value="github_push">GitHub Push</option>
              <option value="contact_form">Contact Form</option>
            </select>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSendSample}
              disabled={sendingSample}
            >
              <Sparkles size={13} />
              {sendingSample ? 'Sending…' : 'Send Sample'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${autoRefresh ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setAutoRefresh((v) => !v)}
              title="Automatically poll for new requests every 5 seconds"
            >
              <RefreshCw size={12} className={autoRefresh ? 'spin' : ''} />
              {autoRefresh ? 'Live (5s)' : 'Auto: Off'}
            </button>
          </div>
        </div>

        <div className="url-copy-box">
          <span className="badge badge-sample" style={{ flexShrink: 0 }}>
            POST / ALL
          </span>
          <code title={captureUrl}>{captureUrl}</code>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => copyWithFeedback('endpoint', captureUrl, 'Webhook URL copied!')}
          >
            {copiedKey === 'endpoint' ? <Check size={12} color="var(--emerald)" /> : <Copy size={12} />}
            {copiedKey === 'endpoint' ? 'Copied' : 'Copy URL'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              copyWithFeedback(
                'curl',
                curlSnippet,
                selectedEvent ? 'Selected event cURL copied!' : 'cURL command copied!'
              )
            }
            title={selectedEvent ? 'Copy exact cURL for this event' : 'Copy sample cURL command'}
          >
            {copiedKey === 'curl' ? <Check size={12} color="var(--emerald)" /> : <Terminal size={12} />}
            {copiedKey === 'curl' ? 'Copied' : 'Copy cURL'}
          </button>
        </div>
      </div>

      {eventsError && (
        <div className="alert-banner">
          <span>{eventsError}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadEvents()}>
            Retry
          </button>
        </div>
      )}

      <div className="inspector-grid">
        {/* Left pane: Event list */}
        <aside className="panel">
          <div className="panel-header">
            <strong style={{ fontSize: 12.5 }}>Events ({events.length})</strong>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => loadEvents()}
              disabled={loadingEvents}
              title="Refresh events"
            >
              <RefreshCw size={13} className={loadingEvents ? 'spin' : ''} />
            </button>
          </div>

          <div className="filter-bar">
            <div className="search-wrap" style={{ flex: 1 }}>
              <Search size={12} className="search-wrap-icon" />
              <input
                type="text"
                className="input input-sm"
                placeholder="Search body, path, IP…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
            <select
              className="select select-sm"
              style={{ width: 82 }}
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              aria-label="Filter by HTTP method"
            >
              {METHOD_FILTERS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </div>

          <div className="event-list">
            {loadingEvents && events.length === 0 ? (
              <EmptyState
                icon={RefreshCw}
                title="Loading events…"
                description="Checking MongoDB for captured requests."
              />
            ) : events.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={hasFilters ? 'No matching events' : 'No events captured yet'}
                description={
                  hasFilters
                    ? 'No captured webhooks matched your search or method filter.'
                    : "Send a request to the endpoint URL above or click 'Send Sample'."
                }
                action={
                  hasFilters ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSearchInput('');
                        setSearchTerm('');
                        setMethodFilter('ALL');
                      }}
                    >
                      Clear Filters
                    </button>
                  ) : null
                }
              />
            ) : (
              events.map((ev) => (
                <button
                  key={ev._id}
                  type="button"
                  className={`event-item ${selectedEventId === ev._id ? 'selected' : ''}`}
                  onClick={() => setSelectedEventId(ev._id)}
                >
                  <div className="event-item-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={getMethodClass(ev.method)}>{ev.method}</span>
                      {ev.isSample && <span className="badge badge-sample">Sample</span>}
                    </div>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {formatBytes(ev.sizeBytes)}
                    </span>
                  </div>
                  <div className="event-item-meta">
                    <span
                      className="mono"
                      style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {ev.path || '/'}
                    </span>
                    <span style={{ flexShrink: 0 }}>{formatRelativeTime(ev.receivedAt)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right pane: Event detail & Replay */}
        <div className="panel">
          {!selectedEventId ? (
            <EmptyState
              icon={Inbox}
              title="Select an event to inspect"
              description="Click any request on the left to view its payload, headers, query parameters, and replay results."
            />
          ) : loadingDetail && !selectedEvent ? (
            <EmptyState
              icon={RefreshCw}
              title="Loading event details…"
              description="Fetching full payload and replay attempts."
            />
          ) : selectedEvent ? (
            <>
              <div className="panel-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
                  <span className={getMethodClass(selectedEvent.method)}>
                    {selectedEvent.method}
                  </span>
                  <code style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                    /api/hooks/{bucket.slug}
                    {selectedEvent.path || ''}
                  </code>
                  {selectedEvent.isSample && <span className="badge badge-sample">Sample</span>}
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleDeleteEvent(selectedEvent._id)}
                >
                  <Trash2 size={12} />
                  Delete
                </button>
              </div>

              <div className="detail-body">
                <div className="detail-meta-grid">
                  <div className="meta-chip" title={formatTimestamp(selectedEvent.receivedAt)}>
                    <span className="meta-chip-label">Received</span>
                    <span className="meta-chip-value">
                      {formatTimestamp(selectedEvent.receivedAt)}
                    </span>
                  </div>
                  <div className="meta-chip">
                    <span className="meta-chip-label">Size</span>
                    <span className="meta-chip-value mono">
                      {formatBytes(selectedEvent.sizeBytes)}
                    </span>
                  </div>
                  <div className="meta-chip" title={selectedEvent.sourceIp}>
                    <span className="meta-chip-label">Source IP</span>
                    <span className="meta-chip-value mono">{selectedEvent.sourceIp}</span>
                  </div>
                  <div className="meta-chip" title={selectedEvent.contentType || '—'}>
                    <span className="meta-chip-label">Content-Type</span>
                    <span className="meta-chip-value mono">
                      {selectedEvent.contentType || '—'}
                    </span>
                  </div>
                </div>

                {/* Payload Tabs */}
                <div>
                  <div className="tabs-toolbar">
                    <div className="sub-tabs">
                      <button
                        type="button"
                        className={`sub-tab ${detailTab === 'body' ? 'active' : ''}`}
                        onClick={() => setDetailTab('body')}
                      >
                        Body
                      </button>
                      <button
                        type="button"
                        className={`sub-tab ${detailTab === 'headers' ? 'active' : ''}`}
                        onClick={() => setDetailTab('headers')}
                      >
                        Headers ({Object.keys(selectedEvent.headers || {}).length})
                      </button>
                      <button
                        type="button"
                        className={`sub-tab ${detailTab === 'query' ? 'active' : ''}`}
                        onClick={() => setDetailTab('query')}
                      >
                        Query ({Object.keys(selectedEvent.query || {}).length})
                      </button>
                    </div>

                    {detailTab === 'body' && (
                      <div className="toolbar-group" style={{ paddingBottom: 4 }}>
                        <div className="segmented">
                          <button
                            type="button"
                            className={`segmented-btn ${bodyMode === 'pretty' ? 'active' : ''}`}
                            onClick={() => setBodyMode('pretty')}
                          >
                            Pretty
                          </button>
                          <button
                            type="button"
                            className={`segmented-btn ${bodyMode === 'raw' ? 'active' : ''}`}
                            onClick={() => setBodyMode('raw')}
                          >
                            Raw
                          </button>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            copyWithFeedback(
                              'body',
                              bodyMode === 'pretty' ? prettyBody : rawBodyText,
                              'Payload copied!'
                            )
                          }
                        >
                          {copiedKey === 'body' ? (
                            <Check size={12} color="var(--emerald)" />
                          ) : (
                            <Copy size={12} />
                          )}
                          {copiedKey === 'body' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div style={{ marginTop: 10 }}>
                    {detailTab === 'body' &&
                      (bodyMode === 'pretty' ? (
                        <JsonViewer text={prettyBody} />
                      ) : (
                        <pre className="code-block">{rawBodyText}</pre>
                      ))}
                    {detailTab === 'headers' && renderKeyValueTable(selectedEvent.headers)}
                    {detailTab === 'query' && renderKeyValueTable(selectedEvent.query)}
                  </div>
                </div>

                {/* Replay Form */}
                <div className="replay-box">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>Replay Event to Target URL</strong>
                    <span className="form-hint">Public http/https URLs only · timeout 8s</span>
                  </div>
                  <form className="replay-form-row" onSubmit={handleReplay}>
                    <input
                      type="url"
                      className="input mono"
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="https://httpbin.org/post"
                      value={replayUrl}
                      disabled={replaying}
                      onChange={(e) => {
                        setReplayUrl(e.target.value);
                        if (replayError) setReplayError('');
                      }}
                    />
                    <button type="submit" className="btn btn-primary" disabled={replaying}>
                      <Send size={13} />
                      {replaying ? 'Replaying…' : 'Replay Request'}
                    </button>
                  </form>
                  {replayError && <span className="form-error">{replayError}</span>}

                  {Array.isArray(selectedEvent.replays) && selectedEvent.replays.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
                      <span className="form-hint" style={{ fontWeight: 500 }}>
                        Recent Replays ({selectedEvent.replays.length}) — click to inspect response
                      </span>
                      {selectedEvent.replays.map((attempt) => {
                        const isOpen = expandedReplayId === attempt._id;
                        return (
                          <div key={attempt._id} className="replay-history-item">
                            <button
                              type="button"
                              className="replay-history-trigger"
                              onClick={() =>
                                setExpandedReplayId((prev) =>
                                  prev === attempt._id ? null : attempt._id
                                )
                              }
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                <span
                                  className={`badge ${attempt.success ? 'badge-success' : 'badge-failed'}`}
                                >
                                  {attempt.responseStatus
                                    ? `HTTP ${attempt.responseStatus}`
                                    : attempt.errorType}
                                </span>
                                <span
                                  className="mono"
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {attempt.targetUrl}
                                </span>
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 10,
                                  flexShrink: 0,
                                  color: 'var(--text-muted)',
                                }}
                              >
                                <span
                                  className="mono"
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <Clock size={11} />
                                  {attempt.latencyMs} ms
                                </span>
                                <span>{formatRelativeTime(attempt.replayedAt)}</span>
                              </div>
                            </button>
                            {isOpen && (
                              <div className="replay-preview">
                                {attempt.errorMessage && (
                                  <div className="form-error">{attempt.errorMessage}</div>
                                )}
                                <div className="form-hint" style={{ fontWeight: 500 }}>
                                  Response Preview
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
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
