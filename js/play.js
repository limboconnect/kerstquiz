// Telefoon van de speler
(() => {
  const { sb, SHAPES, shapeSvg, esc, $, $$, padSize, padDraw, padAdd } = KQ;
  const app = $('#app');

  let pid = localStorage.getItem('kq_pid');
  if (!pid) { pid = KQ.uid(); localStorage.setItem('kq_pid', pid); }
  let myName = localStorage.getItem('kq_name') || '';
  let pin = (new URLSearchParams(location.search).get('pin') || localStorage.getItem('kq_pin') || '').replace(/\D/g, '');

  let ch = null, st = null, lastKey = '', answeredQi = -1, gotQi = -1, resendT = null, hostT = null;
  let endsAt = 0, timerQi = -1, clock = null, joinSentAt = 0, kicked = false, wl = null, editing = false;
  let myAvatar = localStorage.getItem('kq_avatar') || '';

  function send(event, payload) { if (ch) ch.send({ type: 'broadcast', event, payload }); }
  const me = () => (st?.players || []).find(p => p.id === pid);

  async function keepAwake() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wl = await navigator.wakeLock.request('screen'); } catch (e) { }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ch) { keepAwake(); send('sync', {}); }
  });

  // ---------- Aanmelden ----------
  function renderJoin(msg = '') {
    document.body.className = 'phone joinbg';
    lastKey = '';
    app.innerHTML = `<main class="pjoin">
      <h1 class="title">🏆 De Slimste Lemmens</h1>
      <form id="jf" class="card" autocomplete="off">
        <label>Game-PIN<input id="pin" inputmode="numeric" pattern="[0-9]*" maxlength="6" value="${esc(pin)}" required></label>
        <label>Jouw naam<input id="name" maxlength="16" value="${esc(myName)}" required></label>
        <button class="btn big" type="submit">Meedoen</button>
        ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
      </form>
      <p class="muted small">Tip: zet je geluid aan en je scherm niet op slot.</p>
    </main>`;
    $('#jf').onsubmit = e => {
      e.preventDefault();
      pin = $('#pin').value.replace(/\D/g, '');
      myName = $('#name').value.trim().slice(0, 16);
      if (pin.length !== 6 || !myName) return renderJoin('Vul een PIN van 6 cijfers en je naam in.');
      localStorage.setItem('kq_pin', pin);
      localStorage.setItem('kq_name', myName);
      Sound.init(); Sound.join();
      keepAwake();
      openAvatar(() => connect());
    };
  }

  function openAvatar(next, cancel) {
    editing = true;
    document.body.className = 'phone joinbg';
    AvatarEditor.open(app, {
      name: myName, saved: myAvatar || null,
      onDone: url => {
        editing = false;
        myAvatar = url;
        try { localStorage.setItem('kq_avatar', url); } catch (e) { }
        next();
      },
      onCancel: cancel ? () => { editing = false; cancel(); } : null
    });
  }

  function connect() {
    kicked = false;
    st = null;
    if (ch) sb.removeChannel(ch);
    app.innerHTML = `<main class="pcenter"><p class="muted">Verbinden…</p></main>`;
    ch = sb.channel('kq-' + pin, { config: { broadcast: { self: false }, presence: { key: pid } } });
    ch.on('broadcast', { event: 'state' }, ({ payload }) => onState(payload))
      .on('broadcast', { event: 'got' }, ({ payload }) => {
        if (payload.id === pid) { gotQi = payload.qi; clearTimeout(resendT); }
      })
      .on('broadcast', { event: 'saidok' }, ({ payload }) => { if (payload?.id === pid) { saidOk[payload.prompt] = true; } })
      .on('broadcast', { event: 'hit' }, ({ payload }) => { if (payload?.to === pid) gotHit(payload.from); })
      .on('broadcast', { event: 'listres' }, ({ payload }) => onListRes(payload))
      .on('broadcast', { event: 'stroke' }, ({ payload }) => onPadMsg(payload, 'stroke'))
      .on('broadcast', { event: 'padundo' }, ({ payload }) => onPadMsg(payload, 'undo'))
      .on('broadcast', { event: 'padclear' }, ({ payload }) => onPadMsg(payload, 'clear'))
      .on('broadcast', { event: 'drawword' }, ({ payload }) => { if (payload?.id === pid) { myWord[payload.qi] = String(payload.word || ''); const el = $('#dword'); if (el) el.textContent = myWord[payload.qi]; } })
      .on('broadcast', { event: 'drawres' }, ({ payload }) => onDrawRes(payload))
      .on('broadcast', { event: 'photo' }, ({ payload }) => {
        if (!payload || typeof payload.img !== 'string' || !payload.img.startsWith('data:image/')) return;
        if (photos.qi !== payload.qi) photos = { qi: payload.qi, map: {} };
        photos.map[payload.id] = payload.img;
      })
      .on('broadcast', { event: 'kicked' }, ({ payload }) => {
        if (payload.id === pid) { kicked = true; sb.removeChannel(ch); ch = null; renderJoin('Je bent uit het spel gehaald door de quizmaster.'); }
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') {
          ch.track({ name: myName });
          send('sync', {});
          clearTimeout(hostT);
          hostT = setTimeout(() => { if (!st) { sb.removeChannel(ch); ch = null; renderJoin('Geen spel gevonden met deze PIN. Staat de tv al op het startscherm?'); } }, 6000);
        } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !st) {
          renderJoin('Verbinding mislukt. Probeer het opnieuw.');
        }
      });
  }

  function onState(s) {
    if (kicked) return;
    clearTimeout(hostT);
    if (s.phase === 'ended') { st = null; if (ch) { sb.removeChannel(ch); ch = null; } return renderJoin('Het spel is afgelopen. Bedankt voor het meespelen!'); }
    st = s;
    if (!me()) {
      if (Date.now() - joinSentAt > 1500) { joinSentAt = Date.now(); send('join', { id: pid, name: myName, avatar: myAvatar }); }
      app.innerHTML = `<main class="pcenter"><p class="muted">Aanmelden…</p></main>`;
      lastKey = '';
      return;
    }
    if (s.phase === 'question') { timerQi = s.qi; endsAt = Date.now() + (s.remaining || 0); }
    render();
  }

  // ---------- Weergave ----------
  function header() {
    const m = me();
    return `<header class="pbar"><span class="pname">${myAvatar ? `<img class="pav" src="${myAvatar}" alt="">` : ''}${esc(m?.name || myName)}</span><span class="pscore" id="pscore">${m?.score ?? 0}</span></header>`;
  }

  function render() {
    if (editing) return;
    const s = st;
    const b = s.phase === 'question' && s.buzz;
    const key = [s.phase, s.qi, answeredQi === s.qi, !!s.paused, s.reactions !== false, s.wheel ? [s.wheel.step, s.wheel.resolved, s.wheel.outcome, s.wheel.clock != null, s.wheel.clockDone].join('/') : '', s.phase === 'lobby' ? (s.players || []).map(p => p.id + p.nick).join() + (s.prompts || []).join() : '', b ? [b.turn === pid, b.order.indexOf(pid), b.out.includes(pid), !!b.turn].join(',') : '', s.phase === 'question' && s.selfie ? s.selfie.stage : ''].join('|');
    if (key === lastKey) { const el = $('#pscore'); if (el) el.textContent = me()?.score ?? 0; return; }
    lastKey = key;
    clearInterval(clock);
    document.body.className = 'phone';
    if (s.paused) return screen(`<h1 class="ptitle huge">Pauze</h1><p class="muted">De quizmaster heeft het spel even stilgezet.</p>`, 'pcenter');
    const views = { lobby: vLobby, intro: vIntro, question: vQuestion, reveal: vReveal, scoreboard: vScore, podium: vPodium,
      video: vVideo, suspense: vSuspense, awards: vPodium, trailer: vTrailer, wheel: vWheel };
    (views[s.phase] || vLobby)();
  }

  // Emoji-reacties: alleen op rustige momenten
  const REACT_PHASES = ['lobby', 'reveal', 'scoreboard', 'podium', 'awards'];
  let lastReact = 0;
  function reactBar() {
    if (!st || st.paused || st.reactions === false || !REACT_PHASES.includes(st.phase)) return '';
    const lead = (st.ranks || [])[0];
    const tomato = st.phase === 'scoreboard' && lead && lead.id !== pid && lead.score > 0;
    return `<nav class="reactbar" aria-label="Reageren">${['😂', '👏', '😱', '🔥', '🎄'].map(e => `<button data-r="${e}" aria-label="Reageer met ${e}">${e}</button>`).join('')}
      ${tomato ? `<button data-r="🍅" class="tomatobtn" aria-label="Gooi een tomaat naar ${esc(lead.name)}">🍅</button>` : ''}</nav>`;
  }
  function screen(inner, cls = '') {
    const bar = reactBar();
    app.innerHTML = `${header()}<main class="pmain ${cls} ${bar ? 'hasreact' : ''}">${inner}</main>${bar}`;
    $$('[data-r]').forEach(b => b.onclick = () => {
      if (Date.now() - lastReact < 350) return;
      lastReact = Date.now();
      send('react', { id: pid, e: b.dataset.r });
      navigator.vibrate?.(15);
      b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap');
    });
  }

  let lastSnow = 0;
  // Wie zei dat? Geheime antwoorden (lokaal bewaard per PIN)
  const saidOk = {};
  const saidKey = () => 'kq_said_' + pin;
  const mySaid = () => { try { return JSON.parse(localStorage.getItem(saidKey())) || {}; } catch (e) { return {}; } };
  function saveSaid(prompt, text) { const m = mySaid(); m[prompt] = text; try { localStorage.setItem(saidKey(), JSON.stringify(m)); } catch (e) { } }
  function gotHit(from) {
    navigator.vibrate?.([60, 30, 60]);
    const d = document.createElement('div');
    d.className = 'phit';
    d.innerHTML = `<span>❄️</span><b>Geraakt door ${esc(from || '?')}!</b>`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1600);
  }
  function vLobby() {
    const others = (st.players || []).filter(p => p.id !== pid);
    const nick = me()?.nick;
    const ps = st.prompts || [], ms = mySaid();
    const todo = ps.filter(p => !ms[p]);
    const keep = $('#si')?.value || '', hadFocus = document.activeElement?.id === 'si';
    const saidHtml = !ps.length ? '' : todo.length
      ? `<section class="saidbox"><p class="muted small">Geheime vraag ${ps.length - todo.length + 1} van ${ps.length}</p><p class="pq">${esc(todo[0])}</p>
        <form id="sf" class="ptype lrow" autocomplete="off"><input id="si" maxlength="60" placeholder="Jouw antwoord" aria-label="Jouw antwoord"><button class="btn" type="submit">OK</button></form>
        <p class="muted small">Je antwoord komt later in de quiz voorbij. Niet verklappen!</p></section>`
      : `<p class="small">✍️ Je geheime antwoorden zijn binnen. Mondje dicht!</p>`;
    screen(`${saidHtml}${myAvatar ? `<img class="bigav" src="${myAvatar}" alt="Jouw avatar">` : ''}
      <h1 class="ptitle">Je doet mee!</h1>
      ${nick ? `<p>Jouw bijnaam: <b class="gold">${esc(nick)}</b></p>` : ''}
      <p class="muted">Wacht tot de quizmaster begint.</p>
      ${others.length ? `<section class="snowbox"><p><b>Sneeuwballengevecht!</b> Tik op een naam om te gooien.</p>
        <div class="snowbtns">${others.map(p => `<button data-snow="${esc(p.id)}">❄️ ${esc(p.name)}</button>`).join('')}</div></section>` : ''}
      <button class="btn ghost" id="chav">Avatar wijzigen</button>`, `pcenter ${others.length > 4 ? 'many' : ''}`);
    const si = $('#si');
    if (si) {
      si.value = keep; if (hadFocus) si.focus();
      $('#sf').onsubmit = e => {
        e.preventDefault();
        const v = si.value.trim().slice(0, 60);
        if (!v) return;
        const prompt = todo[0];
        saveSaid(prompt, v);
        send('said', { id: pid, prompt, text: v });
        setTimeout(() => { if (!saidOk[prompt] && st?.phase === 'lobby') send('said', { id: pid, prompt, text: v }); }, 1500);
        navigator.vibrate?.(30);
        lastKey = ''; render();
      };
    }
    // na herladen: al gegeven antwoorden opnieuw sturen
    ps.forEach(p => { if (ms[p] && !saidOk[p]) { saidOk[p] = 'sent'; send('said', { id: pid, prompt: p, text: ms[p] }); } });
    $$('[data-snow]').forEach(b => b.onclick = () => {
      if (Date.now() - lastSnow < 300) return;
      lastSnow = Date.now();
      send('snow', { id: pid, to: b.dataset.snow });
      navigator.vibrate?.(20);
      b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap');
    });
    $('#chav').onclick = () => openAvatar(() => {
      send('join', { id: pid, name: myName, avatar: myAvatar });
      lastKey = ''; render();
    }, () => { lastKey = ''; render(); });
  }

  function vIntro() {
    if (st.q?.type === 'draw') {
      const dn = (st.players || []).find(p => p.id === st.q.drawer)?.name || '?';
      if (st.q.drawer === pid) screen(`<h1 class="ptitle huge">✏️</h1><h1 class="ptitle">Jij gaat tekenen!</h1><p class="muted">Jouw woord (niet verklappen!):</p><p class="dword" id="dword">${esc(myWord[st.qi] || '…')}</p><p class="muted small">Zo meteen verschijnt je tekenblok. Geen letters of cijfers tekenen!</p>`, 'pcenter');
      else screen(`<h1 class="ptitle huge">✏️</h1><h1 class="ptitle">${esc(dn)} gaat tekenen</h1><p class="muted">Raad zo snel mogelijk wat het is!</p>`, 'pcenter');
      if (st.q.drawer === pid) navigator.vibrate?.([80, 40, 80]);
      return;
    }
    screen(`<p class="muted">Vraag ${st.qi + 1} van ${st.total}</p>
      <h1 class="ptitle">Kijk naar de tv</h1>
      <p class="pq">${esc(st.q.text)}</p>`, 'pcenter');
  }

  function vVideo() {
    screen(`<p class="muted">Vraag ${st.qi + 1} van ${st.total}</p>
      <h1 class="ptitle">${st.q?.media_type === 'audio' ? 'Luister goed!' : 'Kijk naar de tv'}</h1>
      <p class="pq">${st.q?.media_type === 'audio' ? 'Er speelt een muziekfragment.' : 'Er speelt een filmpje. Let goed op!'}</p>`, 'pcenter');
  }

  function vWheel() {
    const w = st.wheel || {};
    if (w.step !== 'result') { screen(`<h1 class="ptitle huge">🎡</h1><h1 class="ptitle">Het rad draait…</h1><p class="muted">${w.step === 'task' && w.name ? `${esc(w.name)} is aan de beurt!` : 'Wie is er aan de beurt?'}</p>`, 'pcenter'); return; }
    const t = w.task || {}, mine = w.pid === pid;
    const choose = mine && !w.resolved && (t.kind === 'slachtoffer' || t.kind === 'compliment');
    screen(`<p class="muted">${mine ? 'Jij bent aan de beurt!' : `${esc(w.name)} is aan de beurt`}</p>
      <h1 class="ptitle">${esc(t.label || '')}</h1><p class="psub">${esc(t.text || '')}</p>
      ${w.clock != null && !w.resolved ? `<p class="ptimer big" id="wpt">${w.clockDone ? 'Tijd!' : Math.ceil(w.clock / 1000)}</p>` : ''}
      ${w.outcome ? `<p class="woutcome">${esc(w.outcome)}</p>` : ''}
      ${choose ? `<p>${t.kind === 'slachtoffer' ? 'Kies je slachtoffer:' : 'Wie krijgt je compliment?'}</p><div class="pollbtns">${(st.ranks || []).filter(r => r.id !== pid).map(r => `<button class="pbtn plist" data-wp="${esc(r.id)}">${esc(r.name)}</button>`).join('')}</div>` : ''}`, `pcenter ${mine ? 'result good' : ''}`);
    if (mine && !w.resolved) navigator.vibrate?.([80, 40, 80]);
    if (w.clock != null && !w.clockDone && !w.resolved) {
      const end = Date.now() + w.clock;
      clock = setInterval(() => { const el = $('#wpt'); const r = Math.max(0, Math.ceil((end - Date.now()) / 1000)); if (el) el.textContent = r || 'Tijd!'; if (!r) clearInterval(clock); }, 250);
    }
    $$('[data-wp]').forEach(b => b.onclick = () => { send('wheelpick', { id: pid, target: b.dataset.wp }); $$('[data-wp]').forEach(x => x.disabled = true); });
  }

  function vTrailer() {
    screen(`<h1 class="ptitle huge">🎬</h1><h1 class="ptitle">Kijk naar de tv!</h1><p class="muted">De quiz begint zo.</p>`, 'pcenter');
  }

  function vSuspense() {
    const mine = answeredQi === st.qi;
    const msg = st.q?.type === 'selfie' ? 'Wie heeft de leukste foto?' : st.q?.type === 'draw' ? (st.q.drawer === pid ? 'Hoeveel mensen raadden jouw tekening?' : mine ? 'Jij had hem goed!' : 'Wat was het nou?') : mine ? 'Was jouw antwoord goed?' : 'Je hebt niet op tijd geantwoord.';
    screen(`<h1 class="ptitle"><span class="pulse">Spannend…</span></h1>
      <p class="muted">${msg}</p>`, 'pcenter');
    navigator.vibrate?.([40, 120, 40, 120, 40]);
  }

  function remainingSec() {
    if (st?.paused || st?.buzz?.turn) return Math.max(0, Math.ceil((st.remaining || 0) / 1000));
    return Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
  }

  function vBuzz() {
    const b = st.buzz || { order: [], out: [], turn: null };
    const head = `<div class="pqhead"><span class="muted">Vraag ${st.qi + 1}/${st.total}</span><span class="ptimer" id="pt">${remainingSec()}</span></div><p class="pq small">${esc(st.q.text)}</p>`;
    if (b.turn === pid) {
      screen(`${head}<div class="buzzme"><b>Jij mag antwoorden!</b><span>Zeg het antwoord hardop.</span></div>`, 'pq-screen');
      navigator.vibrate?.([100, 50, 100]);
      return;
    }
    if (b.out.includes(pid)) { screen(`${head}<h1 class="ptitle">Fout…</h1><p class="muted">Je mag deze vraag niet meer drukken.</p>`, 'pq-screen'); return; }
    const pos = b.order.indexOf(pid);
    if (pos >= 0) {
      const ahead = b.order.slice(0, pos).filter(x => !b.out.includes(x)).length;
      screen(`${head}<h1 class="ptitle">Gedrukt!</h1><p class="muted">${ahead ? `Je staat als ${ahead + 1}e in de rij.` : 'Even wachten…'}</p>`, 'pq-screen');
      return;
    }
    screen(`${head}<button class="buzzbtn" id="buzz" aria-label="Buzzer">BUZZ!</button>${b.turn ? '<p class="muted small">Iemand antwoordt nu. Druk als je het denkt te weten, dan sta je in de rij.</p>' : ''}`, 'pq-screen');
    $('#buzz').onclick = () => {
      const qi = st.qi;
      send('buzz', { id: pid, qi });
      clearTimeout(resendT);
      resendT = setTimeout(() => { if (gotQi !== qi && st?.phase === 'question' && st.qi === qi) send('buzz', { id: pid, qi }); }, 1200);
      navigator.vibrate?.(60);
      $('#buzz').disabled = true; $('#buzz').textContent = 'Gedrukt!';
    };
    clock = setInterval(() => {
      const sec = remainingSec(), el = $('#pt');
      if (el) el.textContent = sec;
      if (sec <= 0 && !st.buzz?.turn) { clearInterval(clock); const bb = $('#buzz'); if (bb) bb.disabled = true; if (el) el.textContent = 'Tijd!'; }
    }, 250);
  }

  // ---------- Opsommen ----------
  let myList = { qi: -1, entries: [], found: 0 };
  function listHtml() {
    return myList.entries.slice().reverse().map(e => `<li class="${e.st}">${esc(e.label || e.v)}<span>${e.st === 'hit' ? '✓' : e.st === 'miss' ? '✗' : e.st === 'dup' ? 'had je al' : '…'}</span></li>`).join('');
  }
  function onListRes({ id, qi, value, hit, dup, label, full } = {}) {
    if (id !== pid || qi !== myList.qi) return;
    const e = myList.entries.find(x => x.st === 'wait' && x.v === value);
    if (e) { e.st = full ? 'miss' : hit >= 0 ? 'hit' : dup ? 'dup' : 'miss'; if (hit >= 0) e.label = label; }
    if (hit >= 0) { myList.found++; navigator.vibrate?.(40); Sound.correct(); }
    const ul = $('#plist'); if (ul) ul.innerHTML = listHtml();
    const c = $('#lcount'); if (c) c.textContent = myList.found;
  }
  function vList() {
    const q = st.q;
    if (myList.qi !== st.qi) myList = { qi: st.qi, entries: [], found: 0 };
    if (answeredQi === st.qi) {
      screen(`<h1 class="ptitle">Klaar!</h1><p class="psub">${myList.found} van ${q.count} gevonden</p><ul class="plistres">${listHtml()}</ul>`, 'pcenter');
      return;
    }
    screen(`<div class="pqhead"><span class="muted">Vraag ${st.qi + 1}/${st.total}</span><span class="ptimer" id="pt">${remainingSec()}</span></div>
      <p class="pq small">${esc(q.text)}</p>
      <p class="muted small"><b id="lcount">${myList.found}</b> van ${q.count} gevonden</p>
      <form id="lf" class="ptype lrow" autocomplete="off"><input id="li" maxlength="40" placeholder="Typ een antwoord" aria-label="Antwoord" autocapitalize="off"><button class="btn" type="submit">Voeg toe</button></form>
      <ul class="plistres" id="plist">${listHtml()}</ul>
      <button class="btn ghost" id="ldone">Ik ben klaar</button>`, 'pq-screen');
    const inp = $('#li');
    inp.focus();
    $('#lf').onsubmit = e => {
      e.preventDefault();
      const v = inp.value.trim().slice(0, 40);
      if (!v) return;
      inp.value = ''; inp.focus();
      myList.entries.push({ v, st: 'wait' });
      $('#plist').innerHTML = listHtml();
      send('guess', { id: pid, qi: st.qi, value: v });
    };
    $('#ldone').onclick = () => { answeredQi = st.qi; send('listdone', { id: pid, qi: st.qi }); render(); };
    clock = setInterval(() => {
      const sec = remainingSec(), el = $('#pt');
      if (el) el.textContent = sec;
      if (sec <= 0) { clearInterval(clock); $$('#lf input, #lf button, #ldone').forEach(x => x.disabled = true); if (el) el.textContent = 'Tijd!'; }
    }, 250);
  }

  // ---------- Tekenen ----------
  let pad = { qi: -1, strokes: [] }, myWord = {}, dg = { qi: -1, list: [] };
  let pen = { c: '#222222', w: 6 };
  const PENS = [['#222222', 'zwart'], ['#c62828', 'rood'], ['#1e7a46', 'groen'], ['#2b62b8', 'blauw'], ['#f2b632', 'geel'], ['#8d5a2b', 'bruin']];
  function onPadMsg(m, kind) {
    if (!st || !m || m.qi !== st.qi) return;
    if (pad.qi !== m.qi) pad = { qi: m.qi, strokes: [] };
    const cv = $('#ppad');
    if (kind === 'stroke') padAdd(cv, pad.strokes, m);
    else { pad.strokes = kind === 'clear' ? [] : pad.strokes.filter(x => x.s !== m.s); padDraw(cv, pad.strokes); }
  }
  function dgHtml() {
    return dg.list.slice().reverse().slice(0, 6).map(e => `<li class="${e.st}">${esc(e.v)}<span>${e.st === 'close' ? 'Bijna! 🔥' : e.st === 'miss' ? '✗' : e.st === 'hit' ? '✓' : '…'}</span></li>`).join('');
  }
  function onDrawRes({ id, qi, ok, close, value } = {}) {
    if (id !== pid || qi !== dg.qi) return;
    const e = dg.list.find(x => x.st === 'wait' && x.v === value);
    if (e) e.st = ok ? 'hit' : close ? 'close' : 'miss';
    if (ok) { answeredQi = qi; Sound.correct(); navigator.vibrate?.([80, 40, 80]); lastKey = ''; render(); return; }
    navigator.vibrate?.(close ? [30, 30, 30] : 80);
    const ul = $('#dglist'); if (ul) ul.innerHTML = dgHtml();
  }
  function mountPad() {
    const cv = $('#ppad'); if (!cv) return null;
    padSize(cv); padDraw(cv, pad.strokes);
    return cv;
  }
  function bindPad(cv, qi) {
    let curS = null, buf = [], flushT = null, n = 0, last = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.width * 1000)]; };
    const flush = () => { if (curS && buf.length) { send('stroke', { id: pid, qi, s: curS.s, c: curS.c, w: curS.w, p: buf }); buf = []; } };
    cv.onpointerdown = e => {
      e.preventDefault();
      if (remainingSec() <= 0) return;
      try { cv.setPointerCapture(e.pointerId); } catch (x) { }
      curS = { s: pid.slice(0, 4) + Date.now().toString(36) + (n++), c: pen.c, w: pen.w };
      const pt = pos(e); last = pt;
      padAdd(cv, pad.strokes, { ...curS, p: pt });
      buf = pt.slice();
      clearInterval(flushT); flushT = setInterval(flush, 70);
    };
    cv.onpointermove = e => {
      if (!curS) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) {
        const pt = pos(ev);
        if (Math.abs(pt[0] - last[0]) + Math.abs(pt[1] - last[1]) < 4) continue;
        last = pt;
        padAdd(cv, pad.strokes, { ...curS, p: pt });
        buf.push(...pt);
        if (buf.length > 500) flush();
      }
    };
    const end = () => { if (!curS) return; flush(); clearInterval(flushT); curS = null; };
    cv.onpointerup = end; cv.onpointercancel = end;
  }
  function vDraw() {
    const q = st.q, qi = st.qi;
    if (pad.qi !== qi) pad = { qi, strokes: [] };
    if (dg.qi !== qi) dg = { qi, list: [] };
    const head = `<div class="pqhead"><span class="muted">Vraag ${qi + 1}/${st.total}</span><span class="ptimer" id="pt">${remainingSec()}</span></div>`;
    if (q.drawer === pid) {
      screen(`${head}<p class="dlabel">Teken: <b id="dword">${esc(myWord[qi] || '…')}</b></p>
        <div class="padbox"><canvas id="ppad" class="drawpad mine" aria-label="Tekenblok"></canvas></div>
        <div class="padtools">${PENS.map(([c, n]) => `<button class="pcol ${pen.c === c ? 'on' : ''}" data-col="${c}" style="background:${c}" aria-label="${n}"></button>`).join('')}
          <button class="ptool ${pen.c === '#fffdf7' ? 'on' : ''}" data-col="#fffdf7" aria-label="Gum">🧽</button>
          <button class="ptool ${pen.w === 6 ? 'on' : ''}" data-w="6" aria-label="Dunne lijn">✏️</button><button class="ptool ${pen.w === 16 ? 'on' : ''}" data-w="16" aria-label="Dikke lijn">🖍️</button></div>
        <div class="row padbtns"><button class="btn ghost" id="pundo">↶ Ongedaan</button><button class="btn ghost" id="pclear">Alles wissen</button></div>`, 'pq-screen drawscreen');
      const cv = mountPad(); bindPad(cv, qi);
      $$('[data-col]').forEach(b => b.onclick = () => { pen.c = b.dataset.col; if (pen.c === '#fffdf7') pen.w = 30; else if (pen.w === 30) pen.w = 6; $$('.padtools button').forEach(x => x.classList.toggle('on', x.dataset.col === pen.c || Number(x.dataset.w) === pen.w)); });
      $$('[data-w]').forEach(b => b.onclick = () => { pen.w = Number(b.dataset.w); if (pen.c === '#fffdf7') pen.c = '#222222'; $$('.padtools button').forEach(x => x.classList.toggle('on', x.dataset.col === pen.c || Number(x.dataset.w) === pen.w)); });
      $('#pundo').onclick = () => { const l = pad.strokes[pad.strokes.length - 1]; if (!l) return; pad.strokes.pop(); padDraw(cv, pad.strokes); send('padundo', { id: pid, qi, s: l.s }); };
      $('#pclear').onclick = () => { if (!pad.strokes.length) return; pad.strokes = []; padDraw(cv, pad.strokes); send('padclear', { id: pid, qi }); };
    } else if (answeredQi === qi) {
      screen(`${head}<h1 class="ptitle">Goed geraden! 🎉</h1><div class="padbox"><canvas id="ppad" class="drawpad"></canvas></div><p class="muted small">Kijk mee hoe de rest het doet.</p>`, 'pq-screen drawscreen');
      mountPad();
    } else {
      const keep = $('#dgi')?.value || '';
      screen(`${head}<div class="padbox"><canvas id="ppad" class="drawpad"></canvas></div><p class="dmask">${esc(q.mask || '')}</p>
        <form id="dgf" class="ptype lrow" autocomplete="off"><input id="dgi" maxlength="40" placeholder="Wat is het?" aria-label="Wat wordt er getekend?" autocapitalize="off"><button class="btn" type="submit">Raad</button></form>
        <ul class="plistres" id="dglist">${dgHtml()}</ul>`, 'pq-screen drawscreen');
      mountPad();
      const inp = $('#dgi'); inp.value = keep;
      $('#dgf').onsubmit = e => {
        e.preventDefault();
        const v = inp.value.trim().slice(0, 40);
        if (!v || remainingSec() <= 0) return;
        inp.value = ''; inp.focus();
        dg.list.push({ v, st: 'wait' });
        $('#dglist').innerHTML = dgHtml();
        send('guess', { id: pid, qi, value: v });
      };
    }
    clock = setInterval(() => {
      const sec = remainingSec(), el = $('#pt');
      if (el) el.textContent = sec;
      if (sec <= 0) { clearInterval(clock); $$('#dgf input, #dgf button').forEach(x => x.disabled = true); if (el) el.textContent = 'Tijd!'; }
    }, 250);
  }

  // ---------- Selfie-opdracht ----------
  let photos = { qi: -1, map: {} }, mySelfie = { qi: -1, img: null };
  function shrinkPhoto(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let qq = 0.72, d = c.toDataURL('image/jpeg', qq);
        while (d.length > 330000 && qq > 0.3) { qq -= 0.12; d = c.toDataURL('image/jpeg', qq); }
        res(d);
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('foto')); };
      im.src = url;
    });
  }
  function vSelfie() {
    const q = st.q, qi = st.qi, sf = st.selfie || { stage: 'shoot', order: [] };
    const head = `<div class="pqhead"><span class="muted">Vraag ${qi + 1}/${st.total}</span><span class="ptimer" id="pt">${remainingSec()}</span></div>`;
    if (photos.qi !== qi) photos = { qi, map: {} };
    if (sf.stage === 'vote') {
      if (answeredQi === qi) { screen(`<h1 class="ptitle">Gestemd!</h1><p class="muted">Benieuwd wie er wint…</p>`, 'pcenter'); return; }
      screen(`${head}<p class="pq small">Welke foto is het leukst? Kijk ook op de tv.</p>
        <div class="pvote ${sf.order.length > 4 ? 'many' : ''}">${sf.order.map((id, i) => { const src = id === pid ? mySelfie.img : photos.map[id];
          return `<button class="pvbtn" data-a="${i}" ${id === pid ? 'disabled' : ''}>${src ? `<img src="${src}" alt="">` : ''}<b>${i + 1}</b>${id === pid ? '<span>Jouw foto</span>' : ''}</button>`; }).join('')}</div>`, 'pq-screen');
      $$('[data-a]').forEach(b => b.onclick = () => answer(Number(b.dataset.a)));
    } else {
      const sent = mySelfie.qi === qi && mySelfie.img;
      screen(`${head}<p class="pq">${esc(q.text)}</p>
        ${sent ? `<img class="selfieprev" src="${mySelfie.img}" alt="Jouw foto"><p class="ptitle">Foto verstuurd! 📸</p>` : ''}
        <label class="btn ${sent ? 'ghost' : 'big snap'} filebtn">${sent ? 'Andere foto' : '📸 Maak je foto'}<input type="file" accept="image/*" capture="user" id="sfi" hidden></label>
        <p class="muted small" id="sfstat">${sent ? 'Zodra iedereen klaar is, gaan we stemmen.' : 'De foto wordt niet online bewaard: alleen vanavond op de tv.'}</p>`, 'pq-screen pcenter');
      $('#sfi').onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        $('#sfstat').textContent = 'Foto versturen…';
        try {
          const img = await shrinkPhoto(f);
          if (st?.phase !== 'question' || st.qi !== qi || st.selfie?.stage !== 'shoot') return;
          mySelfie = { qi, img };
          gotQi = -1;
          send('photo', { id: pid, qi, img });
          clearTimeout(resendT);
          resendT = setTimeout(() => { if (gotQi !== qi && st?.phase === 'question' && st.qi === qi && st.selfie?.stage === 'shoot') send('photo', { id: pid, qi, img }); }, 2500);
          navigator.vibrate?.(30);
          lastKey = ''; render();
        } catch (x) { $('#sfstat').textContent = 'Deze foto lukte niet. Probeer het nog eens.'; }
      };
    }
    clock = setInterval(() => {
      const sec = remainingSec(), el = $('#pt');
      if (el) el.textContent = sec;
      if (sec <= 0) { clearInterval(clock); if (el) el.textContent = 'Tijd!'; }
    }, 250);
  }

  function vQuestion() {
    const q = st.q;
    if (q.type === 'buzzer') return vBuzz();
    if (q.type === 'list') return vList();
    if (q.type === 'draw') return vDraw();
    if (q.type === 'selfie') return vSelfie();
    if (q.type === 'whosaid') {
      if (answeredQi === st.qi) { screen(`<h1 class="ptitle">Gekozen!</h1><p class="muted">Benieuwd of je gelijk hebt…</p>`, 'pcenter'); return; }
      const mine = mySaid()[String(q.text).trim()] === q.said;
      screen(`<div class="pqhead"><span class="muted">Vraag ${st.qi + 1}/${st.total}</span><span class="ptimer" id="pt">${remainingSec()}</span></div>
        <p class="pq small">${esc(q.text)}</p><blockquote class="said phone">„${esc(q.said || '')}”</blockquote>
        ${mine ? '<p class="saidme">🤫 Dit is jouw antwoord! Kies iemand anders en zet de rest op het verkeerde been.</p>' : ''}
        <div class="pollbtns">${q.answers.map((a, i) => `<button class="pbtn plist" data-a="${i}">${esc(a)}</button>`).join('')}</div>`, 'pq-screen');
      $$('[data-a]').forEach(b => b.onclick = () => answer(Number(b.dataset.a)));
      clock = setInterval(() => { const sec = remainingSec(), el = $('#pt'); if (el) el.textContent = sec; if (sec <= 0) { clearInterval(clock); $$('.pmain button').forEach(x => x.disabled = true); if (el) el.textContent = 'Tijd!'; } }, 250);
      return;
    }
    if (answeredQi === st.qi) {
      if (q.type === 'poll') { screen(`<h1 class="ptitle">Gestemd!</h1><p class="muted">Benieuwd wat de rest vindt…</p>`, 'pcenter'); return; }
      screen(`<h1 class="ptitle">Antwoord verstuurd!</h1><p class="muted">Spannend… even wachten op de rest.</p>`, 'pcenter');
      return;
    }
    let ui;
    if (q.type === 'poll' && q.effect === 'players') {
      ui = `<div class="pollbtns">${q.answers.map((a, i) => `<button class="pbtn plist" data-a="${i}">${esc(a)}</button>`).join('')}</div>`;
    } else if (q.type === 'quiz' || q.type === 'truefalse' || q.type === 'poll') {
      ui = `<div class="pbtns n${q.answers.length}">${q.answers.map((a, i) =>
        `<button class="pbtn" data-a="${i}" style="background:${SHAPES[i].color}">${shapeSvg(i, 48)}<span>${esc(a)}</span></button>`).join('')}</div>`;
    } else if (q.type === 'slider') {
      const mid = Math.round((q.slider_min + q.slider_max) / 2 / q.slider_step) * q.slider_step;
      ui = `<div class="pslider">
        <output id="sv" class="bignum">${mid}</output>
        <input id="sr" type="range" min="${q.slider_min}" max="${q.slider_max}" step="${q.slider_step}" value="${mid}" aria-label="Kies een getal">
        <div class="row between muted small"><span>${q.slider_min}</span><span>${q.slider_max}</span></div>
        <button class="btn big" id="ss">Verstuur</button></div>`;
    } else {
      ui = `<form id="tf" class="ptype" autocomplete="off">
        <input id="ti" maxlength="40" placeholder="Jouw antwoord" aria-label="Jouw antwoord" autocapitalize="off">
        <button class="btn big" type="submit">Verstuur</button></form>`;
    }
    screen(`<div class="pqhead"><span class="muted">Vraag ${st.qi + 1}/${st.total}</span><span class="ptimer" id="pt">${remainingSec()}</span></div>
      <p class="pq small">${esc(q.text)}</p>${ui}`, 'pq-screen');

    $$('[data-a]').forEach(b => b.onclick = () => answer(Number(b.dataset.a)));
    const sr = $('#sr');
    if (sr) { sr.oninput = () => { $('#sv').textContent = sr.value; }; $('#ss').onclick = () => answer(Number(sr.value)); }
    const tf = $('#tf');
    if (tf) { $('#ti').focus(); tf.onsubmit = e => { e.preventDefault(); const v = $('#ti').value.trim(); if (v) answer(v); }; }

    clock = setInterval(() => {
      const sec = remainingSec();
      const el = $('#pt');
      if (el) el.textContent = sec;
      if (sec <= 0) {
        clearInterval(clock);
        $$('.pmain button, .pmain input').forEach(x => x.disabled = true);
        if (el) el.textContent = 'Tijd!';
      }
    }, 250);
  }

  function answer(value) {
    if (answeredQi === st.qi) return;
    const qi = st.qi;
    answeredQi = qi;
    send('answer', { id: pid, qi, value });
    clearTimeout(resendT);
    resendT = setTimeout(() => { if (gotQi !== qi && st?.phase === 'question' && st.qi === qi) send('answer', { id: pid, qi, value }); }, 1500);
    if (navigator.vibrate) navigator.vibrate(30);
    render();
  }

  function placeLine() {
    const r = (st.ranks || []).find(p => p.id === pid);
    if (!r) return '';
    return `Je staat op plek <b>${r.rank}</b> van ${st.ranks.length}`;
  }

  function vReveal() {
    const r = st.results?.[pid];
    if (st.q?.type === 'poll') {
      const counts = st.q.answers.map((_, i) => Object.values(st.results || {}).filter(x => x.answered && Number(x.value) === i).length);
      const max = Math.max(0, ...counts);
      const winners = max ? st.q.answers.filter((_, i) => counts[i] === max) : [];
      const meWin = st.q.effect === 'players' && winners.includes(me()?.name);
      screen(`<p class="muted">Familie-poll</p><h1 class="ptitle">${meWin ? 'Jij bent gekozen!' : winners.length ? esc(winners.join(' & ')) : 'Geen stemmen'}</h1>
        <p class="psub">${max ? `${max} ${max === 1 ? 'stem' : 'stemmen'}` : ''}</p><p class="muted">Kijk op de tv voor de uitslag.</p>`, `pcenter result ${meWin ? 'good' : ''}`);
      if (meWin) navigator.vibrate?.([60, 40, 60]);
      return;
    }
    let cls, title, sub;
    if (r?.drew) { cls = r.n ? 'good' : 'late'; title = r.n ? 'Mooi getekend!' : 'Niemand raadde het'; sub = `${r.n} van ${r.of} raadden het${r.points ? ` · +${r.points} punten` : ''}`; }
    else if (r?.selfie) { cls = !r.answered ? 'late' : r.correct ? 'good' : 'late'; title = !r.answered ? 'Geen foto' : r.correct ? 'Jouw foto wint! 🏆' : 'Mooie foto!'; sub = r.answered ? `${r.votes} ${r.votes === 1 ? 'stem' : 'stemmen'}${r.points ? ` · +${r.points} punten` : ''}` : 'Volgende keer een foto maken!'; }
    else if (st.q?.type === 'draw' && !r?.correct) { cls = 'bad'; title = 'Helaas!'; sub = `Het was: ${st.q.word || '?'}`; }
    else if (st.q?.type === 'buzzer' && !r?.correct && !r?.wrong) { cls = 'late'; title = r?.buzzed ? 'Net niet' : 'Gemist'; sub = r?.buzzed ? 'Iemand was je voor' : 'Geen punten deze ronde'; }
    else if (r?.author) { cls = 'good'; title = 'Jij was het!'; sub = r.fooled ? `${r.fooled} ${r.fooled === 1 ? 'iemand' : 'mensen'} beetgenomen · +${r.points} punten` : 'Niemand liet zich foppen'; }
    else if (st.q?.type === 'list') { const f = (r?.found || []).length; cls = r?.correct ? 'good' : f ? 'bad' : 'late'; title = r?.correct ? 'Goed bezig!' : f ? 'Niet slecht' : 'Helaas!'; sub = `${f} van ${st.q.count} genoemd${r?.points ? ` · +${r.points + (r.bonus || 0)} punten` : ''}`; }
    else if (st.q?.type === 'buzzer' && r?.wrong) { cls = 'bad'; title = 'Helaas!'; sub = 'Dat was niet goed'; }
    else if (!r || !r.answered) { cls = 'late'; title = 'Te laat!'; sub = 'Geen antwoord gegeven'; }
    else if (r.correct) { cls = 'good'; title = 'Goed!'; sub = st.q.points === 'none' ? 'Oefenvraag, geen punten' : `+${r.points + r.bonus} punten`; }
    else { cls = 'bad'; title = 'Helaas!'; sub = 'Volgende keer beter'; }
    const before = st.prevRanks?.[pid], now = (st.ranks || []).find(p => p.id === pid)?.rank;
    const moved = before && now && before !== now ? `<p class="rankmove">${before > now ? `Je stijgt ${before - now} ${before - now === 1 ? 'plek' : 'plekken'}!` : `Je zakt ${now - before} ${now - before === 1 ? 'plek' : 'plekken'}`}</p>` : '';
    const streak = r?.correct && r.streak >= 2 ? `<p class="streak">Reeks van ${r.streak}!${r.bonus ? ` (+${r.bonus} bonus)` : ''}</p>` : '';
    const wnote = r?.wheel === 'dubbel' ? '<p class="small">🎡 Dubbele punten door het rad!</p>' : r?.penalty ? `<p class="small">🎡 Straf van het rad: −${r.penalty}</p>` : '';
    screen(`<h1 class="ptitle huge">${title}</h1><p class="psub">${sub}</p>${wnote}${streak}<p class="place">${placeLine()}</p>${moved}`, `pcenter result ${cls}`);
    if (r?.correct) { Sound.correct(); navigator.vibrate?.([80, 40, 80]); }
    else if (!r?.selfie && !r?.drew) { Sound.wrong(); navigator.vibrate?.(250); }
  }

  function vScore() {
    screen(`<h1 class="ptitle">Tussenstand</h1><p class="place">${placeLine()}</p><p class="muted">Kijk op de tv wie er bovenaan staat.</p>${(() => { const l = (st.ranks || [])[0]; return l && l.id !== pid && l.score > 0 && st.reactions !== false ? `<p class="small">Gooi een 🍅 naar ${esc(l.name)}!</p>` : ''; })()}`, 'pcenter');
  }

  function vPodium() {
    const r = (st.ranks || []).find(p => p.id === pid);
    const pl = r?.rank;
    const title = pl === 1 ? 'Jij hebt gewonnen!' : pl === 2 ? 'Tweede plaats!' : pl === 3 ? 'Derde plaats!' : `Plek ${pl ?? '?'}`;
    const aw = st.awards?.[pid];
    screen(`<p class="muted">Eindstand</p><h1 class="ptitle huge">${title}</h1><p class="psub">${r?.score ?? 0} punten</p>
      ${aw ? `<div class="pcert"><p class="muted small">Jouw oorkonde: <b>${esc(aw.title)}</b></p><img id="certimg" alt="Jouw oorkonde" hidden><p class="muted small" id="certload">Oorkonde maken…</p>
        <button class="btn big" id="certsave" hidden>Oorkonde opslaan</button><p class="muted small" id="certtip" hidden>Lukt opslaan niet? Houd de afbeelding ingedrukt.</p></div>`
        : '<p class="muted">Kijk naar de tv voor het podium.</p>'}`, `pcenter result ${pl && pl <= 3 ? 'good' : ''}`);
    if (aw) showCert(aw);
  }
  let certCache = { key: '', url: '', blob: null };
  async function showCert(aw) {
    const key = JSON.stringify([aw, myAvatar.length, st.date]);
    if (certCache.key !== key) {
      const c = await KQAward.draw({ ...aw, name: me()?.name || myName, avatar: myAvatar, quizName: st.quizName, date: st.date });
      certCache = { key, url: c.toDataURL('image/jpeg', 0.92), blob: await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)) };
    }
    const img = $('#certimg'); if (!img) return;
    img.src = certCache.url; img.hidden = false;
    $('#certload').hidden = true; $('#certsave').hidden = false; $('#certtip').hidden = false;
    $('#certsave').onclick = async () => {
      const fname = 'oorkonde-' + (me()?.name || myName).replace(/[^\w-]+/g, '') + '.jpg';
      const file = new File([certCache.blob], fname, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Mijn oorkonde van De Slimste Lemmens' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const a = document.createElement('a'); a.href = certCache.url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    };
  }

  renderJoin();
})();
