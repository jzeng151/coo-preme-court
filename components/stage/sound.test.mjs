import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

// The app bundles TypeScript as ESM, but package.json uses CommonJS.
const source = await readFile(new URL('./sound.ts', import.meta.url), 'utf8');
const { StageSound } = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(source))}`);

test('projector cycles gasps and boos independently and reuses decoded takes', async (t) => {
  const heard = [], fetched = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    fetched.push(url);
    return { ok: true, arrayBuffer: async () => url };
  });
  globalThis.AudioContext = class {
    async resume() {}
    async close() {}
    async decodeAudioData(url) { return url; }
    createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
    createBufferSource() { return { connect: node => node, start() { heard.push(this.buffer); } }; }
  };
  t.after(() => delete globalThis.AudioContext);

  const sound = new StageSound();
  sound.start();
  t.after(() => sound.close());
  const cues = ['gasp', 'boo', 'gasp', 'gasp', 'boo', 'boo', 'gasp'];
  for (const cue of cues) {
    sound.play(cue);
    await new Promise(setImmediate);
  }
  assert.deepEqual(heard.slice(2), ['gasp', 'boo', 'gasp-2', 'gasp-3', 'boo-4', 'boo', 'gasp'].map(take => `/audio/${take}.mp3`));
  assert.equal(new Set(fetched).size, fetched.length, 'a cached take should not be fetched twice');
});
