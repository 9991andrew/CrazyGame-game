import type { GameEvent } from './sim';

/** All sound is synthesised, so there is nothing to download. */
export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private out?: GainNode;
  private noise?: AudioBuffer;
  private lastSlam = 0;

  /** Must run inside a tap or key press. iOS also needs it again after interruptions. */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = this.muted ? 0 : 0.5;
        this.out.connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate / 2, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch {
      // No audio device: the game plays on in silence.
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : 0.5;
  }

  play(e: GameEvent): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    switch (e.type) {
      case 'slam': {
        if (now - this.lastSlam < 0.04) return;
        this.lastSlam = now;
        const power = Math.min(1, e.speed / 1200);
        if (e.glass) this.tone(1500 + power * 900, 1300, 0.12, 0.13 * power, 'sine');
        this.tone(170, 60, 0.13, 0.5 * power, 'sine');
        break;
      }
      case 'kill': {
        const note = 392 * Math.pow(2, Math.min(14, e.combo - 1) / 7);
        this.hiss(0.09, 900, 0.35);
        if (e.kind === 'gold') this.chime();
        this.tone(note, note * 1.5, 0.16, 0.24, 'triangle');
        break;
      }
      case 'blast':
        this.hiss(0.45, 500, 0.9);
        this.tone(110, 30, 0.45, 0.8, 'sine');
        break;
      case 'zap':
        this.tone(1900, 300, 0.11, 0.1, 'sawtooth');
        break;
      case 'houseHurt':
        this.hiss(0.07, 2200, 0.16);
        break;
      case 'houseLost':
        this.hiss(0.5, 800, 0.6);
        this.tone(220, 70, 0.6, 0.3, 'triangle');
        break;
      case 'quake':
        this.tone(75, 38, 0.6, 0.8, 'triangle');
        this.hiss(0.5, 260, 0.8);
        break;
      case 'waveClear':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.3, 0.2, 'triangle', i * 0.08));
        break;
      case 'gameOver':
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, f * 0.97, 0.4, 0.25, 'triangle', i * 0.18));
        break;
      case 'escaped':
        this.tone(700, 260, 0.3, 0.16, 'triangle');
        break;
      case 'waveStart':
        this.tone(330, 494, 0.22, 0.14, 'triangle');
        break;
    }
  }

  /** A rising chime for finished goals and purchases. */
  chime(): void {
    if (this.ctx?.state !== 'running') return;
    [784, 988, 1319].forEach((f, i) => this.tone(f, f, 0.25, 0.2, 'triangle', i * 0.07));
  }

  private envelope(at: number, length: number, volume: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, volume), at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    gain.connect(this.out!);
    return gain;
  }

  private tone(from: number, to: number, length: number, volume: number, wave: OscillatorType, delay = 0): void {
    const at = this.ctx!.currentTime + delay;
    const osc = this.ctx!.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(this.envelope(at, length, volume));
    osc.start(at);
    osc.stop(at + length);
  }

  private hiss(length: number, pitch: number, volume: number): void {
    const at = this.ctx!.currentTime;
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise!;
    const filter = this.ctx!.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = pitch;
    src.connect(filter).connect(this.envelope(at, length, volume));
    src.start(at);
    src.stop(at + length);
  }
}
