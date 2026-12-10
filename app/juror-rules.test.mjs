import assert from 'node:assert/strict';
import test from 'node:test';
import { ballotSeconds, takeLength } from './juror-rules.mts';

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
