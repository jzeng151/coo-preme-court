type Clip = 'bgm'|'all-rise'|'gavel'|'flutter'|'gasp'|'cheer'|'boo'|'coo'|'splat'|'order';
const takes = { gasp: ['gasp', 'gasp-2', 'gasp-3'], boo: ['boo', 'boo-4'] } as const;

/** One projector-owned mixer. A missing optional clip never interrupts the trial. */
export class StageSound {
  private context: AudioContext | null = null;
  private buffers = new Map<string,Promise<AudioBuffer | null>>();
  private nextTake = { gasp: 0, boo: 0 };
  private output: GainNode | null = null;
  private requests = new AbortController();

  start() {
    if (this.context) return;
    try {
      const ctx = this.context = new AudioContext();
      this.output = ctx.createGain();
      this.output.connect(ctx.destination);
      void ctx.resume().catch(() => {});
      this.play('bgm'); this.play('all-rise');
    } catch { /* Audio is optional. */ }
  }
  mute(muted: boolean) { if (this.output) this.output.gain.value = muted ? 0 : 1; }
  play(name: Clip) {
    const ctx = this.context;
    if (!ctx) return;
    let take: string = name;
    if (name === 'gasp' || name === 'boo') {
      const index = this.nextTake[name];
      take = takes[name][index];
      this.nextTake[name] = (index + 1) % takes[name].length;
    }
    let buffer = this.buffers.get(take);
    if (!buffer) {
      buffer = fetch(`/audio/${take}.mp3`, {signal:this.requests.signal}).then(async r =>
        r.ok ? ctx.decodeAudioData(await r.arrayBuffer()) : null).catch(() => null);
      this.buffers.set(take,buffer);
    }
    void buffer.then(data => {
      if (!data || ctx.state === 'closed' || !this.output) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = data; source.loop = name === 'bgm';
      gain.gain.value = source.loop ? 0.25 : 0.65;
      source.connect(gain).connect(this.output); source.start();
      source.onended = () => { source.disconnect(); gain.disconnect(); };
    }).catch(() => {});
  }
  tone(hz: 660 | 880) {
    const ctx = this.context;
    if (ctx?.state !== 'running' || !this.output) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'square'; osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.032, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime + 0.04);
    osc.connect(gain).connect(this.output); osc.start(); osc.stop(ctx.currentTime + 0.04);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }
  close() {
    this.requests.abort(); this.output?.disconnect(); this.output = null;
    void this.context?.close().catch(() => {}); this.context = null;
  }
}
