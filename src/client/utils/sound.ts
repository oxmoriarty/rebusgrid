let soundEnabled = true;
let audioCtx: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

function getCtx(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainVal = 0.08
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
  } catch {
    // Ignore audio errors
  }
}

export function playFoundSound() {
  playTone(523.25, 0.12, 'triangle', 0.1);
  setTimeout(() => playTone(659.25, 0.16, 'triangle', 0.1), 70);
}

export function playWrongSound() {
  playTone(220, 0.14, 'sawtooth', 0.05);
}

export function playHintSound() {
  playTone(587.33, 0.12, 'sine', 0.08);
}

export function playCompleteSound() {
  playTone(523.25, 0.12, 'triangle', 0.1);
  setTimeout(() => playTone(659.25, 0.12, 'triangle', 0.1), 90);
  setTimeout(() => playTone(783.99, 0.25, 'triangle', 0.12), 180);
}
