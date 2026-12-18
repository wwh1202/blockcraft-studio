/**
 * Synthesized Web Audio API sound effects for BlockCraft Studio
 * (Zero external audio files required; unlocks cleanly on user interaction)
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public playSlashOrFire(isFirearm: boolean, speed = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const durScale = Math.max(0.7, Math.min(2.2, 1 / Math.max(0.25, speed)));

    if (isFirearm) {
      // Crisp arcane railgun pulse + mechanical bolt click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.14 * durScale);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16 * durScale);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17 * durScale);

      // High crystal chime tail
      const chime = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(1280, now + 0.02);
      chime.frequency.exponentialRampToValueAtTime(640, now + 0.18 * durScale);
      chimeGain.gain.setValueAtTime(0.08, now + 0.02);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2 * durScale);
      chime.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      chime.start(now + 0.02);
      chime.stop(now + 0.21 * durScale);
    } else {
      // Crisp blade whoosh via filtered white noise + metallic ring
      const bufferSize = Math.floor(ctx.sampleRate * 0.18);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.16);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }
  }

  public playBowRelease(speed = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const drawDelay = 0.22 / Math.max(0.25, speed);

    // Subtle bowstring stretch creak
    const creak = ctx.createOscillator();
    const creakGain = ctx.createGain();
    creak.type = 'triangle';
    creak.frequency.setValueAtTime(190, now);
    creak.frequency.linearRampToValueAtTime(290, now + drawDelay);
    creakGain.gain.setValueAtTime(0.05, now);
    creakGain.gain.exponentialRampToValueAtTime(0.001, now + drawDelay + 0.02);
    creak.connect(creakGain);
    creakGain.connect(ctx.destination);
    creak.start(now);
    creak.stop(now + drawDelay + 0.03);

    // Crisp MC bowstring twang + arrow whoosh at release
    const twang = ctx.createOscillator();
    const twangGain = ctx.createGain();
    twang.type = 'triangle';
    twang.frequency.setValueAtTime(420, now + drawDelay);
    twang.frequency.exponentialRampToValueAtTime(145, now + drawDelay + 0.16);
    twangGain.gain.setValueAtTime(0.18, now + drawDelay);
    twangGain.gain.exponentialRampToValueAtTime(0.001, now + drawDelay + 0.18);
    twang.connect(twangGain);
    twangGain.connect(ctx.destination);
    twang.start(now + drawDelay);
    twang.stop(now + drawDelay + 0.19);
  }

  public playReloadOrCast(isFirearm: boolean, speed = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tScale = 1 / Math.max(0.25, speed);

    if (isFirearm) {
      // 3-step crisp mechanical chamber open -> energy cell snap -> lock
      const clicks = [0, 0.28 * tScale, 0.62 * tScale];
      const freqs = [340, 680, 520];
      clicks.forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 1 ? 'triangle' : 'square';
        osc.frequency.setValueAtTime(freqs[idx], now + offset);
        osc.frequency.exponentialRampToValueAtTime(freqs[idx] * 1.35, now + offset + 0.06);
        gain.gain.setValueAtTime(0.09, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.08);
      });
    } else {
      // Ascending arcane chime chord
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    }
  }

  public playHeavySlam(charged = false, speed = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const delay = 0.14 / Math.max(0.25, speed);

    // Sub-bass impact boom at slam strike
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(charged ? 150 : 120, now + delay);
    sub.frequency.exponentialRampToValueAtTime(34, now + delay + (charged ? 0.36 : 0.24));
    subGain.gain.setValueAtTime(charged ? 0.28 : 0.2, now + delay);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + delay + (charged ? 0.38 : 0.26));
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now + delay);
    sub.stop(now + delay + 0.4);

    if (charged) {
      // Metallic thunder crackle
      const crack = ctx.createOscillator();
      const crackGain = ctx.createGain();
      crack.type = 'sawtooth';
      crack.frequency.setValueAtTime(640, now + delay);
      crack.frequency.exponentialRampToValueAtTime(110, now + delay + 0.28);
      crackGain.gain.setValueAtTime(0.11, now + delay);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.3);
      crack.connect(crackGain);
      crackGain.connect(ctx.destination);
      crack.start(now + delay);
      crack.stop(now + delay + 0.31);
    }
  }

  public playPierceThrust(charged = false, speed = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.16 / Math.max(0.3, speed);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(charged ? 1120 : 860, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.04 + dur);
    gain.gain.setValueAtTime(charged ? 0.18 : 0.13, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.04);
    osc.stop(now + 0.06 + dur);
  }

  public playUltimateRelease(speed = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const durScale = 1 / Math.max(0.4, speed);
    [440, 659.25, 880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.32 * durScale);
      gain.gain.setValueAtTime(i === 0 ? 0.1 : 0.075, now + i * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34 * durScale);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.025);
      osc.stop(now + 0.36 * durScale);
    });
  }

  public playTargetHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [980, 1480].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.08);
      gain.gain.setValueAtTime(i === 0 ? 0.14 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    });
  }

  public playUiTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const soundEngine = new SoundEngine();

