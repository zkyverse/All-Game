class SoundFx {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.07, slide?: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  click() {
    this.tone(620, 0.04, 'sine', 0.04);
  }
  dice() {
    this.tone(240, 0.06, 'square', 0.05, 420);
  }
  hop() {
    this.tone(480, 0.07, 'triangle', 0.06, 680);
  }
  capture() {
    this.tone(300, 0.14, 'sawtooth', 0.08, 110);
  }
  correct() {
    this.tone(587, 0.08, 'triangle', 0.08);
    setTimeout(() => this.tone(880, 0.14, 'triangle', 0.08), 80);
  }
  howl() {
    this.tone(180, 0.35, 'sawtooth', 0.07, 110);
  }
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.16, 'triangle', 0.09), i * 95));
  }
}

export const soundFx = new SoundFx();
