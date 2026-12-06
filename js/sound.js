// Muziek en geluidseffecten, volledig gegenereerd met Web Audio (geen geluidsbestanden nodig).
// Lobbymuziek: "Jingle Bells" (1857, publiek domein).
window.Sound = (() => {
  let ctx = null, master = null, bus = null, loopTimer = null;
  let muted = localStorage.getItem('kq_muted') === '1';
  const N = {
    A2: 110, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, C6: 1046.5
  };

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function tone(freq, t, dur, { type = 'triangle', vol = 0.3, dest } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(freq, t, dur, vol = 0.25, dest) {
    tone(freq, t, dur, { type: 'sine', vol, dest });
    tone(freq * 2.01, t, dur * 0.6, { type: 'sine', vol: vol * 0.35, dest });
    tone(freq * 3.02, t, dur * 0.3, { type: 'sine', vol: vol * 0.15, dest });
  }
  let noiseBuf = null;
  function noise(t, dur, vol = 0.12, dest, hp = 6000) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  function stopLoop() {
    clearTimeout(loopTimer); loopTimer = null;
    if (bus && ctx) {
      const b = bus;
      try { b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08); } catch (e) { }
      setTimeout(() => { try { b.disconnect(); } catch (e) { } }, 700);
    }
    bus = null;
  }
  function loop(builder) {
    if (!init()) return;
    stopLoop();
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    const myBus = bus;
    let t0 = ctx.currentTime + 0.1;
    const run = () => {
      if (bus !== myBus) return;
      t0 += builder(t0, myBus);
      loopTimer = setTimeout(run, Math.max(50, (t0 - ctx.currentTime - 0.4) * 1000));
    };
    run();
  }

  const JINGLE = [
    ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['G4', 1], ['C4', 1.5], ['D4', .5], ['E4', 4],
    ['F4', 1], ['F4', 1], ['F4', 1.5], ['F4', .5], ['F4', 1], ['E4', 1], ['E4', 1], ['E4', .5], ['E4', .5],
    ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
    ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['E4', 1], ['E4', 2], ['E4', 1], ['G4', 1], ['C4', 1.5], ['D4', .5], ['E4', 4],
    ['F4', 1], ['F4', 1], ['F4', 1.5], ['F4', .5], ['F4', 1], ['E4', 1], ['E4', 1], ['E4', .5], ['E4', .5],
    ['G4', 1], ['G4', 1], ['F4', 1], ['D4', 1], ['C4', 4]
  ];
  const JINGLE_BASS = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'];
  const FIFTH = { C3: 'G3', D3: 'A3', F3: 'C4', G3: 'D4' };

  function lobby() {
    loop((t0, dest) => {
      const beat = 0.42;
      let t = t0;
      for (const [n, d] of JINGLE) { bell(N[n] * 2, t, Math.min(1.2, d * beat * 1.6), 0.18, dest); t += d * beat; }
      JINGLE_BASS.forEach((n, bar) => {
        const bt = t0 + bar * 4 * beat;
        tone(N[n], bt, beat * 1.5, { vol: 0.22, dest });
        tone(N[FIFTH[n]], bt + 2 * beat, beat * 1.5, { vol: 0.16, dest });
        for (let k = 0; k < 4; k++) noise(bt + k * beat, 0.08, 0.05, dest, 7000);
      });
      return 64 * beat;
    });
  }

  function question() {
    loop((t0, dest) => {
      const beat = 60 / 132;
      const pat = ['A2', 'A2', 'C3', 'A2', 'E3', 'A2', 'C3', 'B3'];
      for (let bar = 0; bar < 2; bar++) {
        pat.forEach((n, i) => {
          const t = t0 + (bar * 8 + i) * beat / 2;
          tone(N[n] * (n === 'B3' ? 0.5 : 1), t, beat * 0.45, { type: 'square', vol: 0.07, dest });
        });
        for (let k = 0; k < 4; k++) {
          const t = t0 + (bar * 4 + k) * beat;
          noise(t, 0.05, k % 2 ? 0.07 : 0.04, dest, 8000);
          if (k === 0) tone(55, t, 0.25, { type: 'sine', vol: 0.35, dest });
        }
      }
      return 8 * beat;
    });
  }

  function seq(notes, step, { type = 'triangle', vol = 0.28, len = 0.35 } = {}) {
    if (!init()) return;
    const t = ctx.currentTime + 0.02;
    notes.forEach((n, i) => tone(N[n] || n, t + i * step, len, { type, vol }));
  }
  const fx = {
    join: () => { if (!init()) return; bell(N.G5, ctx.currentTime + 0.01, 0.6, 0.2); },
    tick: () => { if (!init()) return; tone(1200, ctx.currentTime + 0.01, 0.06, { type: 'square', vol: 0.08 }); },
    whoosh: () => { if (!init()) return; const t = ctx.currentTime; noise(t, 0.5, 0.15, null, 2500); bell(N.C5, t + 0.1, 0.8, 0.15); },
    correct: () => seq(['C5', 'E5', 'G5', 'C6'], 0.09, { vol: 0.25 }),
    wrong: () => seq(['G3', 'E3', 'C3'], 0.18, { type: 'sawtooth', vol: 0.12, len: 0.4 }),
    reveal: () => {
      if (!init()) return;
      const t = ctx.currentTime + 0.02;
      tone(98, t, 1.8, { type: 'sine', vol: 0.4 });
      bell(N.G4, t, 1.6, 0.2); bell(N.C5, t + 0.02, 1.6, 0.15);
    },
    fanfare: () => {
      if (!init()) return;
      const t = ctx.currentTime + 0.05;
      [['G4', 0, .3], ['C5', .3, .3], ['E5', .6, .3], ['G5', .9, 1.4], ['E5', 2.3, .25], ['G5', 2.55, 1.8]]
        .forEach(([n, d, l]) => { tone(N[n], t + d, l, { type: 'sawtooth', vol: 0.09 }); bell(N[n], t + d, l + 0.4, 0.15); });
    }
  };

  function setMuted(m) {
    muted = m;
    localStorage.setItem('kq_muted', m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : 0.35;
  }

  return { init, lobby, question, stopLoop, setMuted, isMuted: () => muted, ...fx };
})();
