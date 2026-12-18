class SoundSynth {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.08, slideTo?: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playTill() {
    this.playTone(150, 0.08, 'square', 0.06, 90);
  }

  playWater() {
    this.playTone(520, 0.14, 'sine', 0.07, 760);
  }

  playHarvest() {
    this.playTone(523, 0.09, 'triangle', 0.08);
    setTimeout(() => this.playTone(659, 0.09, 'triangle', 0.08), 70);
    setTimeout(() => this.playTone(784, 0.14, 'triangle', 0.09), 140);
  }

  playCoin() {
    this.playTone(987, 0.06, 'square', 0.05);
    setTimeout(() => this.playTone(1318, 0.14, 'square', 0.06), 60);
  }

  playSlash() {
    this.playTone(340, 0.09, 'sawtooth', 0.07, 110);
  }

  playThunder() {
    this.playTone(110, 0.28, 'sawtooth', 0.11, 48);
    setTimeout(() => this.playTone(720, 0.15, 'square', 0.06, 220), 40);
  }

  playHit() {
    this.playTone(180, 0.07, 'square', 0.08, 70);
  }

  playLevelUp() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.15, 'triangle', 0.09), idx * 90);
    });
  }
}

export const soundSynth = new SoundSynth();
