import assert from 'node:assert/strict';
import test from 'node:test';
import * as rules from './juror-rules.mjs';
const { ballotSeconds, takeLength } = rules;

test('only display raster evidence from the author’s own storage folder', () => {
  const id = '33333333-3333-4333-8333-333333333333';
  const path = `${id}/1670000000.jpg`;
  assert.equal(rules.safeEvidencePath(id, path), path);
  for (const bad of [null, 'https://example.com/photo.jpg', `${id}/x.svg`, `${id}/../a.jpg`, `${id}/%2e.jpg`, `other/file.png`]) {
    assert.equal(rules.safeEvidencePath(id, bad), null);
  }
});

test('a ballot is open until its last millisecond, never after its deadline', () => {
  const end = '2025-01-01T00:00:00Z';
  assert.equal(ballotSeconds(end, Date.parse(end) - 1), 1);
  assert.equal(ballotSeconds(end, Date.parse(end)), 0);
  assert.equal(ballotSeconds(end, Date.parse(end) + 1), 0);
  assert.equal(ballotSeconds(null, 0), 0);
  assert.equal(ballotSeconds('invalid', 0), 0);
});

test('the take counter counts Unicode characters as Postgres does', () => {
  assert.equal(takeLength('🐦'.repeat(140)), 140);
  assert.equal(takeLength('coo 🐦'), 5);
});
