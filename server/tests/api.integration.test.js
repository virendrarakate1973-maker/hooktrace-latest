import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Bucket } from '../src/models/Bucket.js';
import { WebhookEvent } from '../src/models/WebhookEvent.js';
import { ReplayAttempt } from '../src/models/ReplayAttempt.js';

const TEST_MONGO_URI = process.env.TEST_MONGO_URI;

describe('HookTrace API integration', { skip: !TEST_MONGO_URI ? 'Set TEST_MONGO_URI to run MongoDB integration tests' : false }, () => {
  let server;
  let baseUrl;
  let createdBucket;
  let capturedEventId;

  before(async () => {
    process.env.NODE_ENV = 'test';
    await connectDatabase(TEST_MONGO_URI);
    await Promise.all([
      Bucket.deleteMany({}),
      WebhookEvent.deleteMany({}),
      ReplayAttempt.deleteMany({}),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server?.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        Bucket.deleteMany({}),
        WebhookEvent.deleteMany({}),
        ReplayAttempt.deleteMany({}),
      ]);
      await disconnectDatabase();
    }
  });

  it('reports healthy API and database status', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.database, 'connected');
  });

  it('rejects invalid bucket creation payloads with 400', async () => {
    const res = await fetch(`${baseUrl}/api/buckets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'x', targetUrl: 'invalid' }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.ok(Array.isArray(body.errors));
  });

  it('creates a bucket, captures a webhook, and retrieves it with filters', async () => {
    const createRes = await fetch(`${baseUrl}/api/buckets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Test Bucket',
        description: 'Automated test endpoint',
      }),
    });
    const createJson = await createRes.json();
    assert.equal(createRes.status, 201);
    createdBucket = createJson.data;

    const hookRes = await fetch(`${baseUrl}/api/hooks/${createdBucket.slug}/orders?env=ci`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Test-Header': 'hooktrace',
      },
      body: JSON.stringify({ event: 'order.created', orderId: 42 }),
    });
    const hookJson = await hookRes.json();
    assert.equal(hookRes.status, 201);
    capturedEventId = hookJson.data.eventId;

    const listRes = await fetch(
      `${baseUrl}/api/buckets/${createdBucket._id}/events?method=POST&search=order.created`
    );
    const listJson = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.equal(listJson.data.length, 1);
    assert.equal(listJson.data[0].headers['x-test-header'], 'hooktrace');
    assert.equal(listJson.data[0].query.env, 'ci');
  });

  it('returns 400 for malformed ObjectId and 404 for unknown bucket', async () => {
    const badRes = await fetch(`${baseUrl}/api/buckets/not-an-id`);
    assert.equal(badRes.status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missRes = await fetch(`${baseUrl}/api/buckets/${missingId}`);
    assert.equal(missRes.status, 404);
  });

  it('blocks SSRF-prone localhost replay URLs when ALLOW_LOCAL_REPLAY is false', async () => {
    const res = await fetch(`${baseUrl}/api/events/${capturedEventId}/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl: 'http://169.254.169.254/latest/meta-data/' }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  it('returns 409 Conflict when capturing into a paused bucket', async () => {
    await fetch(`${baseUrl}/api/buckets/${createdBucket._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false }),
    });

    const res = await fetch(`${baseUrl}/api/hooks/${createdBucket.slug}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ping: true }),
    });
    assert.equal(res.status, 409);
  });

  it('deletes the bucket and cascades cleanup of captured events', async () => {
    const res = await fetch(`${baseUrl}/api/buckets/${createdBucket._id}`, {
      method: 'DELETE',
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.data.deletedEvents, 1);
  });
});
