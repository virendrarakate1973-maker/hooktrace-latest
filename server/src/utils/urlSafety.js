import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
]);

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 ("this host")
  if (a === 10) return true; // 10.0.0.0/8 (private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (carrier-grade NAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (private)
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isLoopbackIPv4(ip) {
  return ip.startsWith('127.');
}

function isPrivateIPv6(ip) {
  const normalized = ip.toLowerCase();

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith('::ffff:')) {
    const v4Part = normalized.slice(7);
    if (net.isIPv4(v4Part)) {
      return isPrivateIPv4(v4Part);
    }
  }

  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  if (normalized.startsWith('ff')) return true; // multicast
  return false;
}

function isLoopbackHost(hostname) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === 'localhost' || normalized === '::1') return true;
  if (net.isIPv4(normalized) && isLoopbackIPv4(normalized)) return true;
  return false;
}

/**
 * Validates whether a user-supplied target URL is safe for outbound webhook replay.
 * Blocks non-HTTP(S) schemes, embedded credentials, loopback, and private/metadata IPs
 * to guard against basic SSRF abuse.
 *
 * Set `allowLocal = true` strictly for local development against localhost targets.
 */
export function validateReplayUrl(rawUrl, { allowLocal = false } = {}) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, reason: 'Target URL is required.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Target URL must be a valid URL (e.g. https://example.com/webhook).' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only http:// and https:// URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs with embedded credentials are not allowed.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    return { valid: false, reason: 'Target URL must include a valid hostname.' };
  }

  if (allowLocal && isLoopbackHost(hostname)) {
    return { valid: true, url: parsed.toString() };
  }

  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    return {
      valid: false,
      reason: 'Local and internal hostnames are blocked for safety. Use a public HTTPS endpoint or enable ALLOW_LOCAL_REPLAY in local dev.',
    };
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 && isPrivateIPv4(hostname)) {
    return {
      valid: false,
      reason: 'Private, loopback, and cloud metadata IPv4 addresses are blocked for safety.',
    };
  }

  if (ipVersion === 6 && isPrivateIPv6(hostname)) {
    return {
      valid: false,
      reason: 'Private, loopback, and link-local IPv6 addresses are blocked for safety.',
    };
  }

  return { valid: true, url: parsed.toString() };
}
