// AURELIA DRIFT — every sound is synthesized with WebAudio: no audio files,
// no network, just oscillators, noise and envelopes. Created lazily on the
// first user gesture (browsers block audio before that).
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let padOsc = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // Engine hum: a low sawtooth through a lowpass, gain follows thrust.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 52;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      // Ambient pad: two detuned sines breathing slowly under everything.
      padOsc = ctx.createOscillator();
      padOsc.type = 'sine';
      padOsc.frequency.value = 110;
      const pad2 = ctx.createOscillator();
      pad2.type = 'sine';
      pad2.frequency.value = 110.7;
      const padGain = ctx.createGain();
      padGain.gain.value = 0.035;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);
      padOsc.connect(padGain);
      pad2.connect(padGain);
      padGain.connect(master);
      padOsc.start();
      pad2.start();
      lfo.start();
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
      if (engineGain && muted) engineGain.gain.value = 0;
    },
    isMuted() { return muted; },
    setThrust(on) {
      if (!ctx || muted) return;
      const target = on ? 0.11 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(on ? 68 : 52, ctx.currentTime, 0.1);
    },
    scan() { tone(880, 0.5, 'sine', 0.16, 0, 220); tone(1320, 0.35, 'sine', 0.08, 0.05, 660); },
    discover() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, i * 0.09)); },
    sigil() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.6, 'triangle', 0.15, i * 0.1)); },
    harvest() { tone(330, 0.18, 'square', 0.07); tone(494, 0.25, 'square', 0.07, 0.08); },
    dock() { noise(0.18, 0.2, 500); tone(180, 0.2, 'sine', 0.14, 0, 90); },
    hit() { noise(0.25, 0.3, 900); tone(110, 0.3, 'sawtooth', 0.12, 0, 55); },
    alarm() { tone(660, 0.22, 'square', 0.08); tone(520, 0.22, 'square', 0.08, 0.24); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.7, 'triangle', 0.15, i * 0.13)); },
    click() { tone(700, 0.06, 'sine', 0.08); },
  };
}
