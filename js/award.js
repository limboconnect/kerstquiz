// Oorkondes: titels toekennen en tekenen (gebruikt door tv en telefoon)
(() => {
  const AVC = ['#c0392b', '#1e7a46', '#9a6200', '#2b62b8', '#8e44ad', '#d35400'];

  // list: [{ id, name, score, rank, stats: { correct, answered, maxStreak, fastest, buzz } }]
  function compute(list) {
    const year = new Date().getFullYear();
    const out = {};
    const n = list.length;
    list.forEach(p => {
      const st = p.stats || {};
      const base = `${p.score} punten · ${st.correct || 0} ${st.correct === 1 ? 'vraag' : 'vragen'} goed`;
      if (p.rank === 1) out[p.id] = { title: 'Kerstkampioen ' + year, sub: base };
      else if (p.rank === 2) out[p.id] = { title: 'Zilveren Rendier', sub: base };
      else if (p.rank === 3) out[p.id] = { title: 'Bronzen Bel', sub: base };
    });
    let rest = list.filter(p => !out[p.id]);
    const take = (title, pick, sub) => {
      const cands = rest.filter(p => pick(p) != null);
      if (!cands.length) return;
      cands.sort((a, b) => pick(a) - pick(b));
      const p = cands[0];
      out[p.id] = { title, sub: sub(p) };
      rest = rest.filter(x => x !== p);
    };
    const S = p => p.stats || {};
    if (n >= 5) take('Rode Lantaarn', p => p.rank === n ? 0 : null, () => 'Iemand moet het doen. Volgend jaar beter!');
    take('Snelste Vinger', p => S(p).fastest ?? null, p => `Goed antwoord in ${(S(p).fastest / 1000).toFixed(1).replace('.', ',')} seconden`);
    take('Vuurvreter', p => S(p).maxStreak >= 2 ? -S(p).maxStreak : null, p => `${S(p).maxStreak} vragen op rij goed`);
    take('Buzzerkampioen', p => S(p).buzz >= 1 ? -S(p).buzz : null, p => `${S(p).buzz}× als eerste goed gebuzzerd`);
    take('Scherpschutter', p => S(p).correct >= 1 ? -S(p).correct : null, p => `${S(p).correct} vragen goed`);
    take('Doorzetter', p => S(p).answered >= 1 ? -S(p).answered : null, p => `${S(p).answered} keer een antwoord gegeven`);
    rest.forEach(p => { out[p.id] = { title: 'Gezelligheidsprijs', sub: 'Zonder jou was het half zo leuk' }; });
    list.forEach(p => { out[p.id].rank = p.rank; out[p.id].score = p.score; out[p.id].name = p.name; });
    return out;
  }

  function loadImg(src) {
    return new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  }
  function fit(ctx, text, font, size, max) {
    let s = size;
    do { ctx.font = font.replace('{s}', s); s -= 4; } while (ctx.measureText(text).width > max && s > 20);
  }
  function holly(ctx, x, y, flip) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -1 : 1, 1);
    ctx.fillStyle = '#1e6b44';
    [[-0.5, 0], [0.6, 0.25]].forEach(([r, dy]) => {
      ctx.save(); ctx.rotate(r); ctx.translate(0, dy * 40);
      ctx.beginPath(); ctx.ellipse(48, 0, 50, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    ctx.fillStyle = '#c0392b';
    [[8, -6], [24, 6], [6, 16]].forEach(([bx, by]) => { ctx.beginPath(); ctx.arc(bx, by, 11, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
  }

  // a = { name, title, sub, rank, avatar, quizName, date }
  async function draw(a) {
    try { await document.fonts?.ready; await document.fonts?.load('800 80px Fraunces'); } catch (e) { }
    const W = 1080, H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const serif = 'Fraunces, Georgia, serif', sans = 'Inter, system-ui, sans-serif';
    const g = x.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 900);
    g.addColorStop(0, '#fdf7e6'); g.addColorStop(1, '#ecd9a8');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // randen
    x.strokeStyle = '#1e4d36'; x.lineWidth = 26; x.strokeRect(34, 34, W - 68, H - 68);
    x.strokeStyle = '#c9a23a'; x.lineWidth = 4; x.strokeRect(66, 66, W - 132, H - 132);
    x.lineWidth = 2; x.strokeRect(78, 78, W - 156, H - 156);
    holly(x, 110, 110, false); holly(x, W - 110, 110, true); holly(x, 110, H - 110, false); holly(x, W - 110, H - 110, true);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#1e4d36'; x.font = `800 112px ${serif}`;
    x.fillText('OORKONDE', W / 2, 232);
    x.fillStyle = '#a87a10'; x.font = `700 30px ${sans}`;
    x.fillText('K E R S T Q U I Z   ·   V I L L A   L E M M E N S', W / 2, 286);
    // avatar
    const cx = W / 2, cy = 480, r = 140;
    const img = await loadImg(a.avatar);
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.closePath(); x.clip();
    if (img) x.drawImage(img, cx - r, cy - r, r * 2, r * 2);
    else { x.fillStyle = AVC[(a.name.charCodeAt(0) || 0) % AVC.length]; x.fillRect(cx - r, cy - r, r * 2, r * 2);
      x.fillStyle = '#fff'; x.font = `800 150px ${serif}`; x.textBaseline = 'middle'; x.fillText((a.name[0] || '?').toUpperCase(), cx, cy + 8); x.textBaseline = 'alphabetic'; }
    x.restore();
    x.strokeStyle = '#c9a23a'; x.lineWidth = 12; x.beginPath(); x.arc(cx, cy, r + 4, 0, Math.PI * 2); x.stroke();
    // medaille
    if (a.rank <= 3) {
      const col = ['#e8b84a', '#c9ced6', '#cd7f32'][a.rank - 1];
      x.fillStyle = col; x.strokeStyle = '#7a5a10'; x.lineWidth = 5;
      x.beginPath(); x.arc(cx + 112, cy + 104, 50, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = '#3b2a05'; x.font = `800 56px ${serif}`; x.textBaseline = 'middle'; x.fillText(String(a.rank), cx + 112, cy + 108); x.textBaseline = 'alphabetic';
    }
    x.fillStyle = '#5b4a2a'; x.font = `italic 400 40px ${serif}`;
    x.fillText('uitgereikt aan', W / 2, 700);
    x.fillStyle = '#8e1f14'; fit(x, a.name, `800 {s}px ${serif}`, 120, W - 260);
    x.fillText(a.name, W / 2, 815);
    // lint met titel
    const ry = 870, rh = 110;
    x.fillStyle = '#8e1f14';
    x.beginPath(); x.moveTo(110, ry + 20); x.lineTo(190, ry + 20); x.lineTo(190, ry + rh + 20); x.lineTo(110, ry + rh + 20); x.lineTo(145, ry + 20 + rh / 2); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(W - 110, ry + 20); x.lineTo(W - 190, ry + 20); x.lineTo(W - 190, ry + rh + 20); x.lineTo(W - 110, ry + rh + 20); x.lineTo(W - 145, ry + 20 + rh / 2); x.closePath(); x.fill();
    x.fillStyle = '#c0392b'; x.fillRect(170, ry, W - 340, rh);
    x.fillStyle = '#fff'; fit(x, a.title, `800 {s}px ${serif}`, 66, W - 400);
    x.textBaseline = 'middle'; x.fillText(a.title, W / 2, ry + rh / 2 + 4); x.textBaseline = 'alphabetic';
    x.fillStyle = '#2b2a22'; fit(x, a.sub || '', `600 {s}px ${sans}`, 38, W - 240);
    x.fillText(a.sub || '', W / 2, 1060);
    x.fillStyle = '#6b5a35'; x.font = `500 30px ${sans}`;
    x.fillText([a.quizName, a.date].filter(Boolean).join('  ·  '), W / 2, 1180);
    return c;
  }

  window.KQAward = { compute, draw };
})();
