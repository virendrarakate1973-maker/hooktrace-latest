import crypto from 'node:crypto';

/**
 * Generates a URL-safe, human-friendly unique slug from a bucket name.
 * Example: "Payment Tests" -> "payment-tests-a9f3k2"
 */
export function generateBucketSlug(name = 'hook') {
  const base = String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'hook';

  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}
