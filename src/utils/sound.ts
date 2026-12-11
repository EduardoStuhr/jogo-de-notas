// Retro Pop synthesized sound effects via Web Audio API (zero external audio files needed)

class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.08,
    delaySec = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick(): void {
    this.playTone(520, 0.06, 'triangle', 0.05);
  }

  public playConfirm(): void {
    this.playTone(523.25, 0.09, 'triangle', 0.08, 0);
    this.playTone(783.99, 0.14, 'triangle', 0.08, 0.07);
  }

  public playCountdownTick(urgent: boolean): void {
    this.playTone(urgent ? 880 : 620, 0.055, 'square', urgent ? 0.045 : 0.025);
  }

  public playReveal(): void {
    this.playTone(392.0, 0.1, 'triangle', 0.08, 0);
    this.playTone(493.88, 0.1, 'triangle', 0.08, 0.09);
    this.playTone(587.33, 0.16, 'triangle', 0.09, 0.18);
  }

  public playBullseye(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'triangle', 0.09, idx * 0.08);
    });
  }

  public playReaction(): void {
    this.playTone(680, 0.06, 'sine', 0.045, 0);
    this.playTone(920, 0.07, 'sine', 0.04, 0.045);
  }

  public playPodium(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((n, idx) => {
      this.playTone(n, 0.28, 'triangle', 0.08, idx * 0.09);
    });
  }
}

export const soundEngine = new RetroSoundEngine();
