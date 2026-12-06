// Avatar-maker: selfie + kerstaccessoire + filter -> klein JPEG-plaatje (data-URL)
window.AvatarEditor = (() => {
  const S = 240, CX = 120, CY = 140, R = 86;
  const ACC = [['muts', 'Kerstmuts'], ['gewei', 'Rendier'], ['elf', 'Elf'], ['krans', 'Krans'], ['geen', 'Geen']];
  const FLT = [['normaal', 'Normaal'], ['strip', 'Stripboek'], ['warm', 'Kerstgloed'], ['vintage', 'Oude foto']];
  const COLORS = ['#c0392b', '#1e7a46', '#9a6200', '#2b62b8', '#8e44ad', '#d35400'];

  function open(container, { name = '', saved = null, onDone, onCancel }) {
    const st = { img: null, zoom: 1, ox: 0, oy: 0, acc: 'muts', flt: 'normaal', useSaved: !!saved };
    const color = COLORS[(name.charCodeAt(0) || 0) % COLORS.length];
    container.innerHTML = `<main class="pjoin avatared">
      <h1 class="ptitle">Kies je avatar</h1>
      <div class="avstage"><canvas id="avc" width="${S}" height="${S}" aria-label="Voorbeeld van je avatar"></canvas></div>
      <div class="row center wrap">
        <label class="btn filebtn">Selfie maken<input id="avcam" type="file" accept="image/*" capture="user" hidden></label>
        <label class="btn ghost filebtn">Foto kiezen<input id="avpick" type="file" accept="image/*" hidden></label>
      </div>
      <div id="avzoom" class="avzoom" hidden>
        <label>Inzoomen<input id="avz" type="range" min="1" max="3" step="0.01" value="1"></label>
        <p class="muted small">Sleep de foto om hem goed in het rondje te zetten.</p>
      </div>
      <p class="optlabel">Accessoire</p>
      <div class="opts" id="avacc">${ACC.map(([k, l]) => `<button type="button" data-acc="${k}" class="${k === st.acc ? 'sel' : ''}">${l}</button>`).join('')}</div>
      <p class="optlabel">Filter</p>
      <div class="opts" id="avflt">${FLT.map(([k, l]) => `<button type="button" data-flt="${k}" class="${k === st.flt ? 'sel' : ''}">${l}</button>`).join('')}</div>
      <button class="btn big" id="avok">Klaar, meedoen!</button>
      ${onCancel ? '<button class="btn ghost" id="avcancel">Annuleren</button>' : ''}
      <p id="averr" class="warn"></p>
    </main>`;
    const cv = container.querySelector('#avc'), ctx = cv.getContext('2d');
    const q = s => container.querySelector(s);
    let savedImg = null;
    if (saved) { savedImg = new Image(); savedImg.onload = draw; savedImg.src = saved; }

    function draw() {
      ctx.clearRect(0, 0, S, S);
      if (st.useSaved && savedImg && savedImg.complete) { ctx.drawImage(savedImg, 0, 0, S, S); return; }
      // achtergrond
      const g = ctx.createRadialGradient(CX, CY, 20, CX, CY, 170);
      g.addColorStop(0, '#24533d'); g.addColorStop(1, '#0b1a12');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      [[18, 30, 2], [52, 210, 1.6], [214, 120, 2], [200, 214, 1.4], [30, 120, 1.5], [222, 22, 1.8], [100, 228, 1.3]]
        .forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); });
      // foto (of initiaal) in een rondje
      const off = document.createElement('canvas'); off.width = off.height = R * 2;
      const o = off.getContext('2d');
      if (st.img) {
        const base = Math.max(R * 2 / st.img.width, R * 2 / st.img.height) * st.zoom;
        const w = st.img.width * base, h = st.img.height * base;
        o.drawImage(st.img, R - w / 2 + st.ox, R - h / 2 + st.oy, w, h);
        filter(o, R * 2, st.flt);
      } else {
        o.fillStyle = color; o.fillRect(0, 0, R * 2, R * 2);
        o.fillStyle = '#fff'; o.font = `800 ${R}px Fraunces, Georgia, serif`; o.textAlign = 'center'; o.textBaseline = 'middle';
        o.fillText((name.trim()[0] || '?').toUpperCase(), R, R + 6);
      }
      ctx.save(); ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(off, CX - R, CY - R);
      if (st.flt === 'warm') { const v = ctx.createRadialGradient(CX, CY, R * 0.5, CX, CY, R); v.addColorStop(0, 'rgba(255,170,60,0)'); v.addColorStop(1, 'rgba(120,30,0,.45)'); ctx.fillStyle = v; ctx.fillRect(0, 0, S, S); }
      ctx.restore();
      ctx.lineWidth = 6; ctx.strokeStyle = '#e8b84a'; ctx.beginPath(); ctx.arc(CX, CY, R + 2, 0, Math.PI * 2); ctx.stroke();
      accessory(ctx, st.acc);
    }

    function setImage(file) {
      if (!file) return;
      const img = new Image();
      img.onload = () => { st.img = img; st.zoom = 1; st.ox = 0; st.oy = 0; st.useSaved = false; q('#avz').value = 1; q('#avzoom').hidden = false; draw(); };
      img.onerror = () => { q('#averr').textContent = 'Deze foto kon niet gelezen worden. Probeer een andere.'; };
      img.src = URL.createObjectURL(file);
    }
    q('#avcam').onchange = e => setImage(e.target.files[0]);
    q('#avpick').onchange = e => setImage(e.target.files[0]);
    q('#avz').oninput = e => { st.zoom = Number(e.target.value); draw(); };
    container.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => {
      st.acc = b.dataset.acc; st.useSaved = false;
      container.querySelectorAll('[data-acc]').forEach(x => x.classList.toggle('sel', x === b)); draw();
    });
    container.querySelectorAll('[data-flt]').forEach(b => b.onclick = () => {
      st.flt = b.dataset.flt; st.useSaved = false;
      container.querySelectorAll('[data-flt]').forEach(x => x.classList.toggle('sel', x === b)); draw();
    });
    // slepen
    let drag = null;
    cv.addEventListener('pointerdown', e => { if (!st.img) return; drag = { x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      const k = S / cv.getBoundingClientRect().width;
      st.ox = drag.ox + (e.clientX - drag.x) * k; st.oy = drag.oy + (e.clientY - drag.y) * k; draw();
    });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => { drag = null; }));
    q('#avok').onclick = () => { draw(); onDone(cv.toDataURL('image/jpeg', 0.82)); };
    if (onCancel) q('#avcancel').onclick = onCancel;
    draw();
    if (document.fonts) document.fonts.ready.then(draw);
  }

  // ---------- filters ----------
  function filter(o, n, kind) {
    if (kind === 'normaal') return;
    const d = o.getImageData(0, 0, n, n), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      let r = p[i], g = p[i + 1], b = p[i + 2];
      if (kind === 'strip') {
        const l = (r + g + b) / 3;
        r = l + (r - l) * 1.6; g = l + (g - l) * 1.6; b = l + (b - l) * 1.6;      // meer kleur
        const lv = 5, st = 255 / (lv - 1);
        r = Math.round(r / st) * st; g = Math.round(g / st) * st; b = Math.round(b / st) * st; // posterize
      } else if (kind === 'warm') {
        r = r * 1.12 + 18; g = g * 1.03 + 6; b = b * 0.82;
      } else if (kind === 'vintage') {
        const tr = 0.393 * r + 0.769 * g + 0.189 * b, tg = 0.349 * r + 0.686 * g + 0.168 * b, tb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = tr * 0.9 + 10; g = tg * 0.9 + 8; b = tb * 0.85;
      }
      p[i] = Math.max(0, Math.min(255, r)); p[i + 1] = Math.max(0, Math.min(255, g)); p[i + 2] = Math.max(0, Math.min(255, b));
    }
    o.putImageData(d, 0, 0);
    if (kind === 'strip') {
      // stripboek-raster
      o.fillStyle = 'rgba(0,0,0,.12)';
      for (let y = 0; y < n; y += 5) for (let x = (y / 5) % 2 ? 2.5 : 0; x < n; x += 5) { o.beginPath(); o.arc(x, y, 0.9, 0, 7); o.fill(); }
    }
  }

  // ---------- accessoires (zelf getekend) ----------
  function accessory(c, kind) {
    c.save();
    if (kind === 'muts') {
      c.translate(CX, CY - R + 6); c.rotate(-0.12); c.scale(1, 0.82);
      c.fillStyle = '#d32f2f';
      c.beginPath(); c.moveTo(-74, 0);
      c.bezierCurveTo(-60, -70, 20, -96, 70, -70);
      c.bezierCurveTo(98, -56, 104, -24, 96, 8);
      c.lineTo(84, 6);
      c.bezierCurveTo(84, -20, 70, -40, 56, -34);
      c.bezierCurveTo(62, -20, 70, -8, 74, 0);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.15)';
      c.beginPath(); c.moveTo(20, -84); c.bezierCurveTo(60, -80, 90, -50, 92, 4); c.lineTo(84, 6); c.bezierCurveTo(80, -40, 60, -70, 20, -84); c.fill();
      fur(c, -86, -8, 172, 26);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(92, 14, 15, 0, 7); c.fill();
      c.fillStyle = '#e8e8e8'; c.beginPath(); c.arc(96, 18, 8, 0, 7); c.fill();
    } else if (kind === 'elf') {
      c.translate(CX, CY - R + 16); c.scale(1, 0.9);
      c.fillStyle = '#1e8a4c';
      c.beginPath(); c.moveTo(74, 0);
      c.bezierCurveTo(56, -52, 10, -84, -46, -64);
      c.bezierCurveTo(-34, -52, -56, -28, -74, 0);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.18)';
      c.beginPath(); c.moveTo(74, 0); c.bezierCurveTo(56, -52, 10, -84, -46, -64); c.bezierCurveTo(0, -66, 36, -40, 44, 0); c.closePath(); c.fill();
      c.fillStyle = '#c62828';
      c.beginPath(); c.moveTo(-84, -10);
      for (let x = -84; x < 84; x += 14) { c.lineTo(x + 7, 12); c.lineTo(x + 14, -10); }
      c.closePath(); c.fill();
      c.fillStyle = '#e8b84a'; c.beginPath(); c.arc(-50, -60, 11, 0, 7); c.fill();
      c.fillStyle = '#9a6200'; c.beginPath(); c.arc(-50, -55, 3, 0, 7); c.fill();
    } else if (kind === 'gewei') {
      c.strokeStyle = '#7a4a22'; c.lineCap = 'round'; c.lineJoin = 'round';
      [-1, 1].forEach(sx => {
        c.save(); c.translate(CX + sx * 44, CY - R + 14); c.scale(sx, 1);
        c.lineWidth = 11;
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(8, -30, 30, -50, 34, -96); c.stroke();
        c.lineWidth = 8;
        c.beginPath(); c.moveTo(12, -34); c.quadraticCurveTo(38, -40, 56, -64); c.stroke();
        c.beginPath(); c.moveTo(26, -62); c.quadraticCurveTo(10, -76, 6, -96); c.stroke();
        c.beginPath(); c.moveTo(32, -78); c.quadraticCurveTo(50, -84, 58, -104); c.stroke();
        c.restore();
        // oortje
        c.save(); c.translate(CX + sx * 80, CY - R + 34); c.rotate(sx * 0.9);
        c.fillStyle = '#8b5a2b'; c.beginPath(); c.ellipse(0, 0, 11, 22, 0, 0, 7); c.fill();
        c.fillStyle = '#d9a48a'; c.beginPath(); c.ellipse(0, 2, 5, 13, 0, 0, 7); c.fill();
        c.restore();
      });
      c.fillStyle = '#e53935'; c.beginPath(); c.arc(CX, CY + 18, 13, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(CX - 4, CY + 13, 4, 0, 7); c.fill();
    } else if (kind === 'krans') {
      for (let a = 0.15; a <= Math.PI - 0.15; a += 0.2) {
        const x = CX + Math.cos(a) * (R + 4), y = CY + Math.sin(a) * (R + 4);
        c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2);
        holly(c, 0, 0, a * 3);
        c.restore();
      }
      for (let a = 0.3; a < Math.PI; a += 0.42) {
        c.fillStyle = '#d32f2f'; c.beginPath(); c.arc(CX + Math.cos(a) * (R + 10), CY + Math.sin(a) * (R + 10), 6, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(CX + Math.cos(a) * (R + 10) - 2, CY + Math.sin(a) * (R + 10) - 2, 2, 0, 7); c.fill();
      }
      // strikje bovenaan
      c.fillStyle = '#d32f2f';
      c.translate(CX, CY - R - 4);
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-30, -26, -44, 8, -6, 4); c.fill();
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(30, -26, 44, 8, 6, 4); c.fill();
      c.beginPath(); c.moveTo(-4, 2); c.lineTo(-18, 28); c.lineTo(-8, 26); c.lineTo(0, 6); c.lineTo(8, 26); c.lineTo(18, 28); c.lineTo(4, 2); c.fill();
      c.fillStyle = '#a61f1f'; c.beginPath(); c.arc(0, 1, 6, 0, 7); c.fill();
    }
    c.restore();
  }
  function fur(c, x, y, w, h) {
    c.fillStyle = '#f6f6f2';
    c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, h / 2) : c.rect(x, y, w, h); c.fill();
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(x + 8 + i * (w - 16) / 13, y + (i % 2 ? 6 : h - 6), 7, 0, 7); c.fill(); }
  }
  function holly(c, x, y, seed) {
    c.fillStyle = Math.sin(seed) > 0 ? '#1e7a46' : '#2a9457';
    c.beginPath(); c.ellipse(x - 8, y, 13, 6, 0.3, 0, 7); c.fill();
    c.beginPath(); c.ellipse(x + 8, y, 13, 6, -0.3, 0, 7); c.fill();
  }

  return { open };
})();
