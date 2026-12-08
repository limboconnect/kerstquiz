// Afstandsbediening voor de quizmaster (eigen telefoon)
(() => {
  const { sb, esc, $, $$ } = KQ;
  const app = $('#app');
  let key = (new URLSearchParams(location.search).get('k') || localStorage.getItem('kq_remote_key') || '').replace(/[^a-z0-9]/gi, '');
  if (key) localStorage.setItem('kq_remote_key', key);
  let ch = null, st = null, seenAt = 0, gotAt = 0, lastHtml = '', confirmStop = false, wl = null, board = false;

  const ICON = {
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>',
    music: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
    sound: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    react: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14.5s1.5 2 4 2 4-2 4-2"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="3"/></svg>',
    skip: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M5 5v14l9-7zM15 5h3v14h-3z"/></svg>'
  };

  function cmd(a, extra = {}) {
    if (!ch) return;
    ch.send({ type: 'broadcast', event: 'cmd', payload: { a, ...extra } });
    navigator.vibrate?.(25);
  }
  async function keepAwake() { try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wl = await navigator.wakeLock.request('screen'); } catch (e) { } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); ch?.send({ type: 'broadcast', event: 'rsync', payload: {} }); } });

  function connect() {
    ch = sb.channel('kq-r-' + key, { config: { broadcast: { self: false }, presence: { key: 'remote-' + KQ.uid().slice(0, 8) } } });
    ch.on('broadcast', { event: 'rstate' }, ({ payload }) => { st = payload; seenAt = gotAt = Date.now(); render(); })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') { ch.track({ role: 'remote' }); ch.send({ type: 'broadcast', event: 'rsync', payload: {} }); }
        render();
      });
    setInterval(() => {
      if (Date.now() - seenAt > 6000) ch.send({ type: 'broadcast', event: 'rsync', payload: {} });
      render();
      const t = $('#rtime');
      if (t && st) {
        const ms = st.running ? st.remaining - (Date.now() - gotAt) : st.remaining;
        t.textContent = Math.max(0, Math.ceil((ms || 0) / 1000));
      }
    }, 500);
    keepAwake();
  }

  const PH = { setup: 'Startscherm', lobby: 'Wachten op spelers', video: 'Fragment speelt', intro: 'Vraag komt eraan', question: 'Vraag loopt',
    suspense: 'Spanning…', reveal: 'Antwoord', scoreboard: 'Tussenstand', podium: 'Eindstand', awards: 'Oorkondes', trailer: 'Trailer', wheel: 'Rad van fortuin' };

  function render() {
    if (!key) {
      return set(`<main class="pcenter"><h1 class="title">Afstandsbediening</h1>
        <p>Scan de QR-code bij <b>Afstandsbediening</b> op het startscherm van de tv.</p>
        <p class="muted small">Of klik op de tv rechtsboven op het telefoon-icoon.</p></main>`);
    }
    const tvOk = st && Date.now() - seenAt < 9000;
    if (!st) return set(`<main class="pcenter"><h1 class="title">Afstandsbediening</h1><p class="muted">Verbinden met de tv…</p><p class="muted small">Staat het tv-scherm (host.html) open?</p></main>`);
    const s = st, q = s.q;
    let main = '';
    if (s.phase === 'setup') {
      main = `<section class="card">
        ${s.quizzes && s.quizzes.length ? `<label>Welke quiz?<select id="rquiz">${s.quizzes.map(z => `<option value="${esc(z.id)}" ${z.id === s.quiz ? 'selected' : ''}>${esc(z.name)} (${z.n})</option>`).join('')}</select></label>` : '<p class="muted">Vragen uit het beheer.</p>'}
        <button class="btn big" data-c="start">Start nieuw spel</button>
        <button class="btn ghost" data-c="fame">${s.fame ? 'Hall of fame sluiten' : 'Hall of fame tonen'}</button></section>`;
    } else if (s.phase === 'lobby') {
      main = `<section class="card"><p class="muted small">PIN <b>${esc(s.pin || '')}</b>${s.quizName ? ' · ' + esc(s.quizName) : ''}</p>
        <h2>${s.players.length} ${s.players.length === 1 ? 'speler' : 'spelers'}</h2>
        <p class="rnames">${s.players.map(p => `<span class="${p.online ? '' : 'off'}">${esc(p.name)}${s.nPrompts ? ` · ✍️ ${p.said}/${s.nPrompts}` : ''}</span>`).join('') || '<span class="muted">Nog niemand…</span>'}</p>
        <button class="btn big" data-c="primary" ${s.players.length ? '' : 'disabled'}>Start quiz</button>
        <button class="btn ghost" data-c="bots">${s.bots ? 'Nep-spelers weghalen' : '🤖 Proefspel met nep-spelers'}</button></section>`;
    } else if (s.phase === 'podium') {
      main = `<section class="card"><h2>Eindstand</h2>${rankList(s.ranks)}
        <button class="btn big" data-c="primary">Oorkondes uitreiken</button>
        <button class="btn ghost" data-c="fame">${s.fame ? 'Hall of fame sluiten' : 'Hall of fame tonen'}</button>
        <button class="btn ghost" data-c="end">Nieuw spel</button></section>`;
    } else if (s.phase === 'awards') {
      const a = s.award || {};
      main = `<section class="card"><p class="muted small">Oorkonde ${a.i} van ${a.n}</p><p class="rq">${esc(a.name || '')}</p>
        <p class="ranswer"><span>Titel</span>${esc(a.title || '')}</p>
        <button class="btn big" data-c="primary">${a.i >= a.n ? 'Terug naar het podium' : 'Volgende oorkonde'}</button></section>`;
    } else {
      const answered = s.players.filter(p => p.answered).length;
      let ctl = '';
      if (s.phase === 'video') ctl = '<button class="btn big" data-c="primary">Naar de vraag</button>';
      else if (s.phase === 'trailer') ctl = '<p class="muted">De trailer speelt.</p><button class="btn big" data-c="primary">Trailer overslaan</button>';
      else if (s.phase === 'question' && s.buzz) {
        ctl = s.buzz.turn ? `<div class="rturn"><span class="muted small">Aan de beurt</span><b>${esc(s.buzz.turn)}</b></div>
            <div class="rjudge"><button class="btn big good" data-c="ok">Goed</button><button class="btn big bad" data-c="wrong">Fout</button></div>`
          : `<p class="muted">Wachten op een buzzer…</p><button class="btn ghost" data-c="reveal">Niemand weet het</button>`;
        if (s.buzz.queue.length) ctl += `<p class="small muted">In de rij: ${s.buzz.queue.map(esc).join(', ')}</p>`;
        if (s.buzz.out.length) ctl += `<p class="small muted">Fout: ${s.buzz.out.map(esc).join(', ')}</p>`;
      } else if (s.phase === 'question') ctl = `<p class="muted">${answered} van ${s.players.length} geantwoord</p><button class="btn big" data-c="reveal">Tijd stoppen</button>`;
      else if (s.phase === 'reveal') ctl = `<button class="btn big" data-c="primary">${q?.type === 'poll' ? 'Volgende vraag' : 'Naar de tussenstand'}</button>${wheelCtl(s)}`;
      else if (s.phase === 'scoreboard') ctl = `${rankList(s.ranks)}<button class="btn big" data-c="primary">${s.qi >= s.total - 1 ? 'Naar de uitslag' : 'Volgende vraag'}</button>${wheelCtl(s)}`;
      else if (s.phase === 'wheel') {
        const w = s.wheel || {}, t = w.task || {};
        if (w.step !== 'result') ctl = `<p class="rq">🎡 Het rad draait…</p>${w.step === 'task' ? `<p>${esc(w.name)} is aan de beurt</p>` : ''}`;
        else {
          ctl = `<div class="rturn"><span class="muted small">${esc(w.name)}</span><b>${esc(t.label || '')}</b></div><p>${esc(t.text || '')}</p>${w.outcome ? `<p class="ranswer"><span>Uitkomst</span>${esc(w.outcome)}</p>` : ''}`;
          if (!w.resolved && t.kind === 'doe' && Number(t.secs) && !w.started) ctl += `<button class="btn big" data-c="wheelClock">▶ Start de klok (${Number(t.secs)} s)</button>`;
          if (!w.resolved && t.kind === 'doe' && w.started) ctl += `<p class="muted">${w.clockDone ? '⏰ Tijd is om!' : '⏱️ De klok loopt…'}</p>`;
          if (!w.resolved && t.kind === 'doe') ctl += `<div class="rjudge"><button class="btn big good" data-c="wheelOk">Gelukt</button><button class="btn big bad" data-c="wheelNo">Niet gelukt</button></div>`;
          else if (!w.resolved && (t.kind === 'slachtoffer' || t.kind === 'compliment')) ctl += `<p class="muted small">${esc(w.name)} kiest op de telefoon. Of kies hier:</p>${(s.pids || []).filter(x => x.name !== w.name).map(x => `<button class="btn ghost" data-wp="${esc(x.id)}">${esc(x.name)}</button>`).join('')}`;
          else ctl += '<button class="btn big" data-c="primary">Verder</button>';
        }
      }
      else ctl = `<p class="muted">${esc(PH[s.phase] || '')}</p>`;
      main = `<section class="card">
        <p class="muted small">${q?.round ? esc(q.round) + ' · ' : ''}${s.qi >= 0 ? `Vraag ${s.qi + 1} van ${s.total}` : 'Start'}${s.phase === 'question' ? ` · <b id="rtime"></b>s` : ''}</p>
        ${q ? `<p class="rq">${esc(q.text)}</p>${q.answer ? `<p class="ranswer"><span>Antwoord</span>${esc(q.answer)}</p>` : ''}` : ''}
        ${ctl}
        ${['video', 'intro', 'question', 'suspense', 'reveal', 'scoreboard'].includes(s.phase) ? `<button class="btn ghost sm" data-c="skip">${ICON.skip} Vraag overslaan</button>` : ''}
      </section>`;
    }
    const tools = s.phase === 'setup' ? '' : `<nav class="rtools">
      <button class="rt ${s.paused ? 'on' : ''}" data-c="pause">${s.paused ? ICON.play : ICON.pause}<span>${s.paused ? 'Hervatten' : 'Pauze'}</span></button>
      <button class="rt ${s.musicOff ? 'off' : ''}" data-c="music">${ICON.music}<span>Muziek ${s.musicOff ? 'uit' : 'aan'}</span></button>
      <button class="rt ${s.reactOff ? 'off' : ''}" data-c="reactions">${ICON.react}<span>Reacties ${s.reactOff ? 'uit' : 'aan'}</span></button>
      <button class="rt ${s.muted ? 'off' : ''}" data-c="mute">${ICON.sound}<span>Geluid ${s.muted ? 'uit' : 'aan'}</span></button>
      <button class="rt ${board ? 'on' : ''}" id="rboard"><span class="rtemoji" aria-hidden="true">🎙️</span><span>Stem</span></button>
      <button class="rt" id="rstop">${ICON.stop}<span>Stoppen</span></button></nav>`;
    const sb2 = board ? `<div class="modal sboard"><div class="card"><div class="row between"><h2>🎙️ Soundboard</h2><button class="btn ghost sm" id="rbclose">Sluiten</button></div>
        ${(s.clips || []).length ? `<div class="sbgrid">${s.clips.map(c => `<button class="sbbtn own" data-say="${esc(c.id)}">${esc(c.label)}</button>`).join('')}</div>`
          : '<p class="muted small">Nog geen eigen uitspraken. Neem ze op in Beheer → 🎙️ Quizmaster-uitspraken.</p>'}
        <p class="muted small">Effecten</p>
        <div class="sbgrid">${KQStem.SFX.map(([k, l]) => `<button class="sbbtn" data-say="${k}">${esc(l)}</button>`).join('')}</div></div></div>` : '';
    const sheet = confirmStop ? `<div class="modal"><div class="card"><h2>Spel stoppen?</h2><div class="stack">
        ${!['lobby', 'podium', 'awards'].includes(s.phase) ? '<button class="btn" data-c="podium">Direct naar de uitslag</button>' : ''}
        <button class="btn ghost danger" data-c="end">Spel beëindigen</button>
        <button class="btn ghost" id="rcancel">Doorgaan</button></div></div></div>` : '';
    set(`<header class="pbar"><span class="pname">Quizmaster</span><span class="rstat"><i class="dot ${tvOk ? 'ok' : 'bad'}"></i>${tvOk ? esc(PH[s.phase] || '') : 'tv niet bereikbaar'}${s.paused ? ' · pauze' : ''}</span></header>
      <main class="pmain rmain">${main}</main>${tools}${sheet}${sb2}`);
  }
  let wheelSel = '';
  function wheelCtl(s) {
    return `<div class="rwheel"><select id="rwp" aria-label="Voor wie draai je het rad?"><option value="">Rad kiest een speler</option>${(s.pids || []).map(p => `<option value="${esc(p.id)}" ${p.id === wheelSel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <button class="btn" id="rwheel">🎡 Draai het rad</button></div>`;
  }
  function rankList(r) {
    if (!r || !r.length) return '';
    return `<ol class="rranks">${r.map(p => `<li><span>${esc(p.name)}</span><b>${p.score}</b>${p.last ? `<small>+${p.last}</small>` : ''}</li>`).join('')}</ol>`;
  }
  function set(html) {
    if (html === lastHtml) return;
    lastHtml = html;
    app.innerHTML = html;
    $$('[data-c]').forEach(b => b.onclick = () => {
      const c = b.dataset.c;
      if (c === 'podium' || c === 'end') confirmStop = false;
      if (c === 'start') return cmd('start', { quiz: $('#rquiz')?.value });
      cmd(c);
    });
    const rq = $('#rquiz');
    if (rq) rq.onchange = () => cmd('choose', { quiz: rq.value });
    const rw = $('#rwheel');
    if (rw) { rw.onclick = () => { cmd('wheel', { quiz: $('#rwp').value || null }); wheelSel = ''; }; $('#rwp').onchange = e => { wheelSel = e.target.value; }; }
    $$('[data-wp]').forEach(b => b.onclick = () => cmd('wheelpick', { quiz: b.dataset.wp }));
    const rb = $('#rboard');
    if (rb) rb.onclick = () => { board = !board; if (board) cmd('stemlist'); render(); };
    const rbc = $('#rbclose');
    if (rbc) rbc.onclick = () => { board = false; render(); };
    $$('[data-say]').forEach(b => b.onclick = () => { cmd('say', { clip: b.dataset.say }); b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap'); });
    const rs = $('#rstop');
    if (rs) rs.onclick = () => { confirmStop = true; render(); };
    const rc = $('#rcancel');
    if (rc) rc.onclick = () => { confirmStop = false; render(); };
  }

  render();
  if (key) connect();
})();
