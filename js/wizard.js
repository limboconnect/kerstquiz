// Import-wizard: maakt automatisch vragen van foto's en YouTube-links
window.KQWizard = (() => {
  const { sb, cfg, esc, uid, SHAPES, shapeSvg, $, $$ } = KQ;
  const NOW = new Date().getFullYear();
  const FALLBACK_ARTISTS = ['Mariah Carey', 'Wham!', 'Michael Bublé', 'Band Aid', 'Chris Rea', "Shakin' Stevens", 'Ariana Grande',
    'Brenda Lee', 'José Feliciano', 'Frans Bauer', 'Elvis Presley', 'Bing Crosby', 'Bobby Helms', 'Dean Martin'];
  const FALLBACK_SONGS = ['Last Christmas', 'All I Want for Christmas Is You', 'Jingle Bell Rock', 'Driving Home for Christmas', 'Feliz Navidad',
    'Let It Snow!', "Do They Know It's Christmas?", "Rockin' Around the Christmas Tree", 'Santa Tell Me', 'White Christmas', 'Merry Christmas Everyone'];

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const ytId = url => { const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null; };
  const toSec = v => { v = String(v ?? '').trim(); if (!v) return null; const p = v.split(':').map(Number); if (p.some(isNaN)) return null; return p.reduce((a, b) => a * 60 + b, 0); };
  const fmtSec = n => n == null ? '' : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

  // ---------- EXIF-datum uit JPEG ----------
  async function exifDate(file) {
    try {
      const buf = await file.slice(0, 256 * 1024).arrayBuffer();
      const v = new DataView(buf);
      if (v.getUint16(0) !== 0xFFD8) return null;
      let o = 2;
      while (o < v.byteLength - 10) {
        const m = v.getUint16(o), len = v.getUint16(o + 2);
        if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
          const t = o + 10, le = v.getUint16(t) === 0x4949;
          const g16 = p => v.getUint16(p, le), g32 = p => v.getUint32(p, le);
          const ifd = off => { const n = g16(t + off), out = {}; for (let i = 0; i < n; i++) { const e = t + off + 2 + i * 12; out[g16(e)] = { count: g32(e + 4), val: g32(e + 8), pos: e + 8 }; } return out; };
          const str = en => { const p = en.count > 4 ? t + en.val : en.pos; let s = ''; for (let i = 0; i < en.count - 1 && p + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(p + i)); return s; };
          const i0 = ifd(g32(t + 4));
          let d = null;
          if (i0[0x8769]) { const ex = ifd(i0[0x8769].val); if (ex[0x9003]) d = str(ex[0x9003]); }
          if (!d && i0[0x0132]) d = str(i0[0x0132]);
          const mm = d && d.match(/^(\d{4}):(\d{2})/);
          return mm && +mm[1] > 1900 ? { year: +mm[1], month: +mm[2] } : null;
        }
        if ((m & 0xFF00) !== 0xFF00) break;
        o += 2 + len;
      }
    } catch (e) { }
    return null;
  }

  // ---------- YouTube-titel en artiest ----------
  async function ytInfo(id) {
    const url = 'https://www.youtube.com/watch?v=' + id;
    for (const api of [`https://noembed.com/embed?url=${encodeURIComponent(url)}`, `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`]) {
      try { const r = await fetch(api); if (r.ok) { const j = await r.json(); if (j.title) return j; } } catch (e) { }
    }
    return { title: '', author_name: '' };
  }
  function splitTitle(title, author) {
    let t = String(title || '')
      .replace(/\s*[(\[][^)\]]*(official|video|audio|lyric|lyrics|hd|4k|remaster|live|clip|visuali[sz]er|music)[^)\]]*[)\]]/gi, '')
      .replace(/\s*\|.*$/, '').replace(/\s+(ft|feat)\.?\s.*$/i, '').trim();
    const parts = t.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) return { artist: parts[0].trim(), song: parts.slice(1).join(' - ').replace(/["“”]/g, '').trim() };
    return { artist: String(author || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim(), song: t.replace(/["“”]/g, '') };
  }

  // ---------- ID3-tags (titel/artiest) uit mp3 ----------
  async function id3(file) {
    try {
      const buf = new Uint8Array(await file.slice(0, 128 * 1024).arrayBuffer());
      if (String.fromCharCode(buf[0], buf[1], buf[2]) !== 'ID3') return {};
      const ver = buf[3], size = (buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9];
      let o = 10; const out = {};
      const dec = (b) => {
        const enc = b[0], body = b.subarray(1);
        if (enc === 1 || enc === 2) return new TextDecoder(enc === 1 ? 'utf-16' : 'utf-16be').decode(body).replace(/\0/g, '').trim();
        return new TextDecoder(enc === 3 ? 'utf-8' : 'latin1').decode(body).replace(/\0/g, '').trim();
      };
      while (o < Math.min(size + 10, buf.length - 10)) {
        const id = String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
        if (!/^[A-Z0-9]{4}$/.test(id)) break;
        const len = ver === 4 ? (buf[o + 4] << 21) | (buf[o + 5] << 14) | (buf[o + 6] << 7) | buf[o + 7]
          : (buf[o + 4] << 24) | (buf[o + 5] << 16) | (buf[o + 6] << 8) | buf[o + 7];
        if (id === 'TIT2') out.song = dec(buf.subarray(o + 10, o + 10 + len));
        if (id === 'TPE1') out.artist = dec(buf.subarray(o + 10, o + 10 + len));
        o += 10 + len;
      }
      return out;
    } catch (e) { return {}; }
  }
  function mediaDuration(url, kind) {
    return new Promise(res => {
      const el = document.createElement(kind);
      el.preload = 'metadata';
      el.onloadedmetadata = () => res(isFinite(el.duration) ? Math.floor(el.duration) : null);
      el.onerror = () => res(null);
      el.src = url;
      setTimeout(() => res(null), 6000);
    });
  }
  const MAX_MB = 45;

  // ---------- Wizard ----------
  function open(app, { startPos = 0, onDone, onCancel, quizId = null }) {
    let items = [];
    const names = () => ($('#wnames')?.value ?? localStorage.getItem('kq_names') ?? '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
    stepOne();

    function stepOne(msg = '') {
      app.innerHTML = `<main class="admin narrow wizard">
        <h1 class="title">Import-wizard</h1>
        <p class="muted">Kies foto's en plak YouTube-links. De wizard bedenkt de vragen, daarna kijk je ze na.</p>
        <section class="card">
          <h2>1. Familienamen</h2>
          <p class="muted small">Eén naam per regel. Die worden gebruikt als antwoorden bij "Wie staat er op de foto?".</p>
          <textarea id="wnames" rows="5" placeholder="Opa&#10;Oma&#10;Ilja&#10;…">${esc(localStorage.getItem('kq_names') || '')}</textarea>
        </section>
        <section class="card">
          <h2>2. Foto's</h2>
          <label class="drop" id="wdrop"><input id="wfiles" type="file" accept="image/*" multiple hidden>
            <b>Klik of sleep foto's hierheen</b><span class="muted small" id="wfcount">Nog geen foto's gekozen</span></label>
          <p class="muted small">Staat de datum in de foto (de meeste telefoonfoto's), dan maakt de wizard ook "In welk jaar is deze foto gemaakt?".</p>
        </section>
        <section class="card">
          <h2>3. YouTube-links</h2>
          <textarea id="wlinks" rows="5" placeholder="https://www.youtube.com/watch?v=…&#10;https://youtu.be/…"></textarea>
          <p class="muted small">Eén link per regel. Titel en artiest worden automatisch opgezocht voor "Wie zingt dit?" en "Hoe heet dit nummer?".</p>
        </section>
        <section class="card">
          <h2>4. Eigen muziek en filmpjes</h2>
          <label class="drop" id="wmdrop"><input id="wmedia" type="file" accept="audio/*,video/*" multiple hidden>
            <b>Klik of sleep mp3's en video's hierheen</b><span class="muted small" id="wmcount">Nog niets gekozen</span></label>
          <p class="muted small">Maximaal ${MAX_MB} MB per bestand. Bij mp3's worden titel en artiest uit het bestand gelezen (of uit de bestandsnaam "Artiest - Titel.mp3").</p>
        </section>
        ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
        <div class="row wrap"><button class="btn big" id="wgo">Vragen maken</button><button class="btn ghost" id="wcancel">Annuleren</button></div>
      </main>`;
      let files = [];
      const setFiles = fl => { files = Array.from(fl).filter(f => f.type.startsWith('image/')); $('#wfcount').textContent = files.length ? `${files.length} foto's gekozen` : "Nog geen foto's gekozen"; };
      $('#wfiles').onchange = e => setFiles(e.target.files);
      let media = [];
      const setMedia = fl => {
        const all = Array.from(fl).filter(f => /^(audio|video)\//.test(f.type));
        const big = all.filter(f => f.size > MAX_MB * 1024 * 1024);
        media = all.filter(f => f.size <= MAX_MB * 1024 * 1024);
        $('#wmcount').textContent = (media.length ? `${media.length} bestand(en) gekozen` : 'Nog niets gekozen') + (big.length ? ` · ${big.length} te groot (>${MAX_MB} MB) overgeslagen` : '');
      };
      $('#wmedia').onchange = e => setMedia(e.target.files);
      const md = $('#wmdrop');
      md.addEventListener('dragover', e => { e.preventDefault(); md.classList.add('over'); });
      md.addEventListener('dragleave', () => md.classList.remove('over'));
      md.addEventListener('drop', e => { e.preventDefault(); md.classList.remove('over'); setMedia(e.dataTransfer.files); });
      const dz = $('#wdrop');
      dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('over'));
      dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); setFiles(e.dataTransfer.files); });
      $('#wcancel').onclick = onCancel;
      $('#wgo').onclick = async () => {
        localStorage.setItem('kq_names', $('#wnames').value);
        const links = $('#wlinks').value.split(/\s+/).map(ytId).filter(Boolean);
        if (!files.length && !links.length && !media.length) return stepOne('Kies minstens één foto, YouTube-link of eigen bestand.');
        $('#wgo').disabled = true; $('#wgo').textContent = 'Bezig met analyseren…';
        const nm = names();
        items = [];
        for (const f of files) {
          const d = await exifDate(f);
          const kind = nm.length >= 2 ? 'wie' : d ? 'jaar' : 'wie';
          items.push({ src: 'foto', file: f, preview: URL.createObjectURL(f), year: d?.year || null, kind, person: '',
            text: kind === 'jaar' ? 'In welk jaar is deze foto gemaakt?' : 'Wie staat er op deze foto?' });
          // tweede vraag bij dezelfde foto als er een datum is
          if (d && kind === 'wie') items.push({ src: 'foto', file: f, preview: items[items.length - 1].preview, year: d.year, kind: 'jaar', text: 'In welk jaar is deze foto gemaakt?', shared: true, skip: true });
        }
        const infos = await Promise.all(links.map(ytInfo));
        links.forEach((id, i) => {
          const sp = splitTitle(infos[i].title, infos[i].author_name);
          const url = $('#wlinks').value.split(/\s+/).find(l => ytId(l) === id) || '';
          const t = url.match(/[?&](?:t|start)=(\d+)/);
          const start = t ? Number(t[1]) : 30;
          items.push({ src: 'yt', id, artist: sp.artist, song: sp.song, start, len: 20, kind: sp.artist ? 'zingt' : 'nummer',
            text: sp.artist ? 'Wie zingt dit?' : 'Hoe heet dit nummer?', fullTitle: infos[i].title });
        });
        for (const f of media) {
          const isVideo = f.type.startsWith('video/');
          const url = URL.createObjectURL(f);
          const dur = await mediaDuration(url, isVideo ? 'video' : 'audio');
          if (isVideo) {
            items.push({ src: 'video', file: f, preview: url, dur, start: 0, len: Math.min(dur || 20, 30), kind: nm.length >= 2 ? 'wie' : 'eigen', person: '',
              text: nm.length >= 2 ? 'Wie zie je in dit filmpje?' : 'Wat gebeurt er in dit filmpje?', custom: ['', '', '', ''] });
          } else {
            const tag = await id3(f);
            const fromName = splitTitle(f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), '');
            const artist = tag.artist || (fromName.artist && fromName.song ? fromName.artist : '');
            const song = tag.song || fromName.song || '';
            items.push({ src: 'audio', file: f, preview: url, dur, start: dur && dur > 60 ? 30 : 0, len: Math.min(dur || 20, 20), artist, song,
              kind: artist ? 'zingt' : 'nummer', text: artist ? 'Wie zingt dit?' : 'Hoe heet dit nummer?', custom: ['', '', '', ''] });
          }
        }
        stepTwo();
      };
    }

    function cardHtml(it, i) {
      const nm = names();
      let fields = '';
      if (it.src === 'foto') {
        const kinds = [['wie', 'Wie staat er op de foto?'], ['jaar', 'In welk jaar?'], ['skip', 'Overslaan']];
        fields = `<label>Soort vraag<select data-f="kind">${kinds.map(([k, l]) => `<option value="${k}" ${(it.skip ? 'skip' : it.kind) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          ${!it.skip && it.kind === 'wie' ? `<label>Wie staat erop?<select data-f="person"><option value="">Kies…</option>${nm.map(n => `<option ${it.person === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
            ${nm.length < 2 ? '<p class="warn small">Vul bij stap 1 minstens 2 namen in.</p>' : ''}` : ''}
          ${!it.skip && it.kind === 'jaar' ? `<label>Jaartal${it.year ? ' <small class="muted">(uit de foto)</small>' : ''}<input data-f="year" type="number" min="1900" max="${NOW}" value="${it.year || ''}"></label>` : ''}`;
      } else {
        const kinds = [['zingt', 'Wie zingt dit?'], ['nummer', 'Hoe heet dit nummer?'], ['skip', 'Overslaan']];
        fields = `<label>Soort vraag<select data-f="kind">${kinds.map(([k, l]) => `<option value="${k}" ${(it.skip ? 'skip' : it.kind) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <div class="grid3"><label>Artiest<input data-f="artist" value="${esc(it.artist)}"></label><label>Nummer<input data-f="song" value="${esc(it.song)}"></label></div>
          <div class="grid3"><label>Begin (m:ss)<input data-f="start" value="${fmtSec(it.start)}"></label><label>Duur (sec)<input data-f="len" type="number" min="5" max="120" value="${it.len}"></label></div>
          ${it.fullTitle ? `<p class="muted small">YouTube: ${esc(it.fullTitle)}</p>` : '<p class="warn small">Titel niet gevonden, vul artiest en nummer zelf in.</p>'}`;
      }
      if (it.src === 'audio' || it.src === 'video') {
        const kinds = it.src === 'audio' ? [['zingt', 'Wie zingt dit?'], ['nummer', 'Hoe heet dit nummer?'], ['eigen', 'Eigen vraag'], ['skip', 'Overslaan']]
          : [['wie', 'Wie zie je in dit filmpje?'], ['eigen', 'Eigen vraag'], ['skip', 'Overslaan']];
        const k = it.skip ? 'skip' : it.kind;
        fields = `<label>Soort vraag<select data-f="kind">${kinds.map(([v, l]) => `<option value="${v}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          ${!it.skip && (k === 'zingt' || k === 'nummer') ? `<div class="grid3"><label>Artiest<input data-f="artist" value="${esc(it.artist)}"></label><label>Nummer<input data-f="song" value="${esc(it.song)}"></label></div>` : ''}
          ${!it.skip && k === 'wie' ? `<label>Wie zie je?<select data-f="person"><option value="">Kies…</option>${nm.map(n => `<option ${it.person === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
          ${!it.skip && k === 'eigen' ? `<p class="muted small">Eerste antwoord is het goede; de volgorde wordt gehusseld.</p>${[0, 1, 2, 3].map(j => `<input class="cust" data-c="${j}" value="${esc(it.custom[j])}" placeholder="${j ? 'Fout antwoord' + (j > 1 ? ' (optioneel)' : '') : 'Goed antwoord'}">`).join('')}` : ''}
          ${!it.skip ? `<div class="grid3"><label>Begin (m:ss)<input data-f="start" value="${fmtSec(it.start)}"></label><label>Duur (sec)<input data-f="len" type="number" min="3" max="180" value="${it.len}"></label></div>
          <p class="muted small">${esc(it.file.name)}${it.dur ? ` · ${fmtSec(it.dur)}` : ''} · ${(it.file.size / 1048576).toFixed(1)} MB</p>` : ''}`;
        const prev = it.src === 'video' ? `<video src="${it.preview}#t=${it.start || 0.5}" muted playsinline preload="metadata"></video>` : `<img src="img/pack/noten.svg" alt="">`;
        return `<li class="card wcard ${it.skip ? 'skipped' : ''}" data-i="${i}">${prev}
          <div class="wfields">${it.skip ? '' : `<label>Vraag<input data-f="text" value="${esc(it.text)}"></label>`}${fields}
          ${it.src === 'audio' && !it.skip ? `<audio controls preload="none" src="${it.preview}"></audio>` : ''}</div></li>`;
      }
      const thumb = it.src === 'foto' ? it.preview : `https://i.ytimg.com/vi/${it.id}/mqdefault.jpg`;
      return `<li class="card wcard ${it.skip ? 'skipped' : ''}" data-i="${i}">
        <img src="${thumb}" alt="">
        <div class="wfields">
          ${it.skip ? '' : `<label>Vraag<input data-f="text" value="${esc(it.text)}"></label>`}
          ${fields}
        </div></li>`;
    }

    function stepTwo(msg = '') {
      const active = items.filter(it => !it.skip).length;
      app.innerHTML = `<main class="admin wizard">
        <header class="abar"><h1 class="title">Nakijken (${active} vragen)</h1>
          <div class="row wrap"><button class="btn ghost" id="wback">Terug</button></div></header>
        <p class="muted">Controleer de vragen. Foute antwoorden worden automatisch gekozen: andere familienamen, andere artiesten en bekende kerstnummers.</p>
        <ol class="wlist">${items.map(cardHtml).join('')}</ol>
        <section class="card">
          <div class="grid3">
            <label>Tijd per vraag<select id="wtime">${[10, 15, 20, 30, 45].map(t => `<option ${t === 20 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="chk"><input type="checkbox" id="wshuffle" checked> Vragen door elkaar husselen</label>
            <label class="chk"><input type="checkbox" id="wpixel" checked> "Wie staat erop?"-foto's beginnen wazig</label>
          </div>
          ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
          <button class="btn big" id="wsave">${active} vragen toevoegen</button>
          <p id="wprog" class="muted small"></p>
        </section>
      </main>`;
      $('#wback').onclick = () => stepOne();
      $$('.wcard .cust').forEach(el => el.addEventListener('input', () => { items[el.closest('.wcard').dataset.i].custom[el.dataset.c] = el.value; }));
      $$('.wcard [data-f]').forEach(el => {
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => {
          const it = items[el.closest('.wcard').dataset.i], f = el.dataset.f;
          if (f === 'kind') {
            it.skip = el.value === 'skip';
            if (!it.skip) {
              it.kind = el.value;
              it.text = it.kind === 'eigen' ? (it.src === 'video' ? 'Wat gebeurt er in dit filmpje?' : 'Wat hoor je?')
                : it.kind === 'wie' && it.src === 'video' ? 'Wie zie je in dit filmpje?'
                : { wie: 'Wie staat er op deze foto?', jaar: 'In welk jaar is deze foto gemaakt?', zingt: 'Wie zingt dit?', nummer: 'Hoe heet dit nummer?' }[it.kind];
            }
            stepTwo();
          } else if (f === 'start') it.start = toSec(el.value) ?? 0;
          else if (f === 'len' || f === 'year') it[f] = Number(el.value) || null;
          else it[f] = el.value;
        });
      });
      $('#wsave').onclick = save;
    }

    function buildRow(it, all, time) {
      const nm = names();
      const base = { text: it.text.trim(), time_limit: time, points: 'standard', image_url: null, video_url: null, video_start: null, video_end: null,
        slider_min: null, slider_max: null, slider_step: null, margin: 0 };
      if (it.src === 'foto' && it.kind === 'wie') {
        if (!it.person) throw new Error('Kies bij elke "Wie staat erop?"-foto de juiste persoon.');
        const others = shuffle(nm.filter(n => n !== it.person)).slice(0, 3);
        if (!others.length) throw new Error('Vul minstens 2 familienamen in.');
        const answers = shuffle([it.person, ...others]);
        return { ...base, round: "Wie is dat?", type: 'quiz', answers, correct: [answers.indexOf(it.person)] };
      }
      if (it.src === 'foto' && it.kind === 'jaar') {
        if (!it.year || it.year < 1900 || it.year > NOW) throw new Error('Vul bij elke jaartal-vraag een geldig jaar in.');
        const min = Math.max(1900, it.year - rand(6, 15)), max = Math.min(NOW, it.year + rand(4, 12));
        return { ...base, round: 'Fotojaren', type: 'slider', answers: [], correct: [it.year], slider_min: min, slider_max: Math.max(max, it.year + 1), slider_step: 1, margin: 1, time_limit: Math.max(time, 20) };
      }
      if (it.src === 'audio' || it.src === 'video') {
        const start = it.start || 0;
        const media = { media_type: it.src, video_start: start, video_end: start + (it.len || 20) };
        if (it.kind === 'wie') {
          if (!it.person) throw new Error('Kies bij elk filmpje met "Wie zie je?" de juiste persoon.');
          const others = shuffle(nm.filter(n => n !== it.person)).slice(0, 3);
          if (!others.length) throw new Error('Vul minstens 2 familienamen in.');
          const answers = shuffle([it.person, ...others]);
          return { ...base, ...media, round: 'Filmpjes', type: 'quiz', answers, correct: [answers.indexOf(it.person)] };
        }
        if (it.kind === 'eigen') {
          const good = (it.custom[0] || '').trim(), wrong = it.custom.slice(1).map(x => (x || '').trim()).filter(Boolean);
          if (!good || !wrong.length) throw new Error('Vul bij elke eigen vraag een goed en minstens één fout antwoord in.');
          const answers = shuffle([good, ...wrong]);
          return { ...base, ...media, round: it.src === 'video' ? 'Filmpjes' : 'Muziek', type: 'quiz', answers, correct: [answers.indexOf(good)] };
        }
        const key = it.kind === 'zingt' ? 'artist' : 'song';
        const val = (it[key] || '').trim();
        if (!val) throw new Error(`Vul bij elk muziekbestand ${key === 'artist' ? 'de artiest' : 'de titel'} in.`);
        const fb = key === 'artist' ? FALLBACK_ARTISTS : FALLBACK_SONGS;
        const pool = [...new Set([...all.filter(x => x !== it && x[key]).map(x => x[key]), ...shuffle(fb)])].filter(a => a.toLowerCase() !== val.toLowerCase());
        const answers = shuffle([val, ...pool.slice(0, 3)]);
        return { ...base, ...media, round: 'Muziek', type: 'quiz', answers, correct: [answers.indexOf(val)] };
      }
      // YouTube
      const start = it.start || 0, end = start + (it.len || 20);
      const video = { video_url: 'https://www.youtube.com/watch?v=' + it.id, video_start: start, video_end: end, media_type: 'audio' };
      if (it.kind === 'zingt') {
        if (!it.artist) throw new Error('Vul bij elke "Wie zingt dit?" de artiest in.');
        const pool = [...new Set([...all.filter(x => x.src === 'yt' && x.artist && x.artist !== it.artist).map(x => x.artist), ...shuffle(FALLBACK_ARTISTS)])].filter(a => a.toLowerCase() !== it.artist.toLowerCase());
        const answers = shuffle([it.artist, ...pool.slice(0, 3)]);
        return { ...base, ...video, round: 'Muziek', type: 'quiz', answers, correct: [answers.indexOf(it.artist)] };
      }
      if (!it.song) throw new Error('Vul bij elke "Hoe heet dit nummer?" de titel in.');
      const pool = [...new Set([...all.filter(x => x.src === 'yt' && x.song && x.song !== it.song).map(x => x.song), ...shuffle(FALLBACK_SONGS)])].filter(s => s.toLowerCase() !== it.song.toLowerCase());
      const answers = shuffle([it.song, ...pool.slice(0, 3)]);
      return { ...base, ...video, round: 'Muziek', type: 'quiz', answers, correct: [answers.indexOf(it.song)] };
    }

    async function save() {
      const time = Number($('#wtime').value), doShuffle = $('#wshuffle').checked, doPixel = $('#wpixel').checked;
      let todo = items.filter(it => !it.skip);
      if (!todo.length) return stepTwo('Er staan geen vragen aan.');
      let rows;
      try { rows = todo.map(it => ({ it, row: buildRow(it, items, time) })); } catch (e) { return stepTwo(e.message); }
      if (doPixel) rows.forEach(r => { if (r.it.src === 'foto' && r.it.kind === 'wie') r.row.effect = 'pixel'; });
      if (doShuffle) rows = shuffle(rows);
      const btn = $('#wsave'), prog = $('#wprog');
      btn.disabled = true;
      const uploaded = new Map();
      try {
        for (const [n, r] of rows.entries()) {
          if (r.it.src === 'foto') {
            if (!uploaded.has(r.it.file)) {
              prog.textContent = `Foto ${uploaded.size + 1} uploaden…`;
              uploaded.set(r.it.file, await uploadPhoto(r.it.file));
            }
            r.row.image_url = uploaded.get(r.it.file);
          }
          if (r.it.src === 'audio' || r.it.src === 'video') {
            prog.textContent = `${r.it.src === 'video' ? 'Filmpje' : 'Muziek'} uploaden: ${r.it.file.name} (${(r.it.file.size / 1048576).toFixed(1)} MB)…`;
            r.row.media_url = await uploadMedia(r.it.file);
          }
          r.row.position = startPos + n;
          if (quizId) r.row.quiz_id = quizId;
        }
        prog.textContent = 'Vragen opslaan…';
        const { error } = await sb.from('questions').insert(rows.map(r => r.row));
        if (error) throw error;
        onDone(`${rows.length} vragen toegevoegd.`);
      } catch (e) {
        btn.disabled = false;
        prog.textContent = '';
        stepTwo('Opslaan mislukt: ' + (e.message || e));
      }
    }
  }

  async function uploadMedia(file) {
    const ext = (file.name.match(/\.([a-z0-9]{2,4})$/i) || [, file.type.startsWith('video/') ? 'mp4' : 'mp3'])[1].toLowerCase();
    const path = `media/${uid()}.${ext}`;
    const { error } = await sb.storage.from(cfg.bucket).upload(path, file, { contentType: file.type || 'application/octet-stream' });
    if (error) throw error;
    return sb.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl;
  }

  async function uploadPhoto(file) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Kon een foto niet lezen')); i.src = URL.createObjectURL(file); });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    const path = `img/${uid()}.jpg`;
    const { error } = await sb.storage.from(cfg.bucket).upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return sb.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl;
  }

  return { open, _test: { splitTitle, exifDate } };
})();
