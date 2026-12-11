import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judgePose, selectCase, secondsLeft, verdictSounds } from './model.mjs';

const ruled = { id: 1, status: 'ruled', ruled_at: '2026-01-01T00:00:00Z' };
const now = Date.parse(ruled.ruled_at);
test('the judge listens before ruling and only known rulings get a reaction', () => {
  assert.equal(judgePose(null), 'neutral');
  assert.equal(judgePose({status:'on_trial', verdict:'GUILTY'}), 'listening');
  assert.equal(judgePose({status:'deliberating'}), 'skeptical');
  for (const [verdict,pose] of [['GUILTY','guilty'],['ACQUITTED','not_guilty'],['MISTRIAL','shocked'],['CONTEMPT OF COURT','angry'],['not_guilty','neutral'],[null,'neutral']]) {
    assert.equal(judgePose({status:'ruled', verdict}), pose);
  }
});
test('show a ruling for exactly ten seconds, never ahead of the current trial', () => {
  const trial = { id: 2, status: 'on_trial' };
  assert.equal(selectCase(null, [ruled], now + 9999), ruled);
  assert.equal(selectCase(null, [ruled], now + 10000), null);
  assert.equal(selectCase(ruled, [ruled], now + 10000), null);
  assert.equal(selectCase(trial, [ruled], now), trial);
});
test('last five seconds use the server deadline and stop at zero', () => {
  assert.equal(secondsLeft(ruled.ruled_at, now - 4900), 5);
  assert.equal(secondsLeft(ruled.ruled_at, now + 10), 0);
  assert.equal(secondsLeft(null, now), null);
});
test('verdict cues distinguish overrules, contempt, and mistrials', () => {
  assert.deepEqual(verdictSounds('ACQUITTED', 6, 2), ['gavel', 'gasp', 'cheer']);
  assert.deepEqual(verdictSounds('GUILTY', 6, 2), ['gavel', 'boo']);
  assert.deepEqual(verdictSounds('CONTEMPT OF COURT', 1, 1), ['gavel', 'gasp']);
  assert.deepEqual(verdictSounds('MISTRIAL', 1, 1), ['gavel']);
});
