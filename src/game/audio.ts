// Real recorded military & battlefield sound engine (Web Audio AudioBuffer playback)
// All clips stored locally in /public/audio/*.mp3 for instant, zero-latency, CORS-free playback

const SOUND_URLS = {
  rifle: '/audio/rifle.mp3',
  carbine: '/audio/carbine.mp3',
  sniper: '/audio/sniper.mp3',
  smg: '/audio/smg.mp3',
  grenade_exp: '/audio/grenade_exp.mp3',
  ricochet: '/audio/ricochet.mp3',
  click: '/audio/click.mp3',
  radio_squelch: '/audio/radio_squelch.mp3',
  radio_comms: '/audio/radio_comms.mp3',
  alert: '/audio/alert.mp3',
  helicopter: '/audio/helicopter.mp3',
  cannon: '/audio/cannon.mp3',
  cannon2: '/audio/cannon2.mp3',
  rocket_launch: '/audio/rocket_launch.mp3',
  explosion: '/audio/explosion.mp3',
  tank_move: '/audio/tank_move.mp3',
  jet_flyby: '/audio/jet_flyby.mp3',
  heavy_cannon: '/audio/heavy_cannon.mp3',
  heavy_exp: '/audio/heavy_exp.mp3',
  shell_whistle: '/audio/shell_whistle.mp3',
} as const;

type SoundKey = keyof typeof SOUND_URLS;

class TacticalAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buffers = new Map<SoundKey, AudioBuffer>();
  private loading = new Map<SoundKey, Promise<AudioBuffer | null>>();
  private lastPlayed = new Map<string, number>();
  private muted = false;
  private preloadStarted = false;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async fetchBuffer(key: SoundKey): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(key);
    if (existing) return existing;
    const inflight = this.loading.get(key);
    if (inflight) return inflight;

    const ctx = this.ensureCtx();
    if (!ctx) return null;

    const p = fetch(SOUND_URLS[key])
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) this.buffers.set(key, buf);
        return buf;
      })
      .catch(() => null);

    this.loading.set(key, p);
    return p;
  }

  public preload(): void {
    if (this.preloadStarted || typeof window === 'undefined') return;
    this.preloadStarted = true;
    // Unlock audio context smoothly on first user interaction
    const unlock = () => {
      const ctx = this.ensureCtx();
      if (ctx) {
        (Object.keys(SOUND_URLS) as SoundKey[]).forEach((k) => {
          void this.fetchBuffer(k);
        });
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private playBuffer(
    key: SoundKey,
    opts?: {
      volume?: number;
      rate?: number;
      rateJitter?: number;
      delay?: number;
      minGapMs?: number;
    }
  ): void {
    if (this.muted) return;
    const nowMs = performance.now();
    const minGap = opts?.minGapMs ?? 0;
    if (minGap > 0) {
      const prev = this.lastPlayed.get(key) ?? 0;
      if (nowMs - prev < minGap) return;
      this.lastPlayed.set(key, nowMs);
    }

    const ctx = this.ensureCtx();
    if (!ctx || !this.masterGain) return;

    const fire = (buf: AudioBuffer) => {
      if (this.muted || !this.masterGain) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const jitter = opts?.rateJitter ?? 0.05;
      const rate = (opts?.rate ?? 1) + (Math.random() * 2 - 1) * jitter;
      src.playbackRate.value = Math.max(0.55, Math.min(1.6, rate));

      const g = ctx.createGain();
      g.gain.value = opts?.volume ?? 0.7;

      src.connect(g);
      g.connect(this.masterGain);
      const startAt = ctx.currentTime + (opts?.delay ?? 0);
      src.start(startAt);
    };

    const cached = this.buffers.get(key);
    if (cached) {
      fire(cached);
    } else {
      void this.fetchBuffer(key).then((buf) => {
        if (buf) fire(buf);
      });
    }
  }

  private pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
    }
    return this.muted;
  }

  public playClick(): void {
    this.playBuffer('click', { volume: 0.32, rate: 1.08, rateJitter: 0.06, minGapMs: 35 });
  }

  // Real military radio static squelch + faint tactical comms
  public playRadioSquelch(): void {
    this.playBuffer('radio_squelch', { volume: 0.5, rateJitter: 0.04, minGapMs: 120 });
    if (Math.random() < 0.55) {
      this.playBuffer('radio_comms', { volume: 0.24, delay: 0.06, rateJitter: 0.03, minGapMs: 900 });
    }
  }

  // Real heavy tank tread & diesel armored movement
  public playMove(): void {
    this.playBuffer('tank_move', { volume: 0.58, rateJitter: 0.05, minGapMs: 220 });
  }

  // Real assault rifle / carbine / SMG rapid burst + occasional ricochet
  public playRifleBurst(): void {
    const main = this.pick(['rifle', 'carbine', 'smg'] as const);
    const shots = main === 'smg' ? 4 : 3;
    for (let i = 0; i < shots; i++) {
      this.playBuffer(main, {
        volume: 0.42 - i * 0.04,
        delay: i * (main === 'smg' ? 0.075 : 0.095),
        rateJitter: 0.07,
        minGapMs: i === 0 ? 110 : 0,
      });
    }
    if (Math.random() < 0.25) {
      this.playBuffer('ricochet', { volume: 0.22, delay: 0.18, rateJitter: 0.12, minGapMs: 400 });
    }
  }

  // Real heavy tank main gun cannon blast
  public playTankCannon(): void {
    const clip = this.pick(['heavy_cannon', 'cannon', 'cannon2'] as const);
    this.playBuffer(clip, { volume: 0.85, rateJitter: 0.05, minGapMs: 140 });
  }

  // Real battlefield explosion (layered grenade/artillery/heavy blast)
  public playExplosion(): void {
    const clip = this.pick(['heavy_exp', 'explosion', 'grenade_exp'] as const);
    this.playBuffer(clip, { volume: clip === 'grenade_exp' ? 0.72 : 0.9, rateJitter: 0.06, minGapMs: 120 });
  }

  // Real rocket / missile launch whoosh
  public playMissileLaunch(): void {
    this.playBuffer('rocket_launch', { volume: 0.76, rateJitter: 0.05, minGapMs: 180 });
  }

  // Real jet turbine flyby
  public playJetFlyby(): void {
    this.playBuffer('jet_flyby', { volume: 0.72, rateJitter: 0.04, minGapMs: 350 });
  }

  // Real helicopter rotor thump
  public playHelicopter(): void {
    this.playBuffer('helicopter', { volume: 0.56, rateJitter: 0.04, minGapMs: 500 });
  }

  // Real incoming artillery shell whistle
  public playShellWhistle(): void {
    this.playBuffer('shell_whistle', { volume: 0.48, rateJitter: 0.05, minGapMs: 350 });
  }

  public playStrikeForWeapon(category?: string): void {
    if (category === 'infantry' || category === 'sof') {
      this.playRifleBurst();
      if (Math.random() < 0.3) {
        this.playBuffer('sniper', { volume: 0.55, delay: 0.14, rateJitter: 0.05, minGapMs: 300 });
      }
    } else if (category === 'armor' || category === 'ifv') {
      this.playTankCannon();
      window.setTimeout(() => this.playExplosion(), 240);
    } else if (category === 'artillery' || category === 'mlrs') {
      this.playBuffer('cannon', { volume: 0.8, rateJitter: 0.05, minGapMs: 140 });
      window.setTimeout(() => this.playShellWhistle(), 180);
      window.setTimeout(() => this.playBuffer('heavy_exp', { volume: 0.92, rateJitter: 0.05 }), 620);
    } else if (category === 'missile' || category === 'drone') {
      this.playMissileLaunch();
      window.setTimeout(() => this.playBuffer('heavy_exp', { volume: 0.9, rateJitter: 0.05 }), 380);
    } else if (category === 'air') {
      this.playJetFlyby();
      window.setTimeout(() => this.playBuffer('heavy_exp', { volume: 0.94, rateJitter: 0.05 }), 520);
    } else if (category === 'helicopter') {
      this.playHelicopter();
      window.setTimeout(() => this.playRifleBurst(), 180);
      window.setTimeout(() => this.playExplosion(), 420);
    } else {
      this.playExplosion();
    }
  }

  public playStrike(): void {
    this.playTankCannon();
    window.setTimeout(() => this.playExplosion(), 260);
  }

  public playTurnAdvance(): void {
    this.playBuffer('radio_squelch', { volume: 0.45, minGapMs: 200 });
    this.playBuffer('radio_comms', { volume: 0.28, delay: 0.08, minGapMs: 500 });
  }

  public playAlert(): void {
    this.playBuffer('alert', { volume: 0.52, minGapMs: 300 });
  }

  public playVictory(): void {
    this.playBuffer('radio_squelch', { volume: 0.42, minGapMs: 200 });
    this.playBuffer('radio_comms', { volume: 0.36, delay: 0.12, minGapMs: 400 });
  }
}

export const tacticalAudio = new TacticalAudio();
