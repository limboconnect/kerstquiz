// Muziek en geluidseffecten.
// - Eigen muziekbestanden (geüpload via beheer) hebben voorrang.
// - Anders: in de browser gegenereerde muziek met galm. Lobby = "Jingle Bells" (1857, publiek domein).
window.Sound = (() => {
  let ctx = null, master = null, sfxBus = null, dry = null, wet = null, bus = null, loopTimer = null;
  let muted = localStorage.getItem('kq_muted') === '1';
  let tracks = {};           // { lobby: url, vraag: url, podium: url }
  let audioEl = null;        // speelt een eigen muziekbestand
  const VOL = 0.5;

  const F = n => 440 * Math.pow(2, (n - 69) / 12);       // MIDI-nummer -> frequentie
  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const N = name => { const m = name.match(/^([A-G]#?)(\d)$/); return F(12 * (Number(m[2]) + 1) + NOTE[m[1]]); };

  function makeImpulse(seconds, decay) {
    const len = ctx.sampleRate * seconds, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOL;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3;
      master.connect(comp); comp.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = muted ? 0 : 1; sfxBus.connect(comp);
      dry = ctx.createGain(); dry.gain.value = 0.85; dry.connect(master);
      const rev = ctx.createConvolver(); rev.buffer = makeImpulse(2.6, 3);
      wet = ctx.createGain(); wet.gain.value = 0.32;
      wet.connect(rev); rev.connect(master);
      setTimeout(preload, 0);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  // ---------- Geluidsfragmenten (Pixabay, zie README) ----------
  const base = (document.currentScript && document.currentScript.src) ? new URL('../music/sfx/', document.currentScript.src).href : 'music/sfx/';
  const SFX = ['goed', 'fout', 'trom', 'applaus', 'pop', 'hohoho', 'whoosh', 'tada', 'bellen', 'wow', 'klok', 'vuurwerk'];
  const buffers = {};
  let preloading = null;
  function preload() {
    if (preloading || !init()) return preloading;
    preloading = Promise.all(SFX.map(k => fetch(base + k + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(ab => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej))).then(b => { buffers[k] = b; }).catch(() => { })));
    return preloading;
  }
  function playBuf(k, { vol = 1, stopAfter = 0 } = {}) {
    if (!buffers[k] || !init()) return null;
    const src = ctx.createBufferSource(); src.buffer = buffers[k];
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(sfxBus);
    const t = ctx.currentTime + 0.01;
    src.start(t);
    if (stopAfter) { g.gain.setValueAtTime(vol, t + stopAfter - 0.25); g.gain.linearRampToValueAtTime(0.0001, t + stopAfter); src.stop(t + stopAfter + 0.05); }
    return src;
  }

  // Een "bestemming" stuurt naar droog + galm
  function out(dest) { return dest || dry; }
  function send(node, dest) { node.connect(out(dest)); node.connect(wet); }

  function env(t, a, peak, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }
  function osc(type, freq, t, dur, vol, dest, { attack = 0.01, detune = 0, filter } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    const g = env(t, attack, vol, dur);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
    node.connect(g); send(g, dest);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // Klokje / celesta
  function bell(freq, t, dur, vol, dest) {
    osc('sine', freq, t, dur, vol, dest);
    osc('sine', freq * 2, t, dur * 0.5, vol * 0.3, dest);
    osc('sine', freq * 3.01, t, dur * 0.25, vol * 0.12, dest);
    osc('triangle', freq * 4, t, 0.08, vol * 0.08, dest);
  }
  // Zachte strijkers-achtige pad
  function pad(freqs, t, dur, vol, dest) {
    freqs.forEach(f => {
      osc('sawtooth', f, t, dur, vol, dest, { attack: 0.25, detune: -7, filter: 1400 });
      osc('sawtooth', f, t, dur, vol, dest, { attack: 0.25, detune: 7, filter: 1400 });
    });
  }
  function bass(freq, t, dur, vol, dest) {
    osc('triangle', freq, t, dur, vol, dest);
    osc('sine', freq / 2, t, dur, vol * 0.6, dest);
  }
  let noiseBuf = null;
  function noise(t, dur, vol, dest, { hp = 6000, bp } = {}) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    if (bp) { f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = 1.2; } else { f.type = 'highpass'; f.frequency.value = hp; }
    const g = env(t, 0.003, vol, dur);
    s.connect(f); f.connect(g); g.connect(out(dest));
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function sleigh(t, vol, dest) { noise(t, 0.12, vol, dest, { hp: 7500 }); noise(t + 0.02, 0.08, vol * 0.6, dest, { hp: 9000 }); }
  function kick(t, vol, dest) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const g = env(t, 0.004, vol, 0.35); o.connect(g); g.connect(out(dest)); o.start(t); o.stop(t + 0.4);
  }

  // ---------- Loops ----------
  function stopLoop() {
    clearTimeout(loopTimer); loopTimer = null;
    if (bus && ctx) {
      const b = bus;
      try { b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15); } catch (e) { }
      setTimeout(() => { try { b.disconnect(); } catch (e) { } }, 1200);
    }
    bus = null;
    if (audioEl) {
      const a = audioEl; audioEl = null; a.playbackRate = 1;
      const step = () => { a.volume = Math.max(0, a.volume - 0.08); if (a.volume > 0) setTimeout(step, 50); else a.pause(); };
      step();
    }
  }
  function loop(builder) {
    if (!init()) return;
    stopLoop();
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(dry);
    const myBus = bus;
    let t0 = ctx.currentTime + 0.15;
    const run = () => {
      if (bus !== myBus) return;
      t0 += builder(t0, myBus);
      loopTimer = setTimeout(run, Math.max(50, (t0 - ctx.currentTime - 0.5) * 1000));
    };
    run();
  }
  function playFile(url, { loop: lp = true, volume = 0.6 } = {}) {
    stopLoop();
    const a = new Audio(url);
    a.loop = lp; a.volume = muted ? 0 : 0; a.crossOrigin = 'anonymous';
    audioEl = a;
    a.play().catch(e => console.warn('Muziek afspelen mislukt:', e));
    const target = muted ? 0 : volume;
    const step = () => { if (audioEl !== a) return; a.volume = Math.min(target, a.volume + 0.05); if (a.volume < target) setTimeout(step, 60); };
    step();
    a._target = volume;
    return a;
  }
  // Afspeellijst: nummers achter elkaar in willekeurige volgorde
  function playList(urls) {
    const list = urls.slice();
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    let i = 0;
    const next = () => {
      const a = playFile(list[i % list.length], { loop: list.length === 1 });
      const go = () => { if (audioEl === a) { i++; next(); } };
      a.addEventListener('ended', go);
      a.addEventListener('error', () => setTimeout(go, 500));
    };
    next();
  }

  const JINGLE = [
    ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', .5], ['E5', 4],
    ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', .5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', .5], ['E5', .5],
    ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
    ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', .5], ['E5', 4],
    ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', .5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', .5], ['E5', .5],
    ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4]
  ];
  const CH = {
    C: { pad: ['E4', 'G4', 'C5'], b: ['C3', 'G2'] }, F: { pad: ['F4', 'A4', 'C5'], b: ['F2', 'C3'] },
    D7: { pad: ['F#4', 'A4', 'C5'], b: ['D3', 'A2'] }, G7: { pad: ['F4', 'G4', 'B4'], b: ['G2', 'D3'] }
  };
  const PROG = ['C', 'C', 'C', 'C', 'F', 'C', 'D7', 'G7', 'C', 'C', 'C', 'C', 'F', 'C', 'G7', 'C'];

  function lobbySynth() {
    loop((t0, dest) => {
      const beat = 60 / 132;
      let t = t0;
      for (const [n, d] of JINGLE) { bell(N(n), t, Math.min(1.4, d * beat * 1.8), 0.16, dest); t += d * beat; }
      PROG.forEach((c, bar) => {
        const bt = t0 + bar * 4 * beat, ch = CH[c];
        pad(ch.pad.map(N), bt, 4 * beat, 0.018, dest);
        bass(N(ch.b[0]), bt, beat * 0.9, 0.2, dest);
        bass(N(ch.b[1]), bt + 2 * beat, beat * 0.9, 0.16, dest);
        for (let k = 0; k < 8; k++) sleigh(bt + k * beat / 2, k % 2 ? 0.025 : 0.045, dest);
        kick(bt, 0.18, dest); kick(bt + 2 * beat, 0.12, dest);
      });
      return 64 * beat;
    });
  }

  function questionSynth() {
    loop((t0, dest) => {
      const beat = 60 / 120, bars = 4;
      const roots = ['A2', 'A2', 'F2', 'G2'];
      const arps = [['A4', 'C5', 'E5', 'C5'], ['A4', 'C5', 'E5', 'C5'], ['A4', 'C5', 'F5', 'C5'], ['B4', 'D5', 'G5', 'D5']];
      for (let bar = 0; bar < bars; bar++) {
        const bt = t0 + bar * 4 * beat;
        pad([N(roots[bar]) * 2, N(roots[bar]) * 3], bt, 4 * beat, 0.012, dest);
        for (let k = 0; k < 8; k++) {
          const t = bt + k * beat / 2;
          osc('square', N(roots[bar]), t, beat * 0.4, 0.035, dest, { filter: 900 });
          bell(N(arps[bar][k % 4]), t, 0.35, 0.05, dest);
          noise(t, 0.04, k % 2 ? 0.05 : 0.025, dest, { hp: 9000 });
        }
        kick(bt, 0.35, dest); kick(bt + beat, 0.2, dest); kick(bt + 2 * beat, 0.35, dest); kick(bt + 3 * beat, 0.2, dest);
      }
      return bars * 4 * beat;
    });
  }

  // ---------- Openbare functies ----------
  let musicOff = localStorage.getItem('kq_music_off') === '1';
  function track(url) { if (musicOff || !init() || !url) return; playFile(url, { loop: true, volume: 0.6 }); }
  function lobby() {
    if (musicOff || !init()) return;
    if (tracks.lobbyList && tracks.lobbyList.length) return playList(tracks.lobbyList);
    tracks.lobby ? playFile(tracks.lobby) : lobbySynth();
  }
  function question() { if (musicOff || !init()) return; tracks.vraag ? playFile(tracks.vraag) : questionSynth(); }

  function drumroll(seconds = 3.4, hit = true) {
    if (!init()) return;
    const t0 = ctx.currentTime + 0.05;
    if (buffers.trom) {
      playBuf('trom', { vol: 1, stopAfter: seconds + 0.15 });
      if (hit) { kick(t0 + seconds, 0.6); noise(t0 + seconds, 1.4, 0.3, null, { hp: 3000 }); }
      return;
    }
    for (let t = 0; t < seconds; t += 0.045) {
      const v = 0.04 + 0.22 * (t / seconds);
      noise(t0 + t, 0.06, v, null, { bp: 1800 });
    }
    if (hit) { kick(t0 + seconds, 0.6); noise(t0 + seconds, 1.4, 0.3, null, { hp: 3000 }); }
  }
  // Hartslag (laatste seconden)
  function heartbeat() {
    if (!init()) return;
    const t = ctx.currentTime + 0.01;
    kick(t, 0.5); kick(t + 0.22, 0.32);
    if (audioEl) audioEl.playbackRate = 1.08;
  }
  // Korte 'ping' als iemand antwoordt
  function ping() {
    if (!init()) return;
    const t = ctx.currentTime + 0.01, f = N(['E6', 'G6', 'A6', 'C7'][Math.floor(Math.random() * 4)]);
    osc('sine', f, t, 0.25, 0.06); osc('triangle', f * 2, t, 0.08, 0.02);
  }
  // Dramatische stoot: laatste vraag, dubbele punten, nieuwe koploper
  function sting() {
    if (!init()) return;
    const t = ctx.currentTime + 0.02;
    kick(t, 0.7);
    noise(t, 1.6, 0.22, null, { hp: 2500 });
    pad(['A3', 'E4', 'A4', 'C5'].map(N), t, 1.8, 0.03);
    osc('sawtooth', N('A2'), t, 1.4, 0.08, null, { filter: 600 });
    bell(N('E6'), t + 0.05, 1.5, 0.1);
  }
  function fanfare() {
    if (!init()) return;
    playBuf('applaus', { vol: 1 });
    playBuf('vuurwerk', { vol: 0.8 });
    if (tracks.podium) { playFile(tracks.podium, { loop: false, volume: 0.6 }); return; }
    const t = ctx.currentTime + 0.05;
    const notes = [['G4', 0, .22], ['C5', .22, .22], ['E5', .44, .22], ['G5', .66, 1.1], ['E5', 1.8, .2], ['G5', 2.0, 1.8]];
    notes.forEach(([n, d, l]) => {
      osc('sawtooth', N(n), t + d, l + 0.2, 0.05, null, { filter: 2600, detune: -5 });
      osc('sawtooth', N(n), t + d, l + 0.2, 0.05, null, { filter: 2600, detune: 5 });
      bell(N(n), t + d, l + 0.6, 0.12);
    });
    pad(['C4', 'E4', 'G4', 'C5'].map(N), t + 2.0, 2.6, 0.02);
    for (let k = 0; k < 16; k++) sleigh(t + 2 + k * 0.15, 0.05);
    kick(t + 0.66, 0.5); kick(t + 2.0, 0.5);
  }
  function seq(notes, step, vol = 0.12) {
    if (!init()) return;
    const t = ctx.currentTime + 0.02;
    notes.forEach((n, i) => bell(N(n), t + i * step, 0.6, vol));
  }
  const fx = {
    join: () => { if (!init()) return; if (playBuf('pop', { vol: 1 })) return; const t = ctx.currentTime + 0.01; bell(N('G5'), t, 0.7, 0.14); bell(N('D6'), t + 0.08, 0.7, 0.1); },
    click: () => { if (!init()) return; osc('square', 1900, ctx.currentTime + 0.005, 0.03, 0.06); },
    tick: () => { if (!init() || buffers.klok) return; osc('square', 1500, ctx.currentTime + 0.01, 0.05, 0.05); },
    whoosh: () => {
      if (!init()) return;
      if (playBuf('whoosh', { vol: 0.9 })) return;
      const t = ctx.currentTime;
      const s = ctx.createBufferSource(); noise(t, 0.01, 0.0001); // zorgt dat noiseBuf bestaat
      s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + 0.6);
      const g = env(t, 0.3, 0.25, 0.8); s.connect(f); f.connect(g); send(g);
      s.start(t); s.stop(t + 0.9);
      bell(N('C6'), t + 0.55, 1.2, 0.1); bell(N('G6'), t + 0.62, 1.2, 0.06);
    },
    correct: () => { if (!playBuf('goed', { vol: 1 })) seq(['C5', 'E5', 'G5', 'C6'], 0.08, 0.14); },
    wrong: () => {
      if (!init()) return;
      if (playBuf('fout', { vol: 1 })) return;
      const t = ctx.currentTime + 0.02;
      ['E3', 'C3'].forEach((n, i) => osc('sawtooth', N(n), t + i * 0.2, 0.45, 0.06, null, { filter: 800 }));
    },
    reveal: () => {
      if (!init()) return;
      const t = ctx.currentTime + 0.02;
      if (playBuf('tada', { vol: 1 })) { kick(t, 0.5); return; }
      kick(t, 0.6);
      noise(t, 1.2, 0.18, null, { hp: 4000 });
      pad(['C4', 'G4', 'C5', 'E5'].map(N), t, 2.2, 0.02);
      bell(N('C6'), t, 1.6, 0.1);
    },
    drumroll,
    hohoho: () => playBuf('hohoho', { vol: 1 }),
    applause: () => playBuf('applaus', { vol: 0.8, stopAfter: 4 }),
    pop: () => playBuf('pop', { vol: 0.8 }),
    bells: () => { if (!playBuf('bellen', { vol: 0.7, stopAfter: 3 })) fx.whoosh(); },
    wow: () => playBuf('wow', { vol: 1 }),
    clock: () => { stopClock(); clockSrc = playBuf('klok', { vol: 0.9, stopAfter: 5.3 }); },
    stopClock,
    heartbeat,
    ping,
    sting,
    fanfare
  };

  // ---------- Quizmaster-stem: eigen opname met galm, echo of megafoon ----------
  const voiceCache = {};
  let duckT = null, voiceSrc = null;
  function duck(sec) {
    if (!ctx) return;
    clearTimeout(duckT);
    if (audioEl) { const a = audioEl; a.volume = Math.min(a.volume, (a._target || 0.6) * 0.2); duckT = setTimeout(() => { if (audioEl === a && !muted) a.volume = a._target || 0.6; }, sec * 1000); }
    if (master && !muted) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(VOL * 0.2, t, 0.05); master.gain.setTargetAtTime(VOL, t + sec, 0.3); }
  }
  async function voice(url, fxName = 'galm') {
    if (!init() || !url) return 0;
    let buf = voiceCache[url];
    if (!buf) {
      const ab = await (await fetch(url)).arrayBuffer();
      buf = await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej));
      voiceCache[url] = buf;
    }
    if (voiceSrc) { try { voiceSrc.stop(); } catch (e) { } }
    const src = ctx.createBufferSource(); src.buffer = buf; voiceSrc = src;
    const outG = ctx.createGain(); outG.gain.value = 1.3; outG.connect(sfxBus);
    let tail = 0, head = src;
    if (fxName === 'megafoon') {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 600;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      const ws = ctx.createWaveShaper(); const n = 1024, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; curve[i] = Math.tanh(x * 4); }
      ws.curve = curve;
      src.connect(hp); hp.connect(ws); ws.connect(lp); head = lp; outG.gain.value = 0.9;
    }
    const dryG = ctx.createGain(); dryG.gain.value = fxName === 'stadion' ? 0.75 : 1;
    head.connect(dryG); dryG.connect(outG);
    if (fxName === 'galm' || fxName === 'stadion') {
      const big = fxName === 'stadion';
      const cv = ctx.createConvolver(); cv.buffer = makeImpulse(big ? 4.2 : 2.6, big ? 1.8 : 2.6);
      const wg = ctx.createGain(); wg.gain.value = big ? 0.85 : 0.6;
      head.connect(cv); cv.connect(wg); wg.connect(outG);
      tail = big ? 4 : 2.5;
    }
    if (fxName === 'echo' || fxName === 'stadion') {
      const d = ctx.createDelay(2); d.delayTime.value = fxName === 'stadion' ? 0.45 : 0.35;
      const fb = ctx.createGain(); fb.gain.value = 0.42;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      const eg = ctx.createGain(); eg.gain.value = 0.65;
      head.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(eg); eg.connect(outG);
      tail = Math.max(tail, 3);
    }
    duck(buf.duration + tail * 0.6);
    src.start();
    return buf.duration + tail;
  }

  let clockSrc = null;
  function stopClock() { if (clockSrc) { try { clockSrc.stop(); } catch (e) { } clockSrc = null; } }

  function setMuted(m) {
    muted = m;
    localStorage.setItem('kq_muted', m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : VOL;
    if (sfxBus) sfxBus.gain.value = m ? 0 : 1;
    if (audioEl) audioEl.volume = m ? 0 : (audioEl._target || 0.6);
  }
  function setTracks(t) { tracks = t || {}; }

  function setMusicOff(m) { musicOff = m; localStorage.setItem('kq_music_off', m ? '1' : '0'); if (m) stopLoop(); }
  return { init, preload, voice, sfx: (k, o) => playBuf(k, o || { vol: 1 }), lobby, question, track, stopLoop, setMuted, setTracks, setMusicOff, isMusicOff: () => musicOff, isMuted: () => muted, ...fx };
})();
