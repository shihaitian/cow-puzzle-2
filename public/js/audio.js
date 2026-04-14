const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) audioCtx = new AudioCtx();
}

function playTone(freq, duration, type = 'sine', vol = 0.15) {
  try {
    ensureAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

export function sfxMark() { playTone(800, 0.08, 'square', 0.06); }
export function sfxUnmark() { playTone(600, 0.08, 'square', 0.05); }
export function sfxCowFound() {
  playTone(523, 0.15, 'sine', 0.2);
  setTimeout(() => playTone(659, 0.15, 'sine', 0.2), 100);
  setTimeout(() => playTone(784, 0.25, 'sine', 0.2), 200);
}
export function sfxError() { playTone(200, 0.3, 'sawtooth', 0.12); }
export function sfxWin() {
  [523, 587, 659, 784, 880, 1047].forEach((f, i) => {
    setTimeout(() => playTone(f, 0.2, 'sine', 0.15), i * 120);
  });
}
export function sfxLose() {
  [400, 350, 300, 250].forEach((f, i) => {
    setTimeout(() => playTone(f, 0.3, 'sawtooth', 0.1), i * 200);
  });
}
