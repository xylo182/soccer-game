// Tiny WebAudio synth: a kick thump, a referee's whistle and a crowd cheer, made
// from oscillators and filtered noise — no audio files, no network. Sound is a
// side effect only: it never feeds back into the match, so it cannot change the
// deterministic replay. Created lazily on the first user gesture.
export function createAudio() {
  let context = null;
  let cheerCount = 0;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function thump() {
    const ctx = ensure();
    if (ctx === null) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.5, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  }

  function whistle(blasts) {
    const ctx = ensure();
    if (ctx === null) return;
    for (let blast = 0; blast < blasts; blast += 1) {
      const start = ctx.currentTime + blast * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, start);
      osc.frequency.setValueAtTime(2600, start + 0.09);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.setValueAtTime(0.16, start + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  }

  function cheer() {
    const ctx = ensure();
    if (ctx === null) return;
    const duration = 1.6;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic crowd noise: a tiny LCG, never Math.random, so the sound
    // cannot leak into the match's replay.
    let seed = 0x9e3779b9 + cheerCount;
    cheerCount += 1;
    for (let index = 0; index < data.length; index += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const t = index / data.length;
      data[index] = (((seed >>> 0) / 4294967296) * 2 - 1) * (1 - t) * 0.5;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    kick() { thump(); },
    pass() { thump(); },
    goal() { cheer(); whistle(1); },
    fulltime() { whistle(3); },
  };
}
