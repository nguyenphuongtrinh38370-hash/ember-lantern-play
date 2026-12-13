// audio.js — every sound is synthesized with WebAudio: no audio files,
// no network, nothing to load. A tiny helper builds short tones and noise
// bursts; each effect is one named function.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  /** A short oscillator blip that slides from `from` to `to` Hz. */
  function blip(from, to, seconds, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** Filtered noise: a whoosh, a thud, a sparkle's bed. */
  function noise(seconds, filterFreq, gainValue, when = 0, type = 'bandpass') {
    const ctx = ensure();
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    playCard() {
      noise(0.12, 1800, 0.16);
      blip(520, 780, 0.09, 'sine', 0.1);
    },
    hit() {
      noise(0.14, 300, 0.35, 0, 'lowpass');
      blip(180, 60, 0.16, 'square', 0.14);
    },
    block() {
      blip(300, 220, 0.1, 'triangle', 0.14);
      noise(0.08, 2400, 0.08);
    },
    burn() {
      noise(0.25, 900, 0.12);
      blip(900, 1400, 0.2, 'sine', 0.06);
    },
    draw() {
      noise(0.07, 3200, 0.08);
    },
    turn() {
      blip(440, 440, 0.07, 'sine', 0.08);
      blip(660, 660, 0.07, 'sine', 0.08, 0.08);
    },
    reward() {
      [523, 659, 784].forEach((f, i) => blip(f, f, 0.14, 'sine', 0.1, i * 0.09));
    },
    victory() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => blip(f, f, 0.22, 'triangle', 0.1, i * 0.11));
    },
    defeat() {
      [392, 330, 262, 196].forEach((f, i) => blip(f, f * 0.94, 0.3, 'sine', 0.09, i * 0.16));
    },
    click() {
      blip(800, 700, 0.05, 'sine', 0.07);
    },
  };
}
