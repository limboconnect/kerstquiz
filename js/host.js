// Tv-scherm: leidt het spel en houdt de score bij
(() => {
  const { sb, SHAPES, shapeSvg, esc, typeMatches, normQuestion, DEMO, $, $$ } = KQ;
  const LS = 'kq_host_v1';
  const app = $('#app');

  let S = load();
  let resumeOffer = S.phase !== 'setup' && !!S.pin;
  if (!resumeOffer) S = blank();

  let ch = null, tick = null, introT = null, online = new Set(), connState = 'uit', qInfo = null, lastTickSec = null;

  function blank() {
    return { pin: null, phase: 'setup', players: {}, qi: -1, questions: [], demo: false,
      answers: {}, qStart: 0, qDur: 0, results: null };
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(LS)); if (s && s.phase) return s; } catch (e) { }
    return blank();
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { } }
  const cur = () => S.questions[S.qi];
  const players = () => Object.values(S.players);

  // ---------- Home Assistant ----------
  function ha(type, data = {}) {
    const url = localStorage.getItem('kq_ha_url'), tok = localStorage.getItem('kq_ha_token');
    if (!url || !tok) return Promise.resolve(null);
    return fetch(url.replace(/\/+$/, '') + '/api/events/kerstquiz', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, ...data })
    }).then(r => r.ok).catch(e => { console.warn('Home Assistant:', e); return false; });
  }

  // ---------- Realtime ----------
  function connect() {
    if (ch) sb.removeChannel(ch);
    ch = sb.channel('kq-' + S.pin, { config: { broadcast: { self: false }, presence: { key: 'host' } } });
    ch.on('broadcast', { event: 'join' }, ({ payload }) => onJoin(payload))
      .on('broadcast', { event: 'answer' }, ({ payload }) => onAnswer(payload))
      .on('broadcast', { event: 'sync' }, () => sendState())
      .on('presence', { event: 'sync' }, () => {
        online = new Set(Object.keys(ch.presenceState()));
        updateLive();
      })
      .subscribe(status => {
        connState = status === 'SUBSCRIBED' ? 'verbonden' : status.toLowerCase();
        updateLive();
        if (status === 'SUBSCRIBED') { ch.track({ role: 'host' }); sendState(); }
      });
  }
  function send(event, payload) { if (ch) ch.send({ type: 'broadcast', event, payload }); }

  function ranks() {
    return players().slice().sort((a, b) => b.score - a.score)
      .map((p, i) => ({ id: p.id, name: p.name, score: p.score, last: p.last || 0, rank: i + 1 }));
  }
  function publicQ(q) {
    return { type: q.type, text: q.text, image_url: q.image_url || null, answers: q.answers,
      slider_min: q.slider_min, slider_max: q.slider_max, slider_step: q.slider_step,
      time_limit: q.time_limit, points: q.points, round: q.round || '' };
  }
  function sendState() {
    const st = { phase: S.phase, pin: S.pin, qi: S.qi, total: S.questions.length,
      players: players().map(p => ({ id: p.id, name: p.name, score: p.score })) };
    if (S.phase === 'video' || S.phase === 'suspense') { st.q = publicQ(cur()); }
    if (S.phase === 'intro' || S.phase === 'question') {
      st.q = publicQ(cur());
      st.remaining = S.phase === 'question' ? Math.max(0, S.qStart + S.qDur - Date.now()) : cur().time_limit * 1000;
      st.answered = Object.keys(S.answers);
    }
    if (S.phase === 'reveal' || S.phase === 'scoreboard') {
      st.q = publicQ(cur());
      st.results = S.results;
      st.prevRanks = S.prevRanks || {};
    }
    if (S.phase !== 'lobby') st.ranks = ranks();
    send('state', st);
  }

  function onJoin({ id, name, avatar } = {}) {
    name = String(name || '').trim().slice(0, 16);
    if (!id || !name) return;
    const okAv = typeof avatar === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) && avatar.length < 300000;
    if (S.players[id]) {
      S.players[id].name = uniqueName(name, id);
      if (okAv && S.players[id].avatar !== avatar) { S.players[id].avatar = avatar; S.players[id].fresh = Date.now(); Sound.join(); }
    } else {
      S.players[id] = { id, name: uniqueName(name, id), score: 0, streak: 0, last: 0, avatar: okAv ? avatar : null, fresh: Date.now() };
      Sound.join();
    }
    save();
    if (S.phase === 'lobby') render(); else updateLive();
    sendState();
  }
  function uniqueName(name, id) {
    const taken = new Set(players().filter(p => p.id !== id).map(p => p.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    let n = 2;
    while (taken.has((name + ' ' + n).toLowerCase())) n++;
    return name + ' ' + n;
  }
  function kick(id) {
    delete S.players[id];
    delete S.answers[id];
    save();
    send('kicked', { id });
    render();
    sendState();
  }

  function onAnswer({ id, qi, value } = {}) {
    if (S.phase !== 'question' || qi !== S.qi || !S.players[id]) return;
    if (!S.answers[id]) {
      S.answers[id] = { value, t: Date.now() - S.qStart };
      save();
      updateLive();
      Sound.ping();
    }
    send('got', { id, qi });
    const expected = players().filter(p => online.has(p.id));
    const need = expected.length ? expected : players();
    if (need.every(p => S.answers[p.id])) reveal();
  }

  // ---------- Spelverloop ----------
  async function loadQuestions() {
    const { data, error } = await sb.from('questions').select('*').order('position').order('created_at');
    if (error) return { list: DEMO, demo: true, err: error.message };
    if (!data || !data.length) return { list: DEMO, demo: true };
    return { list: data, demo: false };
  }

  function startGame() {
    S = blank();
    S.questions = qInfo.list.map(normQuestion);
    S.demo = qInfo.demo;
    S.pin = String(Math.floor(100000 + Math.random() * 900000));
    S.phase = 'lobby';
    save();
    Sound.init();
    connect();
    render();
    Sound.lobby();
    ha('lobby', { pin: S.pin });
  }

  function nextQuestion() {
    clearTimeout(introT); clearInterval(tick);
    S.qi++;
    if (S.qi >= S.questions.length) return podium();
    S.answers = {};
    S.results = null;
    ha('question', { number: S.qi + 1, total: S.questions.length });
    if (ytId(cur().video_url)) return startVideo();
    startIntro();
  }

  function startIntro() {
    S.phase = 'intro';
    save();
    Sound.stopLoop();
    Sound.whoosh();
    if (S.qi === S.questions.length - 1 || cur().points === 'double') setTimeout(() => Sound.sting(), 350);
    render();
    sendState();
    clearTimeout(introT);
    introT = setTimeout(beginAnswering, 4500);
  }

  // ---------- YouTube ----------
  function ytId(url) {
    const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  let ytReady = null, ytPlayer = null, videoT = null;
  function loadYT() {
    if (ytReady) return ytReady;
    ytReady = new Promise(res => {
      if (window.YT && YT.Player) return res();
      window.onYouTubeIframeAPIReady = res;
      const sc = document.createElement('script');
      sc.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(sc);
      setTimeout(res, 8000);
    });
    return ytReady;
  }
  function startVideo() {
    S.phase = 'video';
    save();
    Sound.stopLoop();
    render();
    sendState();
  }
  async function mountVideo() {
    const q = cur(), id = ytId(q.video_url);
    const start = Number(q.video_start) || 0, end = Number(q.video_end) || 0;
    clearTimeout(videoT);
    if (end > start) videoT = setTimeout(videoDone, (end - start + 6) * 1000);
    await loadYT();
    if (S.phase !== 'video' || !$('#yt')) return;
    if (!(window.YT && YT.Player)) {
      $('#yt').outerHTML = `<iframe class="ytframe" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&start=${start}${end ? '&end=' + end : ''}&rel=0" allow="autoplay; encrypted-media" allowfullscreen title="Videofragment"></iframe>`;
      return;
    }
    const vars = { autoplay: 1, controls: 1, rel: 0, modestbranding: 1, playsinline: 1, start };
    if (end > start) vars.end = end;
    ytPlayer = new YT.Player('yt', {
      videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: vars,
      events: {
        onReady: e => { e.target.playVideo(); },
        onStateChange: e => { if (e.data === YT.PlayerState.ENDED) videoDone(); }
      }
    });
  }
  function videoDone() {
    clearTimeout(videoT);
    if (S.phase !== 'video') return;
    try { ytPlayer && ytPlayer.destroy(); } catch (e) { }
    ytPlayer = null;
    startIntro();
  }

  function beginAnswering() {
    S.phase = 'question';
    S.qStart = Date.now();
    S.qDur = cur().time_limit * 1000;
    save();
    render();
    sendState();
    Sound.question();
    startTick();
  }

  function startTick() {
    clearInterval(tick);
    lastTickSec = null;
    tick = setInterval(() => {
      const rem = S.qStart + S.qDur - Date.now();
      const sec = Math.max(0, Math.ceil(rem / 1000));
      const el = $('#timer');
      if (el) {
        el.querySelector('b').textContent = sec;
        el.classList.toggle('hurry', sec <= 5);
        el.querySelector('.ring').style.strokeDashoffset = String(276.5 * (1 - Math.max(0, rem) / S.qDur));
      }
      document.body.classList.toggle('hurry', sec <= 5 && rem > 0);
      if (sec <= 5 && sec > 0 && sec !== lastTickSec) { if (lastTickSec === null || lastTickSec > 5) Sound.clock(); lastTickSec = sec; Sound.tick(); Sound.heartbeat(); }
      else if (sec > 5) lastTickSec = sec;
      if (rem <= 0) reveal();
    }, 200);
  }

  function evaluate(q, a) {
    if (!a) return { correct: false, factor: 0 };
    if (q.type === 'quiz' || q.type === 'truefalse') {
      return { correct: q.correct.map(Number).includes(Number(a.value)), factor: 1 };
    }
    if (q.type === 'slider') {
      const v = Number(a.value), c = Number(q.correct[0]), m = Number(q.margin || 0);
      const d = Math.abs(v - c);
      if (d <= m) return { correct: true, factor: m > 0 ? 1 - 0.5 * (d / m) : 1 };
      return { correct: false, factor: 0 };
    }
    if (q.type === 'type') return { correct: typeMatches(a.value, q.correct), factor: 1 };
    return { correct: false, factor: 0 };
  }

  function reveal() {
    if (S.phase !== 'question') return;
    clearInterval(tick);
    document.body.classList.remove('hurry');
    Sound.stopClock();
    S.prevRanks = Object.fromEntries(ranks().map(r => [r.id, r.rank]));
    S.prevScores = Object.fromEntries(players().map(p => [p.id, p.score || 0]));
    S.prevLeader = ranks()[0]?.id || null;
    const q = cur();
    const res = {};
    let nCorrect = 0, nAns = 0;
    for (const p of players()) {
      const a = S.answers[p.id];
      const ev = evaluate(q, a);
      let pts = 0, bonus = 0;
      if (a) nAns++;
      if (ev.correct) {
        nCorrect++;
        p.streak = (p.streak || 0) + 1;
        if (q.points !== 'none') {
          pts = Math.round(1000 * (1 - Math.min(1, a.t / S.qDur) / 2) * ev.factor) * (q.points === 'double' ? 2 : 1);
          bonus = p.streak >= 2 ? Math.min((p.streak - 1) * 100, 500) : 0;
        }
      } else {
        p.streak = 0;
      }
      p.last = pts + bonus;
      p.score = (p.score || 0) + pts + bonus;
      res[p.id] = { answered: !!a, correct: ev.correct, points: pts, bonus, streak: p.streak, value: a ? a.value : null };
    }
    S.results = res;
    S.phase = 'suspense';
    save();
    Sound.stopLoop();
    Sound.drumroll(2.2, false);
    render();
    sendState();
    const total = players().length || 1;
    ha('suspense', { number: S.qi + 1 });
    setTimeout(() => {
      if (S.phase !== 'suspense') return;
      S.phase = 'reveal';
      save();
      Sound.reveal();
      render();
      sendState();
      ha('reveal', { number: S.qi + 1, correct: nCorrect, answered: nAns, players: total, correct_ratio: Math.round(nCorrect / total * 100) / 100 });
    }, 2300);
  }

  function scoreboard() {
    S.phase = 'scoreboard';
    save();
    render();
    Sound.bells();
    sendState();
    ha('scoreboard', { leader: ranks()[0]?.name || '' });
  }

  function podium() {
    clearInterval(tick); clearTimeout(introT);
    S.phase = 'podium';
    save();
    Sound.stopLoop();
    render();
    sendState();
    Sound.drumroll(3.5);
    setTimeout(() => { Sound.fanfare(); confetti(); }, 3700);
    const r = ranks();
    setTimeout(() => ha('winner', { name: r[0]?.name || '', score: r[0]?.score || 0 }), 4000);
  }

  function primary() {
    if (S.phase === 'lobby' && players().length) { Sound.hohoho(); nextQuestion(); }
    else if (S.phase === 'question') reveal();
    else if (S.phase === 'video') videoDone();
    else if (S.phase === 'reveal') scoreboard();
    else if (S.phase === 'scoreboard') nextQuestion();
  }

  // Eigen muziek uit Supabase Storage (map "muziek")
  async function loadTracks() {
    try {
      // standaard: muziek die in de site zelf zit; eigen uploads gaan voor
      const t = { lobby: 'music/lobby.mp3', vraag: 'music/vraag.mp3', podium: 'music/podium.mp3' };
      Sound.setTracks(t);
      const { data, error } = await sb.storage.from(KQ.cfg.bucket).list('muziek');
      if (error || !data) return;
      data.forEach(f => {
        if (['lobby', 'vraag', 'podium'].includes(f.name)) {
          t[f.name] = sb.storage.from(KQ.cfg.bucket).getPublicUrl('muziek/' + f.name).data.publicUrl + '?v=' + encodeURIComponent(f.updated_at || '');
        }
      });
      Sound.setTracks(t);
      musicInfo = Object.keys(t).filter(k => !String(t[k]).startsWith('music/'));
    } catch (e) { console.warn(e); }
  }
  let musicInfo = [];

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas');
    c.className = 'confetti';
    document.body.appendChild(c);
    const x = c.getContext('2d');
    const W = c.width = innerWidth, H = c.height = innerHeight;
    const cols = ['#e8b84a', '#e05a47', '#f2efe6', '#2fa866', '#6f9cf0'];
    const parts = Array.from({ length: 180 }, () => ({ x: Math.random() * W, y: -Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 3,
      vy: 2 + Math.random() * 3, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2, w: 6 + Math.random() * 8, c: cols[Math.floor(Math.random() * cols.length)] }));
    const end = Date.now() + 9000;
    (function frame() {
      x.clearRect(0, 0, W, H);
      parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += p.vr; if (p.y > H + 20 && Date.now() < end - 2500) { p.y = -20; p.x = Math.random() * W; }
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); x.restore(); });
      if (Date.now() < end && S.phase === 'podium') requestAnimationFrame(frame); else c.remove();
    })();
  }

  // ---------- Weergave ----------
  const icons = {
    sound: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    full: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
  };

  const AVC = ['#c0392b', '#1e7a46', '#9a6200', '#2b62b8', '#8e44ad', '#d35400'];
  function av(id, cls = '') {
    const p = S.players[id];
    if (!p) return '';
    if (p.avatar) return `<img class="av ${cls}" src="${p.avatar}" alt="">`;
    return `<span class="av ini ${cls}" style="background:${AVC[(p.name.charCodeAt(0) || 0) % AVC.length]}">${esc((p.name[0] || '?').toUpperCase())}</span>`;
  }

  function topbar(left) {
    return `<header class="tvbar">
      <div class="tvleft">${left}</div>
      <div class="tvright">
        <span class="live" id="live"></span>
        <button class="icon" id="mute" aria-label="Geluid aan/uit">${Sound.isMuted() ? icons.mute : icons.sound}</button>
        <button class="icon" id="full" aria-label="Volledig scherm">${icons.full}</button>
        <button class="icon stopbtn" id="stopgame" aria-label="Spel stoppen" title="Spel stoppen">${icons.stop}</button>
      </div></header>`;
  }
  function updateLive() {
    const el = $('#live');
    if (el) {
      const n = players().length;
      const on = players().filter(p => online.has(p.id)).length;
      el.innerHTML = `<i class="dot ${connState === 'verbonden' ? 'ok' : 'bad'}"></i>${connState === 'verbonden' ? `${on}/${n} online` : esc(connState)} · PIN ${esc(S.pin || '')}`;
    }
    const a = $('#answered');
    if (a && a.textContent !== String(Object.keys(S.answers).length)) {
      a.textContent = Object.keys(S.answers).length;
      a.parentElement.classList.remove('bump'); void a.offsetWidth; a.parentElement.classList.add('bump');
    }
    $$('[data-who]').forEach(el => el.classList.toggle('on', !!S.answers[el.dataset.who]));
  }
  function bindCommon() {
    const m = $('#mute');
    if (m) m.onclick = () => { Sound.setMuted(!Sound.isMuted()); m.innerHTML = Sound.isMuted() ? icons.mute : icons.sound; };
    const f = $('#full');
    const sg = $('#stopgame');
    if (sg) sg.onclick = openStopMenu;
    if (f) f.onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
    $$('[data-act]').forEach(b => b.onclick = () => ({ primary, reveal, podium, newGame })[b.dataset.act]());
    updateLive();
  }

  function render() {
    document.body.className = 'tv phase-' + S.phase;
    if (S.phase !== 'question') document.body.classList.remove('hurry');
    const r = { setup: renderSetup, lobby: renderLobby, intro: renderIntro, question: renderQuestion, video: renderVideo,
      suspense: renderSuspense, reveal: renderReveal, scoreboard: renderScoreboard, podium: renderPodium }[S.phase];
    r();
  }

  async function renderSetup() {
    app.innerHTML = `<main class="setup"><h1 class="title">Kerstquiz</h1><p class="muted">Vragen laden…</p></main>`;
    [qInfo] = await Promise.all([loadQuestions(), loadTracks()]);
    const haUrl = localStorage.getItem('kq_ha_url') || '';
    const haTok = localStorage.getItem('kq_ha_token') || '';
    app.innerHTML = `<main class="setup">
      <h1 class="title">Kerstquiz<small>Villa Lemmens</small></h1>
      ${resumeOffer ? `<section class="card">
        <h2>Spel hervatten?</h2>
        <p>Er loopt nog een spel: PIN ${esc(S.pin)}, ${players().length} spelers, bij vraag ${Math.max(1, S.qi + 1)} van ${S.questions.length}.</p>
        <div class="row"><button class="btn" id="resume">Doorgaan</button><button class="btn ghost" id="discard">Weggooien</button></div>
      </section>` : ''}
      <section class="card">
        <h2>Vragen</h2>
        <p>${qInfo.demo ? `Nog geen eigen vragen gevonden. Je speelt met <b>${DEMO.length} voorbeeldvragen</b>.` : `<b>${qInfo.list.length} vragen</b> klaar.`}</p>
        ${qInfo.err ? `<p class="warn">Database niet bereikbaar: ${esc(qInfo.err)}. Heb je setup.sql al uitgevoerd?</p>` : ''}
        <p class="muted small">Muziek: ${musicInfo.length ? 'eigen uploads (' + musicInfo.join(', ') + ')' : 'standaard kerstmuziek'}</p>
        <a class="link" href="admin.html">Vragen en muziek beheren</a>
      </section>
      <details class="card">
        <summary>Home Assistant (optioneel)</summary>
        <p class="muted">Lampen laten meedoen. Gebruik je https-adres van HA. De token blijft alleen in deze browser bewaard.</p>
        <label>HA-adres<input id="haurl" type="url" placeholder="https://ha.jouwdomein.nl" value="${esc(haUrl)}"></label>
        <label>Long-lived access token<input id="hatok" type="password" autocomplete="off" value="${esc(haTok)}"></label>
        <div class="row"><button class="btn ghost" id="hasave">Opslaan en testen</button><span id="hastat" class="muted"></span></div>
      </details>
      <button class="btn big" id="start">Start nieuw spel</button>
    </main>`;
    $('#start').onclick = () => { resumeOffer = false; startGame(); };
    $('#hasave').onclick = async () => {
      localStorage.setItem('kq_ha_url', $('#haurl').value.trim());
      localStorage.setItem('kq_ha_token', $('#hatok').value.trim());
      $('#hastat').textContent = 'Testen…';
      const ok = await ha('test');
      $('#hastat').textContent = ok === null ? 'Uitgeschakeld (leeg).' : ok ? 'Gelukt! Event "kerstquiz" verstuurd.' : 'Mislukt. Kijk bij CORS en het adres (zie README).';
    };
    if (resumeOffer) {
      $('#resume').onclick = () => {
        resumeOffer = false;
        if (S.phase === 'video' || S.phase === 'intro' || S.phase === 'question') { S.phase = 'question'; reveal(); }
        if (S.phase === 'suspense') S.phase = 'reveal';
        connect(); render(); if (S.phase === 'lobby') Sound.lobby();
      };
      $('#discard').onclick = () => { resumeOffer = false; S = blank(); save(); render(); };
    }
  }

  function qrSvg(url) {
    try {
      const q = qrcode(0, 'M'); q.addData(url); q.make();
      return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) { return ''; }
  }

  function renderLobby() {
    const url = new URL('play.html?pin=' + S.pin, location.href).href;
    const short = new URL('play.html', location.href).href.replace(/^https?:\/\//, '');
    const list = players();
    app.innerHTML = `<main class="screen lobby">
      ${topbar('<span class="brand">Kerstquiz <small>Villa Lemmens</small></span>')}
      <section class="join">
        <div class="qr">${qrSvg(url)}</div>
        <div class="joininfo">
          <p class="muted">Scan de code of ga naar</p>
          <p class="url">${esc(short)}</p>
          <p class="muted">Game-PIN</p>
          <p class="pin">${esc(S.pin.slice(0, 3))} ${esc(S.pin.slice(3))}</p>
          ${S.demo ? '<p class="muted small">Voorbeeldvragen actief</p>' : ''}
        </div>
      </section>
      <section class="chips">${list.length ? list.map((p, i) => `<button class="pcard ${Date.now() - (p.fresh || 0) < 2500 ? 'fresh' : ''}" style="--tilt:${((i * 37) % 9) - 4}deg" data-kick="${esc(p.id)}" title="Klik om te verwijderen">${av(p.id)}<span>${esc(p.name)}</span></button>`).join('') : '<p class="muted">Wachten op spelers…</p>'}</section>
      <footer class="tvfoot"><span class="count">${list.length} ${list.length === 1 ? 'speler' : 'spelers'}</span>
        <button class="btn big" data-act="primary" ${list.length ? '' : 'disabled'}>Start quiz</button></footer>
    </main>`;
    $$('[data-kick]').forEach(b => b.onclick = () => kick(b.dataset.kick));
    bindCommon();
  }

  function qHeader() {
    const q = cur();
    return `${q.round ? esc(q.round) + ' · ' : ''}Vraag ${S.qi + 1} van ${S.questions.length}${q.points === 'double' ? ' · <b class="gold">Dubbele punten</b>' : ''}${q.points === 'none' ? ' · Oefenvraag' : ''}`;
  }

  function renderIntro() {
    const q = cur();
    const last = S.qi === S.questions.length - 1;
    const splash = last ? 'Laatste vraag!' : q.points === 'double' ? 'Dubbele punten!' : '';
    app.innerHTML = `<main class="screen intro">
      ${topbar(qHeader())}
      <div class="qbadge"><span>Vraag</span><b>${S.qi + 1}</b></div>
      ${splash ? `<div class="splash">${splash}${last && q.points === 'double' ? '<small>Dubbele punten</small>' : ''}</div>` : ''}
      <h1 class="qtext big">${esc(q.text)}</h1>
      <div class="bar"><i></i></div>
    </main>`;
    bindCommon();
  }

  function renderVideo() {
    app.innerHTML = `<main class="screen videoscr">
      ${topbar(qHeader() + ' · <b class="gold">Kijk goed!</b>')}
      <div class="video"><div id="yt"></div></div>
      <footer class="tvfoot"><span class="muted">Na het fragment volgt de vraag</span><button class="btn big" data-act="primary">Naar de vraag</button></footer>
    </main>`;
    bindCommon();
    mountVideo();
  }

  function renderSuspense() {
    const q = cur();
    const n = Object.keys(S.answers).length;
    app.innerHTML = `<main class="screen suspense">
      ${topbar(qHeader())}
      <h1 class="qtext small">${esc(q.text)}</h1>
      ${q.type === 'quiz' || q.type === 'truefalse' ? `<div class="shake">${tiles(q, 'question')}</div>` : ''}
      <div class="suspense-msg"><span>${n === players().length ? 'Iedereen heeft geantwoord' : 'De tijd is om'}</span><b>Wat is het goede antwoord?</b></div>
    </main>`;
    bindCommon();
  }

  function tiles(q, mode) {
    return `<div class="tiles n${q.answers.length}">${q.answers.map((a, i) => {
      const ok = q.correct.map(Number).includes(i);
      const cls = mode === 'reveal' ? (ok ? 'ok' : 'dim') : '';
      return `<div class="tile ${cls}" style="background:${SHAPES[i].color}">${shapeSvg(i, 44)}<span>${esc(a)}</span>${mode === 'reveal' && ok ? icons.check : ''}</div>`;
    }).join('')}</div>`;
  }

  function renderQuestion() {
    const q = cur();
    let body;
    if (q.type === 'quiz' || q.type === 'truefalse') body = tiles(q, 'question');
    else if (q.type === 'slider') body = `<p class="hint">Kies een getal tussen <b>${q.slider_min}</b> en <b>${q.slider_max}</b> op je telefoon</p>`;
    else body = `<p class="hint">Typ je antwoord op je telefoon</p>`;
    const rem = Math.max(0, Math.ceil((S.qStart + S.qDur - Date.now()) / 1000));
    app.innerHTML = `<main class="screen question">
      ${topbar(qHeader())}
      <h1 class="qtext">${esc(q.text)}</h1>
      <div class="qmid">
        <div class="timer" id="timer"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="44"/><circle class="ring" cx="50" cy="50" r="44" style="stroke-dashoffset:${276.5 * (1 - Math.max(0, S.qStart + S.qDur - Date.now()) / S.qDur)}"/></svg><b>${rem}</b></div>
        ${q.image_url ? `<img class="qimg" src="${esc(q.image_url)}" alt="">` : ytId(q.video_url) ? `<img class="qimg" src="https://i.ytimg.com/vi/${ytId(q.video_url)}/hqdefault.jpg" alt="">` : '<div class="qimg empty"></div>'}
        <div class="answered"><span id="answered">${Object.keys(S.answers).length}</span><small>antwoorden</small></div>
      </div>
      ${body}
      <footer class="tvfoot"><div class="who">${players().map(p => `<span class="wchip ${S.answers[p.id] ? 'on' : ''}" data-who="${esc(p.id)}">${av(p.id, 'sm')}${esc(p.name)}</span>`).join('')}</div>
        <button class="btn ghost" data-act="reveal">Tijd stoppen</button></footer>
    </main>`;
    bindCommon();
  }

  function renderReveal() {
    const q = cur();
    const res = S.results || {};
    const vals = Object.entries(res).filter(([, r]) => r.answered);
    let body = '';
    if (q.type === 'quiz' || q.type === 'truefalse') {
      const counts = q.answers.map((_, i) => vals.filter(([, r]) => Number(r.value) === i).length);
      const max = Math.max(1, ...counts);
      body = `<div class="dist">${q.answers.map((a, i) => {
        const ok = q.correct.map(Number).includes(i);
        return `<div class="dcol ${ok ? 'ok' : 'no'}"><span class="dnum">${counts[i]}</span>
          <div class="dbar" style="height:${Math.max(4, counts[i] / max * 100)}%;background:${SHAPES[i].color}"></div>
          <div class="dlab" style="color:${SHAPES[i].color}">${shapeSvg(i, 26)}${ok ? `<span class="okmark">${icons.check}</span>` : ''}</div></div>`;
      }).join('')}</div>${tiles(q, 'reveal')}`;
    } else if (q.type === 'slider') {
      const c = Number(q.correct[0]);
      const list = vals.map(([id, r]) => ({ name: S.players[id]?.name || '?', v: Number(r.value), ok: r.correct }))
        .sort((a, b) => Math.abs(a.v - c) - Math.abs(b.v - c)).slice(0, 8);
      body = `<p class="bignum">Het antwoord is <b>${c}</b>${q.margin ? ` <small>(goed binnen ±${q.margin})</small>` : ''}</p>
        <ul class="guesses">${list.map(g => `<li class="${g.ok ? 'ok' : ''}"><span>${esc(g.name)}</span><b>${g.v}</b></li>`).join('')}</ul>`;
    } else {
      const groups = {};
      vals.forEach(([, r]) => {
        const k = String(r.value || '').trim();
        if (!k) return;
        const key = k.toLowerCase();
        groups[key] = groups[key] || { text: k, n: 0, ok: r.correct };
        groups[key].n++;
      });
      const list = Object.values(groups).sort((a, b) => b.n - a.n).slice(0, 8);
      body = `<p class="bignum">Goed antwoord: <b>${esc(q.correct[0] || '')}</b></p>
        <ul class="guesses">${list.map(g => `<li class="${g.ok ? 'ok' : ''}"><span>${esc(g.text)}</span><b>${g.n}×</b></li>`).join('')}</ul>`;
    }
    const nOk = Object.values(res).filter(r => r.correct).length;
    app.innerHTML = `<main class="screen reveal">
      ${topbar(qHeader())}
      <h1 class="qtext small">${esc(q.text)}</h1>
      ${q.image_url && q.type !== 'quiz' && q.type !== 'truefalse' ? `<img class="qimg sm" src="${esc(q.image_url)}" alt="">` : ''}
      ${body}
      <footer class="tvfoot"><span class="count">${nOk} van ${players().length} goed</span>
        <button class="btn big" data-act="primary">Volgende</button></footer>
    </main>`;
    bindCommon();
  }

  function renderScoreboard() {
    const all = ranks(), r = all.slice(0, 5);
    const last = S.qi >= S.questions.length - 1;
    const prev = S.prevRanks || {}, prevScores = S.prevScores || {};
    const leader = all[0];
    const newLeader = S.qi > 0 && leader && S.prevLeader && leader.id !== S.prevLeader && leader.score > 0;
    const gap = all.length > 1 ? all[0].score - all[1].score : 0;
    const move = p => { const d = (prev[p.id] || p.rank) - p.rank; return d > 0 ? `<span class="mv up">▲ ${d}</span>` : d < 0 ? `<span class="mv down">▼ ${-d}</span>` : ''; };
    app.innerHTML = `<main class="screen scoreboard">
      ${topbar(qHeader())}
      <h1 class="title">Tussenstand</h1>
      ${newLeader ? `<div class="banner">Nieuwe koploper: <b>${esc(leader.name)}</b></div>` : gap > 0 && gap < 400 && all.length > 1 ? `<div class="banner calm">Het is spannend: nog maar <b>${gap}</b> punten verschil!</div>` : ''}
      <ol class="board">${r.map((p, i) => `<li data-id="${esc(p.id)}" data-old="${Math.min(prev[p.id] || p.rank, r.length + 1)}">
        <span class="rank">${p.rank}</span><span class="name">${av(p.id, 'md')}<span class="nm">${esc(p.name)}${move(p)}${(S.players[p.id]?.streak || 0) >= 2 ? `<small class="streak">reeks van ${S.players[p.id].streak} goed</small>` : ''}</span></span>
        <span class="delta">${p.last ? '+' + p.last : ''}</span><span class="score" data-from="${prevScores[p.id] ?? p.score}" data-to="${p.score}">${prevScores[p.id] ?? p.score}</span></li>`).join('')}</ol>
      <footer class="tvfoot"><span></span><button class="btn big" data-act="primary">${last ? 'Naar de uitslag' : 'Volgende vraag'}</button></footer>
    </main>`;
    bindCommon();
    // rijen starten op hun oude plek en schuiven naar de nieuwe
    const rows = $$('.board li');
    const h = rows[0] ? rows[0].getBoundingClientRect().height + parseFloat(getComputedStyle($('.board')).rowGap || 0) : 0;
    rows.forEach((li, i) => { li.style.transform = `translateY(${(Number(li.dataset.old) - 1 - i) * h}px)`; });
    setTimeout(() => {
      rows.forEach(li => { li.style.transition = 'transform .9s cubic-bezier(.2,.8,.2,1)'; li.style.transform = ''; });
      $$('.board .score').forEach(el => countUp(el, Number(el.dataset.from), Number(el.dataset.to)));
    }, 700);
    if (newLeader) setTimeout(() => { Sound.sting(); Sound.wow(); }, 900);
  }
  function countUp(el, from, to) {
    if (from === to) return;
    const t0 = performance.now(), dur = 1200;
    (function f(t) {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  function renderPodium() {
    const r = ranks();
    const spot = (p, place, delay) => p ? `<div class="pod p${place}" style="animation-delay:${delay}s">
        ${av(p.id, 'big')}<div class="pname">${esc(p.name)}</div><div class="pscore">${p.score}</div>
        <div class="block"><span>${place}</span></div></div>` : `<div class="pod p${place} emptyspot"></div>`;
    app.innerHTML = `<main class="screen podium">
      ${topbar('<span class="brand">Kerstquiz <small>Villa Lemmens</small></span>')}
      <h1 class="title">En de winnaar is…</h1>
      <div class="pods">${spot(r[1], 2, 1.8)}${spot(r[0], 1, 3.6)}${spot(r[2], 3, 0.4)}</div>
      ${r.length > 3 ? `<ol class="rest" start="4">${r.slice(3).map(p => `<li><span>${esc(p.name)}</span><b>${p.score}</b></li>`).join('')}</ol>` : ''}
      <footer class="tvfoot"><span></span><button class="btn ghost" data-act="newGame">Nieuw spel</button></footer>
    </main>`;
    bindCommon();
  }

  function openStopMenu() {
    if ($('.modal')) return;
    const scores = S.phase !== 'lobby' && S.qi >= 0 && players().length;
    const m = document.createElement('div');
    m.className = 'modal';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'mtitle');
    m.innerHTML = `<div class="card">
      <h2 id="mtitle">Spel stoppen?</h2>
      <p class="muted">${scores ? `Jullie zijn bij vraag ${S.qi + 1} van ${S.questions.length}.` : 'Het spel is nog niet begonnen.'}</p>
      <div class="stack">
        ${scores ? '<button class="btn" data-m="podium">Direct naar de uitslag</button>' : ''}
        <button class="btn ghost danger" data-m="end">Spel beëindigen${scores ? ' (zonder uitslag)' : ''}</button>
        <button class="btn ghost" data-m="cancel">Doorgaan met spelen</button>
      </div></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc_);
    m.onclick = e => { if (e.target === m) close(); };
    m.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const act = b.dataset.m;
      close();
      if (act === 'podium') { stopRunning(); podium(); }
      if (act === 'end') newGame();
    });
    m.querySelector('[data-m="cancel"]').focus();
  }
  function stopRunning() {
    clearInterval(tick); clearTimeout(introT); clearTimeout(videoT);
    try { ytPlayer && ytPlayer.destroy(); } catch (e) { }
    ytPlayer = null;
    document.body.classList.remove('hurry');
  }

  function newGame() {
    stopRunning();
    clearInterval(tick); clearTimeout(introT);
    Sound.stopLoop();
    if (ch) { send('state', { phase: 'ended', players: [] }); sb.removeChannel(ch); ch = null; }
    S = blank(); save(); render();
  }

  document.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea, select, button, a, summary') || $('.modal')) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); primary(); }
  });

  render();
})();
