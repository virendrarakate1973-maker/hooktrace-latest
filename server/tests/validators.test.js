import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBucketSchema,
  updateBucketSchema,
  sampleEventSchema,
} from '../src/utils/validators.js';
import { generateBucketSlug } from '../src/utils/slug.js';

describe('validators', () => {
  it('accepts valid bucket payload and applies defaults', () => {
    const result = createBucketSchema.safeParse({ name: '  Stripe Payments  ' });
    assert.equal(result.success, true);
    assert.equal(result.data.name, 'Stripe Payments');
    assert.equal(result.data.description, '');
    assert.equal(result.data.targetUrl, '');
    assert.equal(result.data.isActive, true);
  });

  it('rejects too-short bucket names and invalid target URLs', () => {
    assert.equal(createBucketSchema.safeParse({ name: 'a' }).success, false);
    assert.equal(createBucketSchema.safeParse({ name: '   ' }).success, false);
    assert.equal(
      createBucketSchema.safeParse({ name: 'Valid', targetUrl: 'ftp://bad.url' }).success,
      false
    );
    assert.equal(
      createBucketSchema.safeParse({ name: 'Valid', targetUrl: 'not-a-url' }).success,
      false
    );
  });

  it('requires at least one field when updating a bucket', () => {
    assert.equal(updateBucketSchema.safeParse({}).success, false);
    assert.equal(updateBucketSchema.safeParse({ isActive: false }).success, true);
  });

  it('validates sample event presets', () => {
    assert.equal(sampleEventSchema.safeParse({}).data.preset, 'payment_succeeded');
    assert.equal(sampleEventSchema.safeParse({ preset: 'github_push' }).success, true);
    assert.equal(sampleEventSchema.safeParse({ preset: 'unknown' }).success, false);
  });
});

describe('generateBucketSlug', () => {
  it('creates lowercase URL-safe unique slugs', () => {
    const slugA = generateBucketSlug('Payment Gateway #1!');
    const slugB = generateBucketSlug('Payment Gateway #1!');

    assert.match(slugA, /^payment-gateway-1-[a-f0-9]{6}$/);
    assert.notEqual(slugA, slugB);
  });
});
