// Gedeelde code voor tv, telefoon en beheer
(function () {
  const cfg = window.KQ_CONFIG;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);

  // Antwoordvormen (kleur + kerstsymbool), index = antwoordnummer
  const SHAPES = [
    { name: 'Ster', color: '#c0392b',
      path: '<path d="M12 2.5l2.8 6.4 6.9.6-5.2 4.6 1.6 6.8L12 17.3l-6.1 3.6 1.6-6.8-5.2-4.6 6.9-.6z"/>' },
    { name: 'Kerstboom', color: '#1e7a46',
      path: '<path d="M12 2l5 7h-3l5 6.5h-4l3 4.5H6l3-4.5H5l5-6.5H7z"/><rect x="10.5" y="20" width="3" height="2.5"/>' },
    { name: 'Bel', color: '#9a6200',
      path: '<path d="M12 2.5c.8 0 1.5.7 1.5 1.5v.6A6 6 0 0 1 18 10.5V15l2 3H4l2-3v-4.5a6 6 0 0 1 4.5-5.9V4c0-.8.7-1.5 1.5-1.5z"/><circle cx="12" cy="20.3" r="2"/>' },
    { name: 'Sneeuwvlok', color: '#2b62b8',
      path: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/></g>' }
  ];
  function shapeSvg(i, size = 40) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${SHAPES[i].path}</svg>`;
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function norm(s) {
    return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function lev(a, b) {
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  // Getypt antwoord: hoofdletters, accenten en 1 tikfout (bij woorden > 4 letters) maken niet uit
  function typeMatches(value, accepted) {
    const v = norm(value);
    if (!v) return false;
    return (accepted || []).some(a => {
      const n = norm(a);
      if (!n) return false;
      if (n === v) return true;
      return n.length > 4 && lev(n, v) <= 1;
    });
  }

  // Bijna goed (voor de tekenronde): 2 tikfouten of een stuk van het woord
  function isClose(value, accepted) {
    const v = norm(value);
    if (!v) return false;
    return (accepted || []).some(a => { const n = norm(a); return n.length > 3 && (lev(n, v) <= 2 || (v.length >= 4 && n.includes(v))); });
  }

  // Tekenblok: coördinaten 0..1000 × 0..750, gedeeld door tv en telefoons
  const PAD_W = 1000;
  function padSize(cv) {
    const w = cv.getBoundingClientRect().width, d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(10, Math.round(w * d)); cv.height = Math.round(cv.width * 0.75);
  }
  function padLine(ctx, st, from, k) {
    const p = st.p;
    if (p.length < 2) return;
    ctx.strokeStyle = st.c; ctx.lineWidth = st.w * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    let i = Math.max(0, from - 2);
    ctx.moveTo(p[i] * k, p[i + 1] * k);
    if (p.length === 2) ctx.lineTo(p[0] * k + 0.01, p[1] * k);
    for (i += 2; i < p.length; i += 2) ctx.lineTo(p[i] * k, p[i + 1] * k);
    ctx.stroke();
  }
  function padDraw(cv, strokes) {
    if (!cv) return;
    const ctx = cv.getContext('2d'), k = cv.width / PAD_W;
    ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, cv.width, cv.height);
    (strokes || []).forEach(st => padLine(ctx, st, 0, k));
  }
  // nieuw stukje lijn binnen: bewaren en meteen tekenen
  function padAdd(cv, strokes, m) {
    if (!m || !Array.isArray(m.p) || m.p.length > 600 || !/^#[0-9a-f]{3,8}$/i.test(m.c || '') || !(m.w > 0 && m.w <= 60)) return false;
    const pts = m.p.map(Number).filter(n => isFinite(n)).map(n => Math.max(0, Math.min(PAD_W, Math.round(n))));
    let st = strokes.find(x => x.s === m.s);
    const from = st ? st.p.length : 0;
    if (!st) { st = { s: m.s, c: m.c, w: Number(m.w), p: [] }; strokes.push(st); }
    st.p.push(...pts);
    if (cv) padLine(cv.getContext('2d'), st, from, cv.width / PAD_W);
    return true;
  }
  const wordMask = w => String(w || '').toUpperCase().replace(/[^\s\-]/g, '_').split('').join(' ');

  // Opsommen: elk item kan alternatieven hebben, gescheiden door "/"
  const listItems = q => (q.correct || []).map(it => String(it).split('/').map(x => x.trim()).filter(Boolean)).filter(a => a.length);

  function normQuestion(q) {
    const type = q.type || 'quiz';
    let correct = Array.isArray(q.correct) ? q.correct : (q.correct == null ? [] : [q.correct]);
    return {
      ...q,
      type,
      answers: type === 'truefalse' ? ['Waar', 'Niet waar'] : (q.answers || []),
      correct,
      time_limit: Number(q.time_limit) || 20,
      points: q.points || 'standard',
      margin: Number(q.margin) || 0,
      slider_min: Number(q.slider_min ?? 0),
      slider_max: Number(q.slider_max ?? 100),
      slider_step: Number(q.slider_step) || 1
    };
  }

  const TYPE_LABELS = { quiz: 'Meerkeuze', truefalse: 'Waar / niet waar', slider: 'Getal raden', type: 'Antwoord typen', poll: 'Familie-poll (geen punten)', buzzer: 'Buzzer (hardop antwoorden)', list: 'Opsommen (zoveel mogelijk noemen)', whosaid: 'Wie zei dat? (antwoorden van spelers)', draw: 'Tekenen (één speler tekent, de rest raadt)', selfie: 'Selfie-opdracht (foto maken en stemmen)' };

  // Voorbeeldvragen: gebruikt zolang er nog geen eigen vragen in de database staan
  const DEMO = [
    { type: 'quiz', round: 'Opwarmer', text: 'In welk land is de traditie van de versierde kerstboom ontstaan?',
      answers: ['Duitsland', 'Noorwegen', 'Engeland', 'Verenigde Staten'], correct: [0], time_limit: 20, points: 'standard' },
    { type: 'truefalse', round: 'Opwarmer', text: 'Rudolf, het rendier met de rode neus, was een van de oorspronkelijke rendieren van de Kerstman.',
      answers: ['Waar', 'Niet waar'], correct: [1], time_limit: 15, points: 'standard' },
    { type: 'slider', round: 'Opwarmer', text: 'Hoeveel cadeaus krijg je in totaal in het liedje "The Twelve Days of Christmas"?',
      correct: [364], slider_min: 0, slider_max: 500, slider_step: 1, margin: 30, time_limit: 30, points: 'standard' },
    { type: 'type', round: 'Opwarmer', text: 'Hoe heet het rendier met de rode neus?',
      correct: ['Rudolf', 'Rudolph'], time_limit: 20, points: 'standard' },
    { type: 'quiz', round: 'Finale', text: 'Uit welk land komt de traditionele kerstpudding?',
      answers: ['Frankrijk', 'Engeland', 'België', 'Ierland'], correct: [1], time_limit: 20, points: 'double' }
  ];

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  window.KQ = {
    sb, cfg, SHAPES, shapeSvg, esc, norm, typeMatches, isClose, padSize, padDraw, padAdd, wordMask, normQuestion, listItems, TYPE_LABELS, DEMO, uid,
    $: (s, r = document) => r.querySelector(s),
    $$: (s, r = document) => Array.from(r.querySelectorAll(s))
  };
})();
