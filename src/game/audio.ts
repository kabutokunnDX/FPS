const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

const AUDIO_MANIFEST: Record<string, string> = {
  shot_0: '/assets/audio/shot_pistol.mp3',
  shot_1: '/assets/audio/shot_shotgun.mp3',
  shot_2: '/assets/audio/shot_chaingun.mp3',
  shot_3: '/assets/audio/shot_ak47.mp3',
  shot_4: '/assets/audio/shot_smg.mp3',
  shot_5: '/assets/audio/shot_sniper.mp3',
  shot_6: '/assets/audio/shot_rocket.mp3',
  explosion: '/assets/audio/explosion.mp3',
  door: '/assets/audio/door.mp3',
  footstep_0: '/assets/audio/footstep_0.mp3',
  footstep_1: '/assets/audio/footstep_1.mp3',
  footstep_2: '/assets/audio/footstep_2.mp3',
  footstep_3: '/assets/audio/footstep_3.mp3',
  footstep_4: '/assets/audio/footstep_4.mp3',
  footstep_5: '/assets/audio/footstep_5.mp3',
};

export class GameAudio {
  private ac: AudioContext | null = null;
  private out: GainNode | null = null;
  private nb: AudioBuffer | null = null;
  private rawBuffers = new Map<string, ArrayBuffer>();
  private buffers = new Map<string, AudioBuffer>();
  private loadingStarted = false;
  private decodingKeys = new Set<string>();
  private lastFootstepIdx = -1;
  private stepIdx = 0;
  private bgmTimer: number | null = null;
  private muted = false;
  private bgmVol = 0.8;
  private sfxVol = 1.0;
  private bgmActive = false;
  private getPlayerPos: () => { x: number; z: number; a: number };
  private isPlaying: () => boolean;

  constructor(
    getPlayerPos: () => { x: number; z: number; a: number },
    isPlaying: () => boolean
  ) {
    this.getPlayerPos = getPlayerPos;
    this.isPlaying = isPlaying;
    this.preloadRawAssets();
  }

  setVolumes(bgm: number, sfx: number) {
    this.bgmVol = clamp(bgm, 0, 1);
    this.sfxVol = clamp(sfx, 0, 1);
  }

