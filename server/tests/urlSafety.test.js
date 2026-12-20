import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateReplayUrl } from '../src/utils/urlSafety.js';

describe('validateReplayUrl', () => {
  it('accepts valid public HTTPS and HTTP URLs', () => {
    const httpsRes = validateReplayUrl('https://httpbin.org/post');
    assert.equal(httpsRes.valid, true);
    assert.equal(httpsRes.url, 'https://httpbin.org/post');

    const httpRes = validateReplayUrl('http://example.com/webhooks?source=test');
    assert.equal(httpRes.valid, true);
  });

  it('rejects missing or malformed URLs', () => {
    assert.equal(validateReplayUrl('').valid, false);
    assert.equal(validateReplayUrl('not-a-url').valid, false);
    assert.equal(validateReplayUrl(null).valid, false);
  });

  it('rejects non-HTTP(S) schemes and embedded credentials', () => {
    assert.equal(validateReplayUrl('file:///etc/passwd').valid, false);
    assert.equal(validateReplayUrl('ftp://example.com/file').valid, false);
    assert.equal(validateReplayUrl('javascript:alert(1)').valid, false);
    assert.equal(validateReplayUrl('https://admin:secret@example.com/hook').valid, false);
  });

  it('blocks localhost, private IPv4, link-local metadata, and IPv6 loopback by default', () => {
    const blocked = [
      'http://localhost:3000/hook',
      'http://sub.localhost/hook',
      'http://127.0.0.1:5000/hook',
      'http://10.0.0.5/internal',
      'http://172.16.10.2/internal',
      'http://192.168.1.10/admin',
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://[::1]:4000/hook',
      'http://[0:0:0:0:0:0:0:1]:4000/hook',
      'http://[::ffff:127.0.0.1]/hook',
      'http://[::ffff:7f00:1]/hook',
      'http://[::ffff:169.254.169.254]/latest/meta-data/',
      'http://[::ffff:10.0.0.5]/internal',
      'http://[64:ff9b::a00:1]/internal',
      'http://[64:ff9b::169.254.169.254]/latest/meta-data/',
      'http://[2002:7f00:0001::]/hook',
      'http://[::127.0.0.1]/hook',
      'http://[::a00:1]/internal',
    ];

    for (const url of blocked) {
      const result = validateReplayUrl(url);
      assert.equal(result.valid, false, `Expected ${url} to be blocked`);
    }
  });

  it('allows loopback hosts when allowLocal is explicitly enabled for local dev', () => {
    assert.equal(
      validateReplayUrl('http://localhost:4000/webhook', { allowLocal: true }).valid,
      true
    );
    assert.equal(
      validateReplayUrl('http://127.0.0.1:8080/webhook', { allowLocal: true }).valid,
      true
    );
    // Private non-loopback metadata IP must STILL be blocked even when allowLocal is true
    assert.equal(
      validateReplayUrl('http://169.254.169.254/latest/meta-data/', { allowLocal: true }).valid,
      false
    );
  });
});
