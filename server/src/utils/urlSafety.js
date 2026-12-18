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

function expandIPv6(ip) {
  const lower = ip.toLowerCase();
  const doubleColonIndex = lower.indexOf('::');
  let rawGroups;

  if (doubleColonIndex !== -1) {
    // Multiple '::' segments are invalid IPv6
    if (lower.indexOf('::', doubleColonIndex + 2) !== -1) return null;
    const left = lower.slice(0, doubleColonIndex).split(':').filter(Boolean);
    const right = lower.slice(doubleColonIndex + 2).split(':').filter(Boolean);
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return null;
    rawGroups = [...left, ...Array(missing).fill('0'), ...right];
  } else {
    rawGroups = lower.split(':');
    if (rawGroups.length !== 8) return null;
  }

  const groups = rawGroups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return groups.some((g) => Number.isNaN(g)) ? null : groups;
}

function extractMappedIPv4(ip) {
  const normalized = ip.toLowerCase();
  const lastColon = normalized.lastIndexOf(':');

  // Dotted-decimal IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (lastColon !== -1) {
    const tail = normalized.slice(lastColon + 1);
    if (net.isIPv4(tail)) {
      const prefix = normalized.slice(0, lastColon);
      const groups = expandIPv6(`${prefix}:0:0`);
      if (
        groups &&
        groups[0] === 0 &&
        groups[1] === 0 &&
        groups[2] === 0 &&
        groups[3] === 0 &&
        groups[4] === 0 &&
        groups[5] === 0xffff
      ) {
        return tail;
      }
      return null;
    }
  }

  // Hex IPv4-mapped IPv6 (e.g. ::ffff:7f00:1, as canonicalized by WHATWG URL)
  const groups = expandIPv6(normalized);
  if (
    groups &&
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    const hi = groups[6];
    const lo = groups[7];
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }

  return null;
}

function isLoopbackIPv6(ip) {
  const mappedV4 = extractMappedIPv4(ip);
  if (mappedV4) return isLoopbackIPv4(mappedV4);

  const groups = expandIPv6(ip);
  if (!groups) return false;
  return groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1;
}

function isPrivateIPv6(ip) {
  const mappedV4 = extractMappedIPv4(ip);
  if (mappedV4) {
    return isPrivateIPv4(mappedV4);
  }

  const groups = expandIPv6(ip);
  if (!groups) return true; // Fail closed on unexpected IPv6 syntax

  if (groups.every((g) => g === 0)) return true; // ::
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true; // ::1
  if ((groups[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((groups[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((groups[0] & 0xff00) === 0xff00) return true; // multicast ff00::/8
  return false;
}

function isLoopbackHost(hostname) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === 'localhost') return true;
  if (net.isIPv4(normalized) && isLoopbackIPv4(normalized)) return true;
  if (net.isIPv6(normalized) && isLoopbackIPv6(normalized)) return true;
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
