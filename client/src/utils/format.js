export function formatRelativeTime(isoString) {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);

  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatBytes(bytes = 0) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function prettyPrintBody(body, rawBody) {
  if (body !== null && body !== undefined && typeof body === 'object') {
    return JSON.stringify(body, null, 2);
  }
  if (rawBody) {
    try {
      return JSON.stringify(JSON.parse(rawBody), null, 2);
    } catch {
      return rawBody;
    }
  }
  if (typeof body === 'string' && body.length > 0) return body;
  return '(empty body)';
}

export function getMethodClass(method = 'GET') {
  const upper = String(method).toUpperCase();
  if (upper === 'POST') return 'badge-method post';
  if (upper === 'GET') return 'badge-method get';
  if (upper === 'PUT' || upper === 'PATCH') return 'badge-method put';
  if (upper === 'DELETE') return 'badge-method delete';
  return 'badge-method other';
}