  private preloadRawAssets() {
    if (this.loadingStarted || typeof fetch === 'undefined') return;
    this.loadingStarted = true;

    for (const [key, url] of Object.entries(AUDIO_MANIFEST)) {
      void fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => {
          if (!arr) return;
          this.rawBuffers.set(key, arr);
          if (this.ac) {
            this.decodeKey(key);
          }
        })
        .catch(() => {});
    }
  }

  private decodeKey(key: string) {
    if (!this.ac || this.buffers.has(key) || this.decodingKeys.has(key)) return;
    const raw = this.rawBuffers.get(key);
    if (!raw) return;

    this.decodingKeys.add(key);
    const copy = raw.slice(0);
    this.ac
      .decodeAudioData(copy)
      .then((decoded) => {
        if (this.ac) {
          this.buffers.set(key, decoded);
        }
      })
      .catch(() => {})
      .finally(() => {
        this.decodingKeys.delete(key);
      });
  }

  private decodeAllReady() {
    for (const key of this.rawBuffers.keys()) {
      this.decodeKey(key);
    }
  }

  private kickHardwareUnlock() {
    if (!this.ac) return;
    if (this.ac.state === 'suspended') {
      void this.ac.resume().catch(() => {});
    }
    try {
      const buf = this.ac.createBuffer(1, 1, this.ac.sampleRate);
      const src = this.ac.createBufferSource();
      src.buffer = buf;
      src.connect(this.ac.destination);
      src.start(0);
    } catch {}
  }

  init() {
    if (this.ac) {
      this.kickHardwareUnlock();
      this.decodeAllReady();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ac = new AudioCtx();
    this.out = this.ac.createGain();
    this.out.gain.value = this.muted ? 0 : 0.85;

    const dl = this.ac.createDelay();
    const fb = this.ac.createGain();
    const wt = this.ac.createGain();
    dl.delayTime.value = 0.22;
    fb.gain.value = 0.3;
    wt.gain.value = 0.22;

    this.out.connect(this.ac.destination);
    this.out.connect(dl);
    dl.connect(fb);
    fb.connect(dl);
    dl.connect(wt);
    wt.connect(this.ac.destination);

    this.nb = this.ac.createBuffer(1, this.ac.sampleRate, this.ac.sampleRate);
    const d = this.nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }

    this.kickHardwareUnlock();
    this.preloadRawAssets();
    this.decodeAllReady();

    this.bgmTimer = window.setInterval(() => {
      if (!this.isPlaying() || !this.ac || this.ac.state !== 'running' || this.bgmVol <= 0.001) {
        return;
      }
      this.bgmActive = true;
      try {
        const i = this.stepIdx++ % 32;
        const bassNotes = [41.2, 0, 41.2, 0, 0, 41.2, 0, 49, 0, 41.2, 0, 0, 55, 0, 49, 46.2];
        const b = bassNotes[i % 16];
        if (b) {
          this.tone('sawtooth', b * 2, b * 1.96, 0.22, 0.12);
          this.tone('square', b, b * 0.97, 0.2, 0.1);
        }
        if (i % 4 === 0) this.tone('sine', 130, 38, 0.25, 0.5);
        if (i % 8 === 4) this.noise(0.15, 3000, 500, 0.18);
        if (i % 2) this.noise(0.04, 9000, 6000, 0.05, undefined, undefined, 0, 'highpass');
        if (i === 0) {
          this.tone('triangle', 82.4, 82, 3.6, 0.05);
          this.tone('triangle', 98, 98, 3.6, 0.04);
          this.tone('triangle', 123.5, 123, 3.6, 0.03);
        }
      } finally {
        this.bgmActive = false;
      }
    }, 125);
  }

  unlock() {
    if (!this.ac) {
      this.init();
      return;
    }
    this.kickHardwareUnlock();
    this.decodeAllReady();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (!muted) {
      this.unlock();
    }
    if (this.out) {
      this.out.gain.value = muted ? 0 : 0.85;
    }
  }

  isMuted() {
    return this.muted;
  }

  private spatial(x?: number, z?: number): [number, number] {
    if (x === undefined || z === undefined) return [1, 0];
    const p = this.getPlayerPos();
    const dx = x - p.x;
    const dz = z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    const k = 1 / (1 + d * 0.22);
    const pan = clamp((-Math.sin(p.a) * dx + Math.cos(p.a) * dz) / d, -1, 1);
    return [Number.isFinite(k) ? k : 1, Number.isFinite(pan) ? pan : 0];
  }

  private wire(node: AudioNode, gain: GainNode, pan: number) {
    if (!this.ac || !this.out) return;
    if (this.ac.createStereoPanner) {
      const s = this.ac.createStereoPanner();
      s.pan.value = Number.isFinite(pan) ? pan : 0;
      node.connect(gain);
      gain.connect(s);
      s.connect(this.out);
    } else {
      node.connect(gain);
      gain.connect(this.out);
    }
  }

  private playSample(
    key: string,
    v = 0.85,
    rate = 1,
    x?: number,
    z?: number,
    pitchJitter = 0.04
  ): boolean {
    if (!this.ac || !this.out) return false;
    const buf = this.buffers.get(key);
    if (!buf) {
      this.decodeKey(key);
      return false;
    }
    const vol = this.sfxVol;
    if (vol <= 0.001) return true;

    if (this.ac.state === 'suspended') {
      void this.ac.resume().catch(() => {});
    }

    const [k, pan] = this.spatial(x, z);
    const src = this.ac.createBufferSource();
    src.buffer = buf;
    const jitter = pitchJitter > 0 ? 1 + (Math.random() - 0.5) * pitchJitter * 2 : 1;
    src.playbackRate.value = clamp(rate * jitter, 0.5, 2.0);

    const g = this.ac.createGain();
    g.gain.value = clamp(v * k * vol, 0.001, 1.4);

    this.wire(src, g, pan);
    src.start(0);
    return true;
  }

  private tone(
    type: OscillatorType,
    a: number,
    b: number,
    d: number,
    v = 0.3,
    x?: number,
    z?: number,
    t0 = 0
  ) {
    if (!this.ac) return;
    const mult = this.bgmActive ? this.bgmVol : this.sfxVol;
    if (mult <= 0.001) return;
    if (this.ac.state === 'suspended') {
      void this.ac.resume().catch(() => {});
    }
    const [k, pan] = this.spatial(x, z);
    const t = this.ac.currentTime + t0;
    const o = this.ac.createOscillator();
    const q = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, a), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + d);
    q.gain.setValueAtTime(Math.max(0.001, v * k * mult), t);
    q.gain.exponentialRampToValueAtTime(0.001, t + d);
    this.wire(o, q, pan);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private noise(
    d: number,
    a: number,
    b: number,
    v = 0.5,
    x?: number,
    z?: number,
    t0 = 0,
    ft: BiquadFilterType = 'lowpass'
  ) {
    if (!this.ac || !this.nb) return;
    const mult = this.bgmActive ? this.bgmVol : this.sfxVol;
    if (mult <= 0.001) return;
    if (this.ac.state === 'suspended') {
      void this.ac.resume().catch(() => {});
    }
    const [k, pan] = this.spatial(x, z);
    const t = this.ac.currentTime + t0;
    const s = this.ac.createBufferSource();
    const f = this.ac.createBiquadFilter();
    const q = this.ac.createGain();
    s.buffer = this.nb;
    f.type = ft;
    f.frequency.setValueAtTime(Math.max(20, a), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + d);
    q.gain.setValueAtTime(Math.max(0.001, v * k * mult), t);
    q.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f);
    this.wire(f, q, pan);
    s.start(t);
    s.stop(t + d + 0.05);
  }

  shot(w: number) {
    const gains = [0.78, 0.96, 0.72, 0.82, 0.72, 1.0, 0.9];
    const rates = [1.0, 0.98, 0.96, 1.0, 1.06, 0.94, 0.88];
    const played = this.playSample(
      `shot_${w}`,
      gains[w] ?? 0.8,
      rates[w] ?? 1.0,
      undefined,
      undefined,
      w === 2 || w === 4 ? 0.06 : 0.035
    );

    if (played) {
      if (w === 1) {
        this.tone('square', 300, 120, 0.06, 0.1, undefined, undefined, 0.27);
        this.tone('square', 200, 300, 0.05, 0.1, undefined, undefined, 0.42);
      } else if (w === 6) {
        this.tone('sine', 105, 38, 0.32, 0.35);
      }
      return;
    }

    if (w >= 3) {
      if (w === 3) {
        this.noise(0.22, 3800, 250, 0.7);
        this.tone('sawtooth', 160, 50, 0.12, 0.45);
      } else if (w === 4) {
        this.noise(0.12, 5000, 400, 0.5);
        this.tone('square', 300, 90, 0.07, 0.3);
      } else if (w === 5) {
        this.noise(0.9, 2500, 60, 1);
        this.tone('sine', 90, 25, 0.6, 0.9);
        this.tone('square', 700, 200, 0.05, 0.2, undefined, undefined, 0.5);
      } else {
        this.noise(0.5, 1500, 100, 0.8);
        this.tone('sawtooth', 110, 40, 0.5, 0.6);
      }
      return;
    }
    if (w === 1) {
      this.noise(0.7, 3000, 120, 0.9);
      this.tone('sine', 140, 30, 0.45, 0.8);
      this.tone('square', 300, 120, 0.08, 0.15, undefined, undefined, 0.25);
      this.tone('square', 200, 300, 0.07, 0.15, undefined, undefined, 0.4);
    } else if (w === 2) {
      this.noise(0.18, 4000, 300, 0.55);
      this.tone('sine', 180, 60, 0.12, 0.5);
    } else {
      this.noise(0.25, 3500, 200, 0.6);
      this.tone('sine', 200, 50, 0.15, 0.6);
    }
  }

  jump() {
    this.tone('sine', 260, 520, 0.1, 0.14);
  }

  boom() {
    if (this.playSample('explosion', 1.0, 0.92, undefined, undefined, 0.06)) {
      this.tone('sine', 75, 18, 0.75, 0.55);
      return;
    }
    this.noise(1, 1400, 40, 1);
    this.tone('sine', 80, 18, 0.9, 1);
  }

  pad() {
    this.tone('square', 200, 900, 0.25, 0.3);
  }

  click() {
    this.tone('square', 900, 500, 0.04, 0.15);
  }

  coin() {
    this.tone('triangle', 1300, 1900, 0.1, 0.22);
    this.tone('triangle', 1900, 2600, 0.12, 0.2, undefined, undefined, 0.07);
  }

  enemyGun(x: number, z: number) {
    if (this.playSample('shot_3', 0.48, 0.88, x, z, 0.08)) {
      return;
    }
    this.noise(0.12, 4500, 500, 0.35, x, z);
    this.tone('square', 260, 90, 0.08, 0.12, x, z);
  }

  hit(x: number, z: number) {
    this.tone('sawtooth', 220, 70, 0.14, 0.25, x, z);
    this.noise(0.1, 900, 200, 0.3, x, z);
  }

  die(x: number, z: number) {
    this.tone('sawtooth', 170, 28, 0.9, 0.4, x, z);
    this.noise(0.6, 900, 60, 0.4, x, z);
  }

  grow(x: number, z: number) {
    this.tone('sawtooth', 95, 55, 0.6, 0.3, x, z);
    this.tone('square', 60, 45, 0.6, 0.2, x, z);
  }

  hurt() {
    this.tone('square', 120, 40, 0.3, 0.45);
    this.noise(0.2, 600, 100, 0.4);
  }

  pickup() {
    this.tone('triangle', 500, 1000, 0.15, 0.25);
    this.tone('triangle', 750, 1500, 0.15, 0.2, undefined, undefined, 0.1);
  }

  key() {
    [600, 800, 1000, 1300].forEach((f, i) =>
      this.tone('square', f, f, 0.1, 0.15, undefined, undefined, i * 0.08)
    );
  }

  door() {
    if (this.playSample('door', 0.72, 0.85, undefined, undefined, 0.04)) {
      this.tone('sawtooth', 68, 38, 0.55, 0.22);
      return;
    }
    this.noise(0.6, 800, 80, 0.4);
    this.tone('sawtooth', 70, 40, 0.6, 0.25);
  }

  step() {
    let idx = Math.floor(Math.random() * 6);
    if (idx === this.lastFootstepIdx) {
      idx = (idx + 1) % 6;
    }
    this.lastFootstepIdx = idx;
    if (this.playSample(`footstep_${idx}`, 0.55, 0.98, undefined, undefined, 0.08)) {
      return;
    }
    this.noise(0.09, 500, 90, 0.22);
  }

  heartbeat() {
    this.tone('sine', 60, 30, 0.15, 0.5);
    this.tone('sine', 55, 28, 0.15, 0.4, undefined, undefined, 0.18);
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone('triangle', f, f, 0.3, 0.3, undefined, undefined, i * 0.18)
    );
  }

  lose() {
    this.tone('sawtooth', 200, 30, 1.6, 0.4);
  }

  dispose() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.buffers.clear();
    this.rawBuffers.clear();
    if (this.ac) {
      void this.ac.close();
      this.ac = null;
    }
  }
}
