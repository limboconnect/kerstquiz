// Tv-scherm: leidt het spel en houdt de score bij
(() => {
  const { sb, SHAPES, shapeSvg, esc, typeMatches, normQuestion, listItems, DEMO, $, $$, padSize, padDraw, padAdd, wordMask } = KQ;
  const LS = 'kq_host_v1';
  const app = $('#app');

  let S = load();
  let resumeOffer = S.phase !== 'setup' && !!S.pin;
  if (!resumeOffer) S = blank();

  let ch = null, tick = null, introT = null, online = new Set(), connState = 'uit', qInfo = null, lastTickSec = null;
  let quizList = [], tvQuiz = localStorage.getItem('kq_tv_quiz') || null;
  let rkey = localStorage.getItem('kq_rkey');
  if (!rkey) { rkey = KQ.uid().replace(/-/g, '').slice(0, 16); localStorage.setItem('kq_rkey', rkey); }
  let rch = null, remoteOn = false, rT = null;
  let reactOff = localStorage.getItem('kq_react_off') === '1';
  let selfies = {};
  let stemList = []; // selfie-foto's alleen in het geheugen, nooit opgeslagen
  let wheelTasks = KQWheel.DEFAULT.slice(), radTrack = null, radList = [], radLast = null, wclockI = null;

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
  const isOn = id => online.has(id) || !!S.players[id]?.bot;
  const stt = p => p.stats || (p.stats = { correct: 0, answered: 0, maxStreak: 0, fastest: null, buzz: 0 });
  const isBuzz = () => S.phase === 'question' && cur()?.type === 'buzzer' && S.buzz;
  // resterende tijd in ms, ook als de klok stilstaat (pauze of buzzer-beurt)
  function remMs() {
    if (S.buzz && S.buzz.turn) return S.buzz.rem;
    if (S.paused && S.phase === 'question') return S.pauseRem || 0;
    return Math.max(0, S.qStart + S.qDur - Date.now());
  }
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
      .on('broadcast', { event: 'buzz' }, ({ payload }) => onBuzz(payload))
      .on('broadcast', { event: 'wheelpick' }, ({ payload }) => { if (payload && S.wheel && payload.id === S.wheel.pid) wheelPick(payload.target); })
      .on('broadcast', { event: 'said' }, ({ payload }) => onSaid(payload))
      .on('broadcast', { event: 'snow' }, ({ payload }) => onSnow(payload))
      .on('broadcast', { event: 'react' }, ({ payload }) => onReact(payload))
      .on('broadcast', { event: 'guess' }, ({ payload }) => cur()?.type === 'draw' ? onDrawGuess(payload) : onGuess(payload))
      .on('broadcast', { event: 'stroke' }, ({ payload }) => onStroke(payload))
      .on('broadcast', { event: 'padundo' }, ({ payload }) => onPadEdit(payload, 'undo'))
      .on('broadcast', { event: 'padclear' }, ({ payload }) => onPadEdit(payload, 'clear'))
      .on('broadcast', { event: 'photo' }, ({ payload }) => onPhoto(payload))
      .on('broadcast', { event: 'listdone' }, ({ payload }) => onListDone(payload))
      .on('broadcast', { event: 'sync' }, () => sendState())
      .on('presence', { event: 'sync' }, () => {
        online = new Set(Object.keys(ch.presenceState()));
        updateLive();
        sendRemote();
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
      said: q.type === 'whosaid' ? q.saidText : undefined,
      drawer: q.type === 'draw' ? q.drawer : undefined, mask: q.type === 'draw' ? wordMask(q.correct[0]) : undefined,
      time_limit: q.time_limit, points: q.points, round: q.round || '', count: q.type === 'list' ? listItems(q).length : undefined, media_type: q.media_type || (q.video_url ? 'video' : null), effect: q.effect || null };
  }
  function sendState() {
    const st = { phase: S.phase, pin: S.pin, qi: S.qi, total: S.questions.length, paused: !!S.paused, reactions: !reactOff,
      players: players().map(p => ({ id: p.id, name: p.name, score: p.score, nick: p.nick || '' })) };
    if (S.phase === 'video' || S.phase === 'suspense') { st.q = publicQ(cur()); }
    if (S.phase === 'lobby') st.prompts = prompts();
    if (S.phase === 'wheel' && S.wheel) { const w = S.wheel; st.wheel = { step: w.step, pid: w.pid, name: S.players[w.pid]?.name || '', task: w.task, outcome: w.outcome || '', resolved: !!w.resolved, clock: w.clockEnd ? Math.max(0, w.clockEnd - Date.now()) : null, clockDone: !!w.clockDone }; st.ranks = ranks(); }
    if (S.phase === 'intro' || S.phase === 'question') {
      st.q = publicQ(cur());
      st.remaining = S.phase === 'question' ? remMs() : cur().time_limit * 1000;
      st.answered = Object.keys(S.answers);
      if (isBuzz()) st.buzz = { order: S.buzz.order, out: S.buzz.out, turn: S.buzz.turn };
    }
    if (S.phase === 'question' && S.selfie) st.selfie = { stage: S.selfie.stage, order: S.selfie.order };
    if (S.phase === 'reveal' || S.phase === 'scoreboard') {
      st.q = publicQ(cur());
      if (cur().type === 'draw') st.q.word = cur().correct[0];
      st.results = S.results;
      st.prevRanks = S.prevRanks || {};
    }
    if (S.phase !== 'lobby') st.ranks = ranks();
    if (S.phase === 'podium' || S.phase === 'awards') { st.awards = S.awards || {}; st.quizName = S.quizName || ''; st.date = dateStr(); }
    send('state', st);
    // het geheime woord alleen voor de tekenaar (zijn telefoon toont het)
    if ((S.phase === 'intro' || S.phase === 'question') && cur()?.type === 'draw') send('drawword', { id: cur().drawer, qi: S.qi, word: cur().correct[0] });
    sendRemote();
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
      S.players[id].nick = pickNick(S.players[id].name, id);
      if (S.phase === 'lobby') entrance(id); else Sound.join();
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
    if (S.phase !== 'question' || qi !== S.qi || !S.players[id] || S.paused || ['buzzer', 'list', 'draw'].includes(cur().type)) return;
    if (cur().type === 'selfie') {
      const o = S.selfie?.order || [], v = Number(value);
      if (S.selfie?.stage !== 'vote' || !(v >= 0 && v < o.length) || o[v] === id) return;
    }
    if (!S.answers[id]) {
      S.answers[id] = { value, t: Date.now() - S.qStart };
      save();
      updateLive();
      Sound.ping();
    }
    send('got', { id, qi });
    const expected = players().filter(p => isOn(p.id));
    const need = expected.length ? expected : players();
    if (need.every(p => S.answers[p.id])) reveal();
  }

  // ---------- Spelverloop ----------
  async function loadQuizzes() {
    const qz = await sb.from('quizzes').select('id,name').order('created_at');
    if (qz.error) { quizList = []; return; }
    const cnt = await sb.from('questions').select('quiz_id');
    const c = {};
    (cnt.data || []).forEach(r => { c[r.quiz_id] = (c[r.quiz_id] || 0) + 1; });
    quizList = (qz.data || []).map(z => ({ id: z.id, name: z.name, n: c[z.id] || 0 }));
    if (!quizList.find(z => z.id === tvQuiz)) tvQuiz = (quizList.find(z => z.n) || quizList[0] || {}).id || null;
    if (tvQuiz) localStorage.setItem('kq_tv_quiz', tvQuiz);
  }
  const quizName = () => (quizList.find(z => z.id === tvQuiz) || {}).name || '';
  async function loadQuestions() {
    let qb = sb.from('questions').select('*');
    if (quizList.length && tvQuiz) qb = qb.eq('quiz_id', tvQuiz);
    const { data, error } = await qb.order('position').order('created_at');
    if (error) return { list: DEMO, demo: true, err: error.message };
    if (!data || !data.length) return { list: DEMO, demo: true };
    return { list: data, demo: false };
  }

  function startGame() {
    S = blank();
    S.questions = qInfo.list.map(normQuestion);
    S.demo = qInfo.demo;
    S.quizName = qInfo.demo ? '' : quizName();
    S.pin = String(Math.floor(100000 + Math.random() * 900000));
    S.phase = 'lobby';
    save();
    Sound.init();
    connect();
    render();
    Sound.lobby();
    soundHint();
    ha('lobby', { pin: S.pin });
    setTimeout(() => preloadVideo(0), 1500);
  }

  function nextQuestion() {
    clearTimeout(introT); clearInterval(tick);
    S.qi++;
    selfies = {};
    if (S.qi >= S.questions.length) return podium();
    S.answers = {};
    S.results = null;
    S.buzz = null;
    S.paused = false;
    ha('question', { number: S.qi + 1, total: S.questions.length });
    if (ytId(cur().video_url) || cur().media_url) return startVideo();
    startIntro();
  }

  function startIntro() {
    const cq = cur();
    if (cq.type === 'whosaid' && !pickSaid(cq)) return nextQuestion();
    if (cq.type === 'draw') { cq.drawer = pickDrawer(); if (!cq.drawer) return nextQuestion(); }
    if (cq.type === 'selfie' && players().length < 2) return nextQuestion();
    if (cq.type === 'poll' && cq.effect === 'players') {
      const ps = players();
      cq.answers = ps.map(p => p.name); cq.pollIds = ps.map(p => p.id);
    }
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
  let ytReady = null, videoT = null;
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
  let videoPoll = null;
  let mediaEl = null;
  function mountMedia() {
    const q = cur(), start = Number(q.video_start) || 0, end = Number(q.video_end) || 0;
    const isVideo = q.media_type === 'video';
    const holder = $('#yt');
    if (!holder) return;
    holder.outerHTML = isVideo
      ? `<video id="mediaEl" class="ytframe" src="${esc(q.media_url)}#t=${start}" playsinline preload="auto"></video>`
      : `<div id="yt" class="audiovis"><img src="img/pack/noten.svg" alt=""><div class="eq">${'<i></i>'.repeat(9)}</div><audio id="mediaEl" src="${esc(q.media_url)}#t=${start}" preload="auto"></audio></div>`;
    const el = mediaEl = $('#mediaEl');
    let started = false;
    el.addEventListener('playing', () => { started = true; hideVideoHint(); document.body.classList.add('playing'); });
    el.addEventListener('pause', () => document.body.classList.remove('playing'));
    el.addEventListener('timeupdate', () => { if (mediaEl === el && end > start && el.currentTime >= end) videoDone(); });
    el.addEventListener('ended', () => { if (mediaEl === el) videoDone(); });
    el.addEventListener('error', () => { if (mediaEl === el) showVideoHint('error', 'bestand'); });
    el.addEventListener('loadedmetadata', () => { if (Math.abs(el.currentTime - start) > 0.5) el.currentTime = start; }, { once: true });
    clearTimeout(videoT);
    videoT = setTimeout(videoDone, ((end > start ? end - start : 300) + 60) * 1000);
    el.play().catch(() => {});
    setTimeout(() => { if (!started && S.phase === 'video') showVideoHint('play'); }, 2500);
  }

  // ---------- Eén blijvende YouTube-speler die vooraf (stil) laadt ----------
  let yt = { player: null, ready: null, id: null, mode: 'idle', started: false, q: null };
  function ytDock() {
    let d = document.getElementById('ytdock');
    if (!d) {
      d = document.createElement('div');
      d.id = 'ytdock'; d.className = 'ytdock';
      d.innerHTML = '<div id="ytp"></div><div class="titlemask" title="" style="position:absolute;left:0;right:0;top:0;height:clamp(56px,11%,84px);background:#000;border-radius:18px 18px 0 0;z-index:2"></div><div class="blindcover" style="position:absolute;inset:0;z-index:3;display:none;border-radius:18px;overflow:hidden;background:#3a0c09"><img src="img/pack/noten.svg" alt="" style="width:100%;height:100%;object-fit:cover;display:block"><div class="eq">' + '<i></i>'.repeat(9) + '</div></div><div id="vhint" class="vhint" hidden></div>';
      d.style.cssText = 'position:fixed;left:50%;top:calc(50% - 1vh);transform:translate(-50%,-50%);z-index:3;width:min(92vw,calc((100dvh - 24vh) * 16 / 9));aspect-ratio:16/9;opacity:0;pointer-events:none';
      document.body.appendChild(d);
    }
    return d;
  }
  function setBlind(on) {
    const d = document.getElementById('ytdock'); if (!d) return;
    d.classList.toggle('blind', on);
    const c = d.querySelector('.blindcover'); if (c) c.style.display = on ? 'block' : 'none';
  }
  function hideDock() {
    const d = document.getElementById('ytdock'); if (!d) return;
    d.classList.remove('show'); d.style.opacity = '0'; d.style.pointerEvents = 'none';
    setBlind(false);
  }
  function ytCreate(id, start, end) {
    ytDock();
    yt.ready = new Promise(res => {
      const vars = { autoplay: 1, mute: 1, controls: 1, rel: 0, playsinline: 1, start, origin: location.origin };
      if (end > start) vars.end = end;
      yt.player = new YT.Player('ytp', {
        videoId: id, playerVars: vars,
        events: {
          onReady: e => { e.target.mute(); e.target.playVideo(); res(); },
          onStateChange: e => ytState(e.data),
          onError: e => { if (yt.mode === 'play') showVideoHint('error', e.data); else yt.id = null; }
        }
      });
    });
    return yt.ready;
  }
  function ytState(st) {
    if (st === YT.PlayerState.PLAYING) {
      if (yt.mode === 'preload') {
        // inhoud speelt (eventuele reclame is voorbij): pauzeren op het beginpunt en wachten
        yt.player.pauseVideo(); yt.player.seekTo(Number(yt.q.video_start) || 0, true); yt.mode = 'loaded';
      } else if (yt.mode === 'play') { yt.started = true; hideVideoHint(); document.body.classList.add('playing'); }
    }
    if (st === YT.PlayerState.ENDED && yt.mode === 'play') videoDone();
  }
  // Laad het filmpje van vraag qi alvast geluidloos in
  async function preloadVideo(qi) {
    const q = S.questions[qi], id = q && ytId(q.video_url);
    if (!id || q.media_url || (yt.id === id && yt.mode !== 'idle')) return;
    await loadYT();
    if (!(window.YT && YT.Player)) return;
    const start = Number(q.video_start) || 0, end = Number(q.video_end) || 0;
    yt.id = id; yt.q = q; yt.mode = 'preload';
    if (!yt.player) await ytCreate(id, start, end);
    else { yt.player.mute(); yt.player.loadVideoById({ videoId: id, startSeconds: start, endSeconds: end > start ? end : undefined }); }
  }

  async function mountVideo() {
    const q = cur(), id = ytId(q.video_url);
    if (q.media_url) return mountMedia();
    const start = Number(q.video_start) || 0, end = Number(q.video_end) || 0;
    clearTimeout(videoT); clearInterval(videoPoll);
    // ruime noodrem (reclame + laden), het echte einde bewaken we via de speler zelf
    videoT = setTimeout(videoDone, ((end > start ? end - start : 600) + 120) * 1000);
    await loadYT();
    if (S.phase !== 'video') return;
    if (!(window.YT && YT.Player)) {
      const holder = $('#yt');
      if (holder) holder.outerHTML = `<iframe class="ytframe" src="https://www.youtube.com/embed/${id}?autoplay=1&start=${start}${end ? '&end=' + end : ''}&rel=0" allow="autoplay; encrypted-media" allowfullscreen title="Videofragment"></iframe>`;
      return;
    }
    const dock = ytDock();
    if (yt.id !== id || !yt.player) {
      yt.id = id; yt.q = q;
      if (!yt.player) { yt.mode = 'play'; await ytCreate(id, start, end); }
      else yt.player.loadVideoById({ videoId: id, startSeconds: start, endSeconds: end > start ? end : undefined });
    }
    yt.mode = 'play'; yt.started = false;
    setBlind(q.media_type === 'audio');
    dock.classList.add('show'); dock.style.opacity = '1'; dock.style.pointerEvents = 'auto';
    await yt.ready;
    if (S.phase !== 'video') return;
    try {
      yt.player.unMute(); yt.player.setVolume(100);
      if (yt.player.getPlayerState() !== YT.PlayerState.PLAYING) { yt.player.seekTo(start, true); yt.player.playVideo(); }
    } catch (e) { }
    setTimeout(() => { if (!yt.started && S.phase === 'video') showVideoHint('play'); }, 2500);
    videoPoll = setInterval(() => {
      if (S.phase !== 'video' || yt.mode !== 'play') return clearInterval(videoPoll);
      const st = yt.player.getPlayerState();
      if (st === 1) { yt.started = true; hideVideoHint(); }
      if (end > start && st === 1 && yt.player.getCurrentTime() >= end - 0.2) videoDone();
    }, 300);
  }
  function hintEl() { return cur()?.media_url ? $('#app #vhint') : $('#ytdock #vhint'); }
  function showVideoHint(kind, code) {
    const el = hintEl();
    if (!el) return;
    if (kind === 'play') {
      el.innerHTML = `<button class="btn big" id="vplay">▶ Filmpje starten</button><p class="muted small">Zie je reclame? Klik in het filmpje op <b>Overslaan</b>.</p>`;
      $('#vplay').onclick = () => { try { if (mediaEl) mediaEl.play(); else { yt.player.unMute(); yt.player.playVideo(); } } catch (e) { } hideVideoHint(); };
    } else {
      el.innerHTML = `<p class="warn">${code === 'bestand' ? 'Dit bestand kon niet worden afgespeeld.' : `Dit filmpje mag niet buiten YouTube worden afgespeeld (code ${esc(code)}). Kies in het beheer een andere video.`}</p><button class="btn" data-act="primary">Naar de vraag</button>`;
      bindCommon();
    }
    el.hidden = false;
  }
  function hideVideoHint() { document.querySelectorAll('#vhint').forEach(el => { el.hidden = true; }); }
  function videoDone() {
    clearTimeout(videoT); clearInterval(videoPoll);
    if (S.phase !== 'video') return;
    if (mediaEl) { try { mediaEl.pause(); } catch (e) { } mediaEl = null; }
    document.body.classList.remove('playing');
    if (yt.player && yt.mode === 'play') { try { yt.player.pauseVideo(); yt.player.mute(); } catch (e) { } }
    yt.mode = 'idle'; yt.id = null;
    hideDock();
    document.body.classList.remove('playing');
    hideVideoHint();
    startIntro();
  }

  function beginAnswering() {
    S.phase = 'question';
    S.qStart = Date.now();
    S.qDur = cur().time_limit * 1000;
    S.buzz = cur().type === 'buzzer' ? { order: [], out: [], turn: null, rem: 0, winner: null } : null;
    S.lists = cur().type === 'list' ? {} : null;
    S.draw = cur().type === 'draw' ? { strokes: [], tries: {} } : null;
    S.selfie = cur().type === 'selfie' ? { stage: 'shoot', order: [] } : null;
    if (S.selfie) selfies = {};
    save();
    render();
    sendState();
    Sound.question();
    startTick();
    botsAnswer();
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

  // ---------- Proefspel: nep-spelers die zelf meespelen ----------
  const BOT_NAMES = ['Opa Bot', 'Oma Bot', 'Tante Bot', 'Oom Bot', 'Neef Bot', 'Nicht Bot', 'Buurman Bot'];
  const BOT_SAID = ['Home Alone', 'Sokken', 'Een pony', 'Gourmetten', 'Last Christmas', 'Minder snoepen', 'Krantenwijk', 'Astronaut',
    'Jongleren', 'Een krekel', 'André van Duin', 'Het afwassen', 'Elf', 'Breien', 'Brandweerman'];
  let botT = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const bots = () => players().filter(p => p.bot);
  function later(ms, fn) { botT.push(setTimeout(fn, ms)); }
  function toggleBots() {
    if (S.phase !== 'lobby') return;
    if (bots().length) { bots().forEach(p => { delete S.players[p.id]; }); }
    else {
      BOT_NAMES.forEach((name, i) => {
        const id = 'bot-' + i;
        S.players[id] = { id, name: uniqueName(name, id), score: 0, streak: 0, last: 0, avatar: null, fresh: Date.now(), bot: true };
        S.players[id].nick = pickNick(S.players[id].name, id);
      });
      Sound.join();
      // geheime vragen invullen en wat sneeuwballen gooien
      bots().forEach(p => {
        prompts().forEach((pr, k) => later(rnd(800, 4000) + k * 700, () => onSaid({ id: p.id, prompt: pr, text: pick(BOT_SAID) })));
        for (let k = 0; k < 2; k++) later(rnd(1500, 9000), () => { const t = pick(players().filter(o => o.id !== p.id)); if (t) onSnow({ id: p.id, to: t.id }); });
      });
    }
    save(); render(); sendState();
  }
  function botsAnswer() {
    const q = cur(), qi = S.qi, T = S.qDur;
    const still = () => S.phase === 'question' && S.qi === qi;
    bots().forEach(p => {
      const at = rnd(1200, T * 0.7);
      if (q.type === 'buzzer') { if (Math.random() < 0.6) later(rnd(1500, Math.min(9000, T * 0.6)), () => still() && onBuzz({ id: p.id, qi })); return; }
      if (q.type === 'draw') {
        if (p.id === q.drawer) return botDraw(p.id, qi);
        let t = rnd(3000, 9000);
        if (Math.random() < 0.6) { later(t, () => still() && onDrawGuess({ id: p.id, qi, value: pick(['Huis', 'Kat', 'Boom', 'Geen idee', 'Auto', 'Zon']) })); t += rnd(2000, 6000); }
        if (Math.random() < 0.75) later(Math.min(t, T * 0.85), () => still() && onDrawGuess({ id: p.id, qi, value: q.correct[0] }));
        return;
      }
      if (q.type === 'selfie') { later(rnd(1500, Math.min(9000, T * 0.6)), () => still() && onPhoto({ id: p.id, qi, img: botPhoto(p) })); return; }
      if (q.type === 'list') {
        const items = listItems(q);
        let t = rnd(1500, 4000);
        for (let k = 0; k < Math.ceil(rnd(1, Math.min(6, items.length))); k++) {
          const guess = Math.random() < 0.7 ? pick(items)[0] : pick(['Kerstman', 'Pietje', 'Weet ik niet']);
          later(t, () => still() && onGuess({ id: p.id, qi, value: guess }));
          t += rnd(1500, 5000);
        }
        later(Math.min(t + 1000, T * 0.9), () => still() && onListDone({ id: p.id, qi }));
        return;
      }
      let value;
      const good = Math.random() < 0.6;
      if (q.type === 'quiz' || q.type === 'truefalse') value = good ? Number(q.correct[0]) : Math.floor(Math.random() * q.answers.length);
      else if (q.type === 'slider') { const c = Number(q.correct[0]), span = Math.max(Number(q.margin) * 2, (q.slider_max - q.slider_min) * 0.15);
        value = Math.min(q.slider_max, Math.max(q.slider_min, Math.round((c + rnd(-span, span)) / q.slider_step) * q.slider_step)); }
      else if (q.type === 'type') value = good ? String(q.correct[0] || '') : 'Geen idee';
      else if (q.type === 'poll' || q.type === 'whosaid') { const n = q.answers.length; value = Math.floor(Math.random() * n); if (q.pollIds?.[value] === p.id) value = (value + 1) % n; }
      else return;
      later(at, () => still() && onAnswer({ id: p.id, qi, value }));
    });
  }
  function botDraw(id, qi) {
    const cols = ['#222222', '#c62828', '#1e7a46', '#2b62b8', '#8d5a2b'];
    for (let s = 0; s < 7; s++) {
      let x = rnd(150, 850), y = rnd(120, 630), ang = rnd(0, 6.28);
      const c = pick(cols), w = pick([6, 6, 14]);
      for (let k = 0; k < 4; k++) {
        const p = [];
        for (let j = 0; j < 6; j++) { ang += rnd(-0.6, 0.6); x = Math.max(10, Math.min(990, x + Math.cos(ang) * 22)); y = Math.max(10, Math.min(740, y + Math.sin(ang) * 22)); p.push(Math.round(x), Math.round(y)); }
        later(1500 + s * 1400 + k * 120, () => onStroke({ id, qi, s: 'b' + s, c, w, p }));
      }
    }
  }
  function botPhoto(p) {
    const c = document.createElement('canvas'); c.width = c.height = 360;
    const x = c.getContext('2d');
    x.fillStyle = `hsl(${Math.floor(rnd(0, 360))} 55% 45%)`; x.fillRect(0, 0, 360, 360);
    x.font = '170px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(pick(['🤪', '🎅', '🦌', '😱', '🥸', '🤩', '😎']), 180, 165);
    x.font = 'bold 34px sans-serif'; x.fillStyle = '#fff'; x.fillText(p.name, 180, 315);
    return c.toDataURL('image/jpeg', 0.7);
  }
  function botsVote() {
    const qi = S.qi, o = S.selfie.order;
    bots().forEach(p => {
      const opts = o.map((_, i) => i).filter(i => o[i] !== p.id);
      if (opts.length) later(rnd(1500, 9000), () => S.phase === 'question' && S.qi === qi && S.selfie?.stage === 'vote' && onAnswer({ id: p.id, qi, value: pick(opts) }));
    });
  }
  function botsReact() {
    if (!bots().length || reactOff) return;
    bots().forEach(p => {
      if (Math.random() < 0.5) later(rnd(300, 3000), () => onReact({ id: p.id, e: pick(['😂', '👏', '😱', '🔥', '🎄']) }));
      if (S.phase === 'scoreboard' && Math.random() < 0.25) later(rnd(1500, 4000), () => onReact({ id: p.id, e: '🍅' }));
    });
  }

  // ---------- Wie zei dat? ----------
  const prompts = () => [...new Set(S.questions.filter(q => q.type === 'whosaid').map(q => q.text.trim()))];
  function onSaid({ id, prompt, text } = {}) {
    if (S.phase !== 'lobby' || !S.players[id]) return;
    prompt = String(prompt || '').trim();
    text = String(text || '').trim().slice(0, 60);
    if (!text || !prompts().includes(prompt)) return;
    S.said = S.said || {};
    (S.said[prompt] = S.said[prompt] || {})[id] = text;
    save();
    send('saidok', { id, prompt });
    Sound.ping();
    render();
  }
  const saidCount = id => prompts().filter(pr => S.said?.[pr]?.[id]).length;
  function pickSaid(q) {
    const pool = Object.entries(S.said?.[q.text.trim()] || {}).filter(([pid]) => S.players[pid]);
    S.saidUsed = S.saidUsed || [];
    const fresh = pool.filter(([pid]) => !S.saidUsed.includes(q.text.trim() + '|' + pid));
    const cands = fresh.length ? fresh : [];
    if (!cands.length || players().length < 2) return false;
    const [author, text] = cands[Math.floor(Math.random() * cands.length)];
    S.saidUsed.push(q.text.trim() + '|' + author);
    const ps = players();
    q.answers = ps.map(p => p.name); q.pollIds = ps.map(p => p.id);
    q.saidAuthor = author; q.saidText = text;
    q.correct = [q.pollIds.indexOf(author)];
    return true;
  }

  // ---------- Lobby: binnenkomst-show ----------
  const NICKS = ['de Rendierfluisteraar', 'de Kerstbalkampioen', 'het Pepernotenbrein', 'de Sneeuwvlokslimmerik', 'de Glühweingoeroe',
    'de Kalkoentemmer', 'de Piek van de Boom', 'de Arrenslee-coureur', 'de Kerstkransknaller', 'de Elfenbaas', 'de Cadeautjesgoochelaar',
    'de Mistletoe-meester', 'de Slingerkoning', 'de Oliebollenprofessor', 'de Chocolademelk-expert', 'de Quizmachine',
    'het Wandelende Woordenboek', 'de Weetjeswolf', 'de Sneeuwpopsensei', 'de Kerstsokspecialist'];
  function pickNick(name, id) {
    const taken = new Set(players().filter(p => p.id !== id).map(p => p.nick));
    let h = 0; for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    for (let k = 0; k < NICKS.length; k++) { const n = NICKS[(h + k) % NICKS.length]; if (!taken.has(n)) return n; }
    return NICKS[h % NICKS.length];
  }
  const entranceQ = [];
  let entranceBusy = false;
  function entrance(id) { entranceQ.push(id); if (!entranceBusy) nextEntrance(); }
  function nextEntrance() {
    const id = entranceQ.shift();
    const p = id && S.players[id];
    if (!p || S.phase !== 'lobby') { entranceBusy = false; entranceQ.length = 0; return; }
    entranceBusy = true;
    const d = document.createElement('div');
    d.className = 'entrance';
    d.innerHTML = `<div class="spot"></div><div class="ent">${av(id, 'big')}<b>${esc(p.name)}</b><span>${esc(p.nick || '')}</span></div>`;
    document.body.appendChild(d);
    Sound.drumroll(1.1, true);
    setTimeout(() => { d.classList.add('show'); Sound.reveal(); }, 1150);
    setTimeout(() => { d.classList.add('out'); }, 3300);
    setTimeout(() => { d.remove(); nextEntrance(); }, 3800);
  }

  // ---------- Lobby: sneeuwballen gooien ----------
  const snowLog = {};
  function onSnow({ id, to } = {}) {
    if (S.phase !== 'lobby' || !S.players[id] || !S.players[to] || id === to || S.paused) return;
    const now = Date.now();
    const mine = (snowLog[id] || []).filter(t => now - t < 1000);
    if (mine.length >= 3) return;
    mine.push(now); snowLog[id] = mine;
    S.snow = S.snow || {};
    S.snow[id] = (S.snow[id] || 0) + 1;
    send('hit', { to, from: S.players[id].name });
    const target = document.querySelector(`.pcard[data-kick="${CSS.escape(to)}"]`);
    if (target) {
      const r = target.getBoundingClientRect();
      const b = document.createElement('div');
      b.className = 'snowball';
      const sx = innerWidth * (0.1 + Math.random() * 0.8), sy = innerHeight + 30;
      b.style.left = sx + 'px'; b.style.top = sy + 'px';
      document.body.appendChild(b);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        b.style.transform = `translate(${r.left + r.width / 2 - sx + (Math.random() - 0.5) * r.width * 0.4}px, ${r.top + r.height * 0.35 - sy}px)`;
      }));
      setTimeout(() => {
        b.remove();
        Sound.pop();
        const s = document.createElement('span');
        s.className = 'snowsplat';
        s.style.left = (30 + Math.random() * 40) + '%'; s.style.top = (15 + Math.random() * 35) + '%';
        target.appendChild(s);
        target.classList.remove('hit'); void target.offsetWidth; target.classList.add('hit');
        setTimeout(() => s.remove(), 2500);
      }, 600);
    }
    updateSnowKing();
    save();
  }
  function updateSnowKing() {
    const sn = S.snow || {};
    const top = Object.entries(sn).sort((a, b) => b[1] - a[1])[0];
    $$('.pcard').forEach(c => {
      const id = c.dataset.kick, b = c.querySelector('.snowking');
      if (top && top[0] === id) {
        if (b) b.querySelector('i').textContent = top[1];
        else c.insertAdjacentHTML('beforeend', `<small class="snowking">❄️ Sneeuwbalkoning <i>${top[1]}</i></small>`);
      } else if (b) b.remove();
    });
  }

  // ---------- Emoji-reacties (alleen op rustige momenten) ----------
  const EMO = ['😂', '👏', '😱', '🔥', '🎄'];
  const REACT_PHASES = ['lobby', 'reveal', 'scoreboard', 'podium', 'awards'];
  const reactLog = {}, comboLog = {}, comboAt = {};
  function onReact({ id, e } = {}) {
    const p = S.players[id];
    if (!p || reactOff || S.paused || !REACT_PHASES.includes(S.phase)) return;
    const now = Date.now();
    const mine = (reactLog[id] || []).filter(t => now - t < 2000);
    if (mine.length >= 4) return;
    mine.push(now); reactLog[id] = mine;
    if (e === '🍅') return throwTomato(id);
    if (!EMO.includes(e)) return;
    floatEmoji(e, id);
    // combo: meerdere mensen tegelijk hetzelfde emoji
    const log = (comboLog[e] || []).filter(x => now - x.t < 2500);
    log.push({ t: now, id }); comboLog[e] = log;
    const people = new Set(log.map(x => x.id)).size;
    if ((people >= 3 || log.length >= 6) && now - (comboAt[e] || 0) > 6000) { comboAt[e] = now; combo(e, people); }
  }
  function floatEmoji(e, id) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const d = document.createElement('div');
    d.className = 'femo';
    d.style.left = (6 + Math.random() * 88) + '%';
    d.style.setProperty('--drift', ((Math.random() - 0.5) * 120) + 'px');
    d.innerHTML = `<span class="e">${e}</span>${av(id, 'sm')}`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 4200);
  }
  function combo(e, people) {
    const d = document.createElement('div');
    d.className = 'combo';
    d.innerHTML = `<span class="e">${e}</span><b>${people >= 3 ? people + ' tegelijk!' : 'Combo!'}</b>`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2600);
    ({ '👏': () => Sound.applause(), '😂': () => Sound.wow(), '😱': () => Sound.sting(), '🔥': () => Sound.whoosh(), '🎄': () => Sound.bells() })[e]?.();
  }
  function throwTomato(id) {
    if (S.phase !== 'scoreboard') return;
    const lead = ranks()[0];
    if (!lead || lead.id === id || !lead.score) return;
    const target = document.querySelector(`.board li[data-id="${CSS.escape(lead.id)}"] .avwrap`);
    if (!target) return;
    const r = target.getBoundingClientRect();
    const t = document.createElement('div');
    t.className = 'tomato';
    t.textContent = '🍅';
    const sx = innerWidth * (0.2 + Math.random() * 0.6), sy = innerHeight + 40;
    t.style.left = sx + 'px'; t.style.top = sy + 'px';
    document.body.appendChild(t);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      t.style.transform = `translate(${r.left + r.width / 2 - sx}px, ${r.top + r.height / 2 - sy}px) rotate(540deg)`;
    }));
    setTimeout(() => {
      t.remove();
      Sound.pop();
      const s = document.createElement('span');
      s.className = 'splat';
      s.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 18c6 0 8 10 14 8s10-10 15-4-4 12 1 17 15 2 15 9-11 6-12 12 8 13 2 18-12-4-17 1-4 15-12 15-7-11-13-11-11 9-17 4 1-13-4-18-15-1-15-9 11-7 10-13-9-11-3-16 13 3 17-2 3-14 10-14z" fill="#d62f1f"/><circle cx="18" cy="20" r="5" fill="#d62f1f"/><circle cx="86" cy="78" r="4" fill="#d62f1f"/><circle cx="80" cy="16" r="3" fill="#d62f1f"/></svg>';
      target.appendChild(s);
      setTimeout(() => s.remove(), 4000);
    }, 750);
    floatEmoji('🍅', id);
  }
  function toggleReactions() {
    reactOff = !reactOff;
    localStorage.setItem('kq_react_off', reactOff ? '1' : '0');
    sendState();
  }

  // ---------- Opsommen: meerdere antwoorden per speler ----------
  function onGuess({ id, qi, value } = {}) {
    const q = cur();
    if (S.phase !== 'question' || qi !== S.qi || q?.type !== 'list' || !S.players[id] || S.paused || !S.lists) return;
    value = String(value || '').trim().slice(0, 40);
    if (!value) return;
    const items = listItems(q);
    const L = S.lists[id] || (S.lists[id] = { found: [], tries: 0, done: false });
    if (L.done || L.tries >= items.length * 2 + 5) return send('listres', { id, qi, value, hit: -1, full: true });
    L.tries++;
    const idx = items.findIndex(alts => typeMatches(value, alts));
    const dup = idx >= 0 && L.found.includes(idx);
    if (idx >= 0 && !dup) { L.found.push(idx); Sound.ping(); }
    send('listres', { id, qi, value, hit: dup ? -1 : idx, dup, label: idx >= 0 ? items[idx][0] : null });
    save();
    updateListTiles();
    if (L.found.length === items.length) onListDone({ id, qi });
  }
  function onListDone({ id, qi } = {}) {
    if (S.phase !== 'question' || qi !== S.qi || !S.players[id] || !S.lists) return;
    const L = S.lists[id] || (S.lists[id] = { found: [], tries: 0, done: false });
    L.done = true;
    if (!S.answers[id]) { S.answers[id] = { value: 'klaar', t: Date.now() - S.qStart }; Sound.ping(); }
    send('got', { id, qi });
    save(); updateLive(); sendRemote();
    const expected = players().filter(p => isOn(p.id));
    const need = expected.length ? expected : players();
    if (need.every(p => S.answers[p.id])) reveal();
  }
  function updateListTiles() {
    if (!S.lists) return;
    $$('[data-li]').forEach(el => {
      const i = Number(el.dataset.li);
      const n = Object.values(S.lists).filter(L => L.found.includes(i)).length;
      const was = el.classList.contains('found');
      el.classList.toggle('found', n > 0);
      el.querySelector('.lcnt').textContent = n ? n + '×' : '';
      if (n && !was) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    });
  }

  // ---------- Tekenen: één speler tekent, de rest raadt ----------
  const isDone = id => cur()?.type === 'selfie' && S.selfie?.stage === 'shoot' ? !!selfies[id] : !!S.answers[id];
  const doneIds = () => players().filter(p => isDone(p.id)).map(p => p.id);
  function pickDrawer() {
    const on = players().filter(p => isOn(p.id));
    const pool = on.length >= 2 ? on : players();
    if (pool.length < 2) return null;
    S.drawCount = S.drawCount || {};
    const min = Math.min(...pool.map(p => S.drawCount[p.id] || 0));
    const c = pool.filter(p => (S.drawCount[p.id] || 0) === min);
    const id = c[Math.floor(Math.random() * c.length)].id;
    S.drawCount[id] = min + 1;
    return id;
  }
  const drawing = (id, qi) => S.phase === 'question' && qi === S.qi && cur()?.type === 'draw' && id === cur().drawer && S.draw;
  function onStroke(m = {}) {
    if (!drawing(m.id, m.qi)) return;
    if (S.draw.strokes.length > 400) return;
    padAdd($('#pad'), S.draw.strokes, m);
    if (S.players[m.id]?.bot) send('stroke', m);
  }
  function onPadEdit({ id, qi, s } = {}, kind) {
    if (!drawing(id, qi)) return;
    if (kind === 'clear') S.draw.strokes = [];
    else S.draw.strokes = S.draw.strokes.filter(x => x.s !== s);
    padDraw($('#pad'), S.draw.strokes);
  }
  function onDrawGuess({ id, qi, value } = {}) {
    const q = cur();
    if (S.phase !== 'question' || qi !== S.qi || q?.type !== 'draw' || !S.players[id] || id === q.drawer || S.paused || S.answers[id] || !S.draw) return;
    value = String(value || '').trim().slice(0, 40);
    if (!value) return;
    S.draw.tries[id] = (S.draw.tries[id] || 0) + 1;
    if (S.draw.tries[id] > 40) return;
    const ok = typeMatches(value, q.correct), close = !ok && KQ.isClose(value, q.correct);
    send('drawres', { id, qi, ok, close, value });
    if (!ok) return floatGuess(id, value, close);
    S.answers[id] = { value, t: Date.now() - S.qStart };
    save(); Sound.ping(); updateLive(); sendRemote();
    floatGuess(id, null, false);
    const others = players().filter(p => p.id !== q.drawer);
    const on = others.filter(p => isOn(p.id));
    if ((on.length ? on : others).every(p => S.answers[p.id])) setTimeout(reveal, 900);
  }
  function floatGuess(id, value, close) {
    const w = $('#drawwrap'); if (!w) return;
    const d = document.createElement('div');
    d.className = 'gbubble' + (value == null ? ' ok' : close ? ' close' : '');
    d.innerHTML = value == null ? `✓ <b>${esc(S.players[id]?.name || '')}</b> heeft het!` : `<b>${esc(S.players[id]?.name || '')}:</b> ${esc(value)}${close ? ' 🔥' : ''}`;
    d.style.left = (8 + Math.random() * 62) + '%';
    w.appendChild(d);
    setTimeout(() => d.remove(), 3200);
  }

  // ---------- Selfie-opdracht: foto maken, daarna stemmen ----------
  function onPhoto({ id, qi, img } = {}) {
    const q = cur();
    if (S.phase !== 'question' || qi !== S.qi || q?.type !== 'selfie' || !S.players[id] || S.selfie?.stage !== 'shoot') return;
    if (typeof img !== 'string' || img.length > 450000 || !/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(img)) return;
    const fresh = !selfies[id];
    selfies[id] = img;
    if (!S.selfie.order.includes(id)) S.selfie.order.push(id);
    send('got', { id, qi });
    if (S.players[id].bot) send('photo', { id, qi, img });
    if (fresh) Sound.ping();
    save(); updateLive(); sendRemote();
    const on = players().filter(p => isOn(p.id));
    if ((on.length ? on : players()).every(p => selfies[p.id])) setTimeout(() => { if (S.selfie?.stage === 'shoot' && S.qi === qi) startVote(); }, 900);
  }
  function updateSelfieTiles() {
    $$('[data-sf]').forEach(el => { const ok = !!selfies[el.dataset.sf]; el.classList.toggle('in', ok); el.querySelector('b').textContent = ok ? '📸 binnen' : '…'; });
  }
  function startVote() {
    const sf = S.selfie;
    if (S.phase !== 'question' || !sf || sf.stage !== 'shoot') return;
    const order = sf.order.filter(id => selfies[id] && S.players[id]);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    sf.order = order;
    if (order.length < 2) { sf.stage = 'done'; return reveal(); }
    sf.stage = 'vote';
    S.answers = {};
    S.qStart = Date.now(); S.qDur = 30000;
    save(); render(); sendState();
    Sound.whoosh();
    startTick();
    botsVote();
  }

  // ---------- Buzzer: wie het eerst drukt, antwoordt hardop ----------
  function onBuzz({ id, qi } = {}) {
    if (!isBuzz() || qi !== S.qi || !S.players[id] || S.paused) return;
    send('got', { id, qi });
    const b = S.buzz;
    if (b.order.includes(id)) return;
    if (S.qStart + S.qDur - Date.now() <= 0 && !b.turn) return;
    b.order.push(id);
    S.answers[id] = { value: 'buzz', t: Date.now() - S.qStart };
    if (!b.turn) giveTurn(id); else Sound.ping();
    save(); render(); sendState();
  }
  function giveTurn(id, keepRem) {
    const b = S.buzz;
    if (!keepRem) b.rem = Math.max(0, S.qStart + S.qDur - Date.now());
    b.turn = id;
    clearInterval(tick);
    Sound.stopClock(); Sound.stopLoop();
    document.body.classList.remove('hurry');
    Sound.sting();
    ha('buzz', { name: S.players[id]?.name || '' });
  }
  function judge(ok) {
    if (!isBuzz() || !S.buzz.turn) return;
    const b = S.buzz, id = b.turn;
    if (ok) { b.winner = id; b.turn = null; return reveal(); }
    b.out.push(id);
    b.turn = null;
    Sound.wrong();
    const next = b.order.find(x => !b.out.includes(x));
    const left = players().filter(p => !b.out.includes(p.id));
    if (next) giveTurn(next, true);
    else if (!left.length || b.rem <= 0) return reveal();
    else if (!S.paused) { S.qStart = Date.now() - (S.qDur - b.rem); startTick(); Sound.question(); }
    else S.pauseRem = b.rem;
    save(); render(); sendState();
  }

  // ---------- Pauze en overslaan (ook via de afstandsbediening) ----------
  function pauseMedia() {
    clearTimeout(videoT);
    if (mediaEl) { try { mediaEl.pause(); } catch (e) { } }
    else if (yt.player && yt.mode === 'play') { try { yt.player.pauseVideo(); } catch (e) { } }
  }
  function resumeMedia() {
    clearTimeout(videoT);
    videoT = setTimeout(videoDone, 600000);
    if (mediaEl) mediaEl.play().catch(() => {});
    else if (yt.player && yt.mode === 'play') { try { yt.player.playVideo(); } catch (e) { } }
  }
  function togglePause() {
    if (!['lobby', 'video', 'intro', 'question', 'reveal', 'scoreboard', 'trailer'].includes(S.phase)) return;
    const frozen = S.buzz && S.buzz.turn;
    if (!S.paused) {
      S.paused = true;
      if (S.phase === 'question' && !frozen) { S.pauseRem = Math.max(0, S.qStart + S.qDur - Date.now()); clearInterval(tick); Sound.stopClock(); document.body.classList.remove('hurry'); }
      if (S.phase === 'intro') clearTimeout(introT);
      if (S.phase === 'video') pauseMedia();
      if (S.phase === 'trailer' && trailerEl) trailerEl.pause();
      Sound.stopLoop();
    } else {
      S.paused = false;
      if (S.phase === 'question' && !frozen) { S.qStart = Date.now() - (S.qDur - (S.pauseRem || 0)); startTick(); Sound.question(); }
      if (S.phase === 'intro') { clearTimeout(introT); introT = setTimeout(beginAnswering, 1500); }
      if (S.phase === 'video') resumeMedia();
      if (S.phase === 'trailer' && trailerEl) trailerEl.play().catch(() => {});
      if (S.phase === 'lobby') Sound.lobby();
      if (S.phase === 'scoreboard') Sound.track(scoreTrack());
    }
    save(); showPause(); sendState();
  }
  function showPause() {
    let ov = document.getElementById('pauseov');
    const on = S.paused && !resumeOffer;
    if (on && !ov) {
      ov = document.createElement('div');
      ov.id = 'pauseov'; ov.className = 'pauseov';
      ov.innerHTML = '<div><b>Pauze</b><span>Even wachten op de quizmaster…</span></div>';
      ov.onclick = togglePause;
      document.body.appendChild(ov);
    } else if (!on && ov) ov.remove();
  }
  function skip() {
    if (['setup', 'lobby', 'podium', 'awards'].includes(S.phase)) return;
    stopRunning();
    S.paused = false; S.buzz = null; showPause();
    Sound.stopLoop();
    nextQuestion();
  }
  function toggleMusic() {
    const off = !Sound.isMusicOff();
    Sound.setMusicOff(off);
    if (!off && !S.paused) {
      if (S.phase === 'lobby') Sound.lobby();
      if (S.phase === 'scoreboard') Sound.track(scoreTrack());
      if (S.phase === 'question' && !(S.buzz && S.buzz.turn)) Sound.question();
    }
    sendRemote();
  }
  function toggleMute() {
    Sound.setMuted(!Sound.isMuted());
    const m = $('#mute'); if (m) m.innerHTML = Sound.isMuted() ? icons.mute : icons.sound;
    sendRemote();
  }

  // ---------- Afstandsbediening (eigen kanaal, los van de PIN) ----------
  function remoteUrl() { return new URL('remote.html?k=' + rkey, location.href).href; }
  function connectRemote() {
    rch = sb.channel('kq-r-' + rkey, { config: { broadcast: { self: false }, presence: { key: 'tv' } } });
    rch.on('broadcast', { event: 'cmd' }, ({ payload }) => onCmd(payload || {}))
      .on('broadcast', { event: 'rsync' }, () => sendRemote())
      .on('presence', { event: 'sync' }, () => {
        remoteOn = Object.keys(rch.presenceState()).some(k => k !== 'tv');
        updateLive();
      })
      .subscribe(status => { if (status === 'SUBSCRIBED') { rch.track({ role: 'tv' }); sendRemote(); } });
  }
  function answerText(q) {
    if (!q) return '';
    if (q.type === 'quiz' || q.type === 'truefalse') return q.correct.map(i => q.answers[Number(i)]).filter(Boolean).join(' / ');
    if (q.type === 'slider') return String(q.correct[0] ?? '') + (q.margin ? ` (±${q.margin})` : '');
    if (q.type === 'poll') return 'Familie-poll, geen goed antwoord';
    if (q.type === 'list') return listItems(q).map(a => a[0]).join(', ');
    if (q.type === 'whosaid') return `${S.players[q.saidAuthor]?.name || '?'}: „${q.saidText || ''}”`;
    if (q.type === 'draw') return `${q.correct[0] || ''} (tekenaar: ${S.players[q.drawer]?.name || '?'})`;
    if (q.type === 'selfie') return S.selfie?.stage === 'vote' ? 'Stemmen op de leukste foto' : "Foto's maken";
    return (q.correct || []).join(' / ');
  }
  function sendRemote() {
    if (!rch) return;
    clearTimeout(rT);
    rT = setTimeout(() => {
      const q = S.qi >= 0 && !['setup', 'lobby', 'podium', 'awards', 'wheel'].includes(S.phase) ? cur() : null;
      const name = id => S.players[id]?.name || '?';
      rch.send({ type: 'broadcast', event: 'rstate', payload: {
        phase: resumeOffer ? 'setup' : S.phase, paused: !!S.paused, reactOff,
        wheel: S.phase === 'wheel' && S.wheel ? { step: S.wheel.step, name: S.players[S.wheel.pid]?.name || '', task: S.wheel.task, outcome: S.wheel.outcome || '', resolved: !!S.wheel.resolved, started: !!S.wheel.clockEnd, clockDone: !!S.wheel.clockDone } : null,
        pids: players().map(p => ({ id: p.id, name: p.name })), bots: bots().length, fame: !!document.getElementById('fame'),
        award: S.phase === 'awards' ? { i: S.awardIdx + 1, n: S.awardOrder.length, name: S.players[S.awardOrder[S.awardIdx]]?.name || '', title: S.awards?.[S.awardOrder[S.awardIdx]]?.title || '' } : null, muted: Sound.isMuted(), musicOff: Sound.isMusicOff(),
        pin: S.pin, qi: S.qi, total: S.questions.length, quizName: S.quizName || '',
        clips: stemList.map(c => ({ id: c.id, label: c.label, fx: c.fx })),
        quizzes: S.phase === 'setup' || resumeOffer ? quizList : null, quiz: tvQuiz,
        players: players().map(p => ({ name: p.name, score: p.score || 0, online: isOn(p.id), answered: !!S.answers[p.id], said: saidCount(p.id) })), nPrompts: prompts().length,
        q: q ? { type: q.type, text: q.text, round: q.round || '', answer: answerText(q), image_url: q.image_url || null } : null,
        remaining: S.phase === 'question' ? remMs() : null, running: S.phase === 'question' && !S.paused && !(S.buzz && S.buzz.turn),
        buzz: isBuzz() ? { turn: S.buzz.turn ? name(S.buzz.turn) : null, queue: S.buzz.order.filter(x => x !== S.buzz.turn && !S.buzz.out.includes(x)).map(name), out: S.buzz.out.map(name) } : null,
        ranks: ['scoreboard', 'reveal', 'podium', 'awards'].includes(S.phase) ? ranks().slice(0, 8).map(r => ({ name: r.name, score: r.score, last: r.last })) : null
      } });
    }, 60);
  }
  // ---------- Quizmaster-soundboard ----------
  async function loadStem() { stemList = await KQStem.load(sb, KQ.cfg.bucket); sendRemote(); }
  async function say(id) {
    Sound.init();
    const sfx = { applause: () => Sound.applause(), drumroll: () => Sound.drumroll(2.6), wrong: () => Sound.wrong(), correct: () => Sound.correct(),
      tada: () => Sound.reveal(), wow: () => Sound.wow(), hohoho: () => Sound.hohoho(), fireworks: () => Sound.sfx('vuurwerk') };
    if (sfx[id]) return sfx[id]();
    let c = stemList.find(x => x.id === id);
    if (!c) { await loadStem(); c = stemList.find(x => x.id === id); }
    if (!c) return;
    try {
      const sec = await Sound.voice(KQStem.url(sb, KQ.cfg.bucket, c), c.fx || 'galm');
      micBadge(sec);
    } catch (e) { console.warn('Uitspraak afspelen mislukt', e); }
  }
  function micBadge(sec) {
    let d = document.getElementById('micbadge');
    if (!d) { d = document.createElement('div'); d.id = 'micbadge'; d.className = 'micbadge'; d.innerHTML = '<span>🎙️</span>'; document.body.appendChild(d); }
    d.classList.add('on');
    clearTimeout(d._t); d._t = setTimeout(() => d.classList.remove('on'), Math.max(1.5, sec * 0.8) * 1000);
  }
  async function onCmd({ a, quiz, clip }) {
    if (a === 'say') return say(clip);
    if (a === 'stemlist') return loadStem();
    if (a === 'choose' || a === 'start') {
      if (S.phase !== 'setup' && !resumeOffer) return;
      if (quiz && quizList.find(z => z.id === quiz)) { tvQuiz = quiz; localStorage.setItem('kq_tv_quiz', quiz); }
      qInfo = await loadQuestions();
      if (a === 'start') { resumeOffer = false; startGame(); } else render();
      return;
    }
    if (a === 'wheel') return startWheel(quiz || null);
    if (a === 'wheelpick') return wheelPick(quiz);
    const acts = { wheelClock: () => wheelClock(), wheelOk: () => wheelJudge(true), wheelNo: () => wheelJudge(false), primary, skip, pause: togglePause, mute: toggleMute, music: toggleMusic, reactions: toggleReactions, bots: toggleBots,
      ok: () => judge(true), wrong: () => judge(false), reveal: () => { if (S.phase === 'question') reveal(); },
      podium: () => { if (!['setup', 'lobby', 'podium', 'awards'].includes(S.phase)) { stopRunning(); S.paused = false; showPause(); podium(); } },
      end: () => { if (S.phase !== 'setup') newGame(); },
      fame: () => { if ($('#fame')) closeFame(); else openFame(); } };
    if (acts[a]) acts[a]();
    sendRemote();
  }

  // Zonder klik op de tv mag de browser geen geluid afspelen
  function soundHint() {
    if (navigator.userActivation?.hasBeenActive || document.getElementById('soundhint')) return;
    const d = document.createElement('button');
    d.id = 'soundhint'; d.className = 'soundhint';
    d.textContent = 'Klik één keer op de tv om het geluid aan te zetten';
    document.body.appendChild(d);
  }
  document.addEventListener('pointerdown', () => {
    const h = document.getElementById('soundhint');
    Sound.init();
    if (h) { h.remove(); if (S.phase === 'lobby' && !S.paused) Sound.lobby(); if (S.phase === 'question' && !S.paused && !(S.buzz && S.buzz.turn)) Sound.question(); }
  }, true);

  function evaluate(q, a) {
    if (!a) return { correct: false, factor: 0 };
    if (q.type === 'whosaid') return { correct: Number(a.value) === Number(q.correct[0]), factor: 1 };
    if (q.type === 'draw') return { correct: true, factor: 1 };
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
    if (cur()?.type === 'selfie' && S.selfie?.stage === 'shoot') return startVote();
    clearInterval(tick);
    document.body.classList.remove('hurry');
    Sound.stopClock();
    S.prevRanks = Object.fromEntries(ranks().map(r => [r.id, r.rank]));
    S.prevScores = Object.fromEntries(players().map(p => [p.id, p.score || 0]));
    S.prevLeader = ranks()[0]?.id || null;
    const q = cur();
    const res = {};
    let nCorrect = 0, nAns = 0;
    if (q.type === 'buzzer') {
      const b = S.buzz || { order: [], out: [], winner: null };
      for (const p of players()) {
        const won = b.winner === p.id, wrong = b.out.includes(p.id);
        let pts = 0, bonus = 0;
        if (won) {
          nCorrect++;
          p.streak = (p.streak || 0) + 1;
          if (q.points !== 'none') {
            pts = 1000 * (q.points === 'double' ? 2 : 1);
            bonus = p.streak >= 2 ? Math.min((p.streak - 1) * 100, 500) : 0;
          }
        } else if (wrong) p.streak = 0;
        if (won || wrong) nAns++;
        const sx = stt(p);
        if (won) { sx.correct++; sx.buzz++; sx.maxStreak = Math.max(sx.maxStreak, p.streak || 0); }
        if (won || wrong) sx.answered++;
        p.last = pts + bonus;
        p.score = (p.score || 0) + pts + bonus;
        res[p.id] = { answered: won || wrong, correct: won, points: pts, bonus, streak: p.streak || 0, value: null, buzzed: b.order.includes(p.id), wrong };
      }
      applyWheelFlags(res, q);
      S.results = res;
      S.phase = 'reveal';
      S.paused = false; showPause();
      save();
      Sound.stopLoop();
      if (b.winner) { Sound.correct(); setTimeout(() => Sound.wow(), 400); } else Sound.reveal();
      preloadVideo(S.qi + 1);
      render();
      sendState();
      ha('reveal', { number: S.qi + 1, correct: nCorrect, answered: nAns, players: players().length, correct_ratio: Math.round(nCorrect / (players().length || 1) * 100) / 100 });
      return;
    }
    const sfVotes = q.type === 'selfie' ? (S.selfie?.order || []).map((_, i) => Object.values(S.answers).filter(a => Number(a.value) === i).length) : [];
    const sfMax = Math.max(0, ...sfVotes);
    for (const p of players()) {
      const a = S.answers[p.id];
      const mult = q.points === 'none' ? 0 : q.points === 'double' ? 2 : 1;
      if (q.type === 'draw' && p.id === q.drawer) {
        const n = players().filter(o => o.id !== p.id && S.answers[o.id]).length;
        const pts = Math.min(n * 250, 1000) * mult;
        p.last = pts; p.score = (p.score || 0) + pts;
        res[p.id] = { answered: true, correct: n > 0, points: pts, bonus: 0, streak: p.streak || 0, value: null, drew: true, n, of: players().length - 1 };
        continue;
      }
      if (q.type === 'selfie') {
        const idx = (S.selfie?.order || []).indexOf(p.id), votes = idx >= 0 ? sfVotes[idx] : 0, win = votes > 0 && votes === sfMax;
        const pts = votes * 250 * mult;
        p.last = pts; p.score = (p.score || 0) + pts;
        const sx = stt(p);
        if (idx >= 0) { nAns++; sx.answered++; }
        if (win) { nCorrect++; sx.correct++; }
        res[p.id] = { answered: idx >= 0, correct: win, points: pts, bonus: 0, streak: p.streak || 0, value: null, selfie: true, votes, idx };
        continue;
      }
      if (q.type === 'poll') {
        if (a) nAns++;
        p.last = 0;
        res[p.id] = { answered: !!a, correct: false, points: 0, bonus: 0, streak: p.streak || 0, value: a ? a.value : null, poll: true };
        continue;
      }
      if (q.type === 'whosaid' && p.id === q.saidAuthor) {
        const fooled = players().filter(o => o.id !== p.id && S.answers[o.id] && Number(S.answers[o.id].value) !== Number(q.correct[0])).length;
        const pts = q.points === 'none' ? 0 : Math.min(fooled * 100, 500) * (q.points === 'double' ? 2 : 1);
        p.last = pts; p.score = (p.score || 0) + pts;
        res[p.id] = { answered: true, correct: false, points: pts, bonus: 0, streak: p.streak || 0, value: null, author: true, fooled };
        continue;
      }
      const isList = q.type === 'list';
      const L = isList ? (S.lists || {})[p.id] : null;
      const found = L ? L.found.slice() : [];
      const ev = isList ? { correct: found.length >= Math.ceil(listItems(q).length / 2), factor: 1 } : evaluate(q, a);
      let pts = isList && q.points !== 'none' ? found.length * 200 * (q.points === 'double' ? 2 : 1) : 0, bonus = 0;
      if (a || (L && L.tries)) nAns++;
      if (ev.correct) {
        nCorrect++;
        p.streak = (p.streak || 0) + 1;
        if (q.points !== 'none') {
          if (!isList) pts = Math.round(1000 * (1 - Math.min(1, a.t / S.qDur) / 2) * ev.factor) * (q.points === 'double' ? 2 : 1);
          bonus = p.streak >= 2 ? Math.min((p.streak - 1) * 100, 500) : 0;
        }
      } else {
        p.streak = 0;
      }
      p.last = pts + bonus;
      p.score = (p.score || 0) + pts + bonus;
      const sx = stt(p);
      if (a || (L && L.tries)) sx.answered++;
      if (ev.correct) { sx.correct++; sx.maxStreak = Math.max(sx.maxStreak, p.streak); if (!isList && (sx.fastest == null || a.t < sx.fastest)) sx.fastest = a.t; }
      res[p.id] = { answered: !!(a || (L && L.tries)), correct: ev.correct, points: pts, bonus, streak: p.streak, value: isList ? null : a ? a.value : null };
      if (isList) res[p.id].found = found;
    }
    applyWheelFlags(res, q);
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
      preloadVideo(S.qi + 1);
      Sound.reveal();
      render();
      sendState();
      ha('reveal', { number: S.qi + 1, correct: nCorrect, answered: nAns, players: total, correct_ratio: Math.round(nCorrect / total * 100) / 100 });
    }, 2300);
  }

  // Tussenstand: elke keer een ander opzwepend nummer (music/tussenstand, zie README)
  const SCORE_TRACKS = ['tvshow', 'rock', 'funk', 'electro', 'trap', 'gameshow', 'xmasrock', 'jinglehouse', 'crazyxmas', 'xmasad'];
  function scoreTrack() {
    if (!S.scoreOrder || !S.scoreOrder.length) {
      const a = SCORE_TRACKS.slice();
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      S.scoreOrder = a; S.scoreIdx = 0;
    }
    return 'music/tussenstand/' + S.scoreOrder[(S.scoreIdx || 0) % S.scoreOrder.length] + '.mp3';
  }
  function scoreboard() {
    S.phase = 'scoreboard';
    S.scoreIdx = (S.scoreIdx ?? -1) + 1;
    save();
    render();
    setTimeout(botsReact, 1800);
    Sound.track(scoreTrack());
    sendState();
    ha('scoreboard', { leader: ranks()[0]?.name || '' });
  }

  function podium() {
    clearInterval(tick); clearTimeout(introT);
    S.phase = 'podium';
    S.awards = KQAward.compute(ranks().map(r => ({ ...r, stats: S.players[r.id]?.stats })));
    S.playedAt = S.playedAt || Date.now();
    saveGame();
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
    if (S.paused) return togglePause();
    if (S.phase === 'lobby' && players().length) { if (trailerOn()) startTrailer(); else { Sound.hohoho(); nextQuestion(); } }
    else if (S.phase === 'trailer') trailerDone();
    else if (S.phase === 'wheel') { if (S.wheel?.resolved) wheelDone(); }
    else if (S.phase === 'question') reveal();
    else if (S.phase === 'video') videoDone();
    else if (S.phase === 'reveal') { if (cur().type === 'poll') nextQuestion(); else scoreboard(); }
    else if (S.phase === 'scoreboard') nextQuestion();
    else if (S.phase === 'podium') startAwards();
    else if (S.phase === 'awards') nextAward();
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
        if (['lobby', 'vraag', 'podium', 'rad'].includes(f.name)) {
          t[f.name] = sb.storage.from(KQ.cfg.bucket).getPublicUrl('muziek/' + f.name).data.publicUrl + '?v=' + encodeURIComponent(f.updated_at || '');
        }
      });
      // meerdere eigen lobbynummers (map muziek/lobbylijst)
      const ll = await sb.storage.from(KQ.cfg.bucket).list('muziek/lobbylijst', { limit: 100 });
      const own = (ll.data || []).filter(f => f.id && /\.(mp3|m4a|aac|ogg|wav)$/i.test(f.name))
        .map(f => sb.storage.from(KQ.cfg.bucket).getPublicUrl('muziek/lobbylijst/' + f.name).data.publicUrl);
      if (own.length) t.lobbyList = !String(t.lobby).startsWith('music/') ? [t.lobby, ...own] : own;
      Sound.setTracks(t);
      radTrack = t.rad || null;
      loadStem();
      // meerdere aftelnummers voor het rad (map muziek/radlijst)
      const rl = await sb.storage.from(KQ.cfg.bucket).list('muziek/radlijst', { limit: 100 });
      radList = (rl.data || []).filter(f => f.id && /\.(mp3|m4a|aac|ogg|wav)$/i.test(f.name))
        .map(f => sb.storage.from(KQ.cfg.bucket).getPublicUrl('muziek/radlijst/' + f.name).data.publicUrl);
      if (radTrack) radList.unshift(radTrack);
      musicInfo = Object.keys(t).filter(k => k !== 'lobbyList' && !String(t[k]).startsWith('music/'));
      if (own.length) musicInfo = musicInfo.filter(k => k !== 'lobby').concat(`lobby: ${t.lobbyList.length} nummers`);
      if (radList.length > 1) musicInfo = musicInfo.filter(k => k !== 'rad').concat(`rad: ${radList.length} nummers`);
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
    remote: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2.5"/><circle cx="12" cy="8" r="2"/><path d="M10 13h4M10 16.5h4"/></svg>',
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
        <button class="icon" id="rqr" aria-label="Afstandsbediening koppelen" title="Afstandsbediening">${icons.remote}</button>
        <button class="icon" id="mute" aria-label="Geluid aan/uit">${Sound.isMuted() ? icons.mute : icons.sound}</button>
        <button class="icon" id="full" aria-label="Volledig scherm">${icons.full}</button>
        <button class="icon stopbtn" id="stopgame" aria-label="Spel stoppen" title="Spel stoppen">${icons.stop}</button>
      </div></header>`;
  }
  function updateLive() {
    const el = $('#live');
    if (el) {
      const n = players().length;
      const on = players().filter(p => isOn(p.id)).length;
      el.innerHTML = `<i class="dot ${connState === 'verbonden' ? 'ok' : 'bad'}"></i>${connState === 'verbonden' ? `${on}/${n} online` : esc(connState)} · PIN ${esc(S.pin || '')}${remoteOn ? ' · afstandsbediening' : ''}`;
    }
    const a = $('#answered'), nDone = doneIds().length;
    if (a && a.textContent !== String(nDone)) {
      a.textContent = nDone;
      a.parentElement.classList.remove('bump'); void a.offsetWidth; a.parentElement.classList.add('bump');
    }
    $$('[data-who]').forEach(el => el.classList.toggle('on', isDone(el.dataset.who)));
    if (S.phase === 'lobby') fitScreen();
    updateListTiles();
    updateSelfieTiles();
  }
  function bindCommon() {
    const m = $('#mute');
    if (m) m.onclick = toggleMute;
    const rq = $('#rqr');
    if (rq) rq.onclick = openRemoteQr;
    const f = $('#full');
    const sg = $('#stopgame');
    if (sg) sg.onclick = openStopMenu;
    if (f) f.onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
    $$('[data-act]').forEach(b => b.onclick = () => ({ primary, reveal, podium, newGame, skip, fame: openFame, bots: toggleBots, wheel: () => startWheel(), wheelClock: () => wheelClock(), wheelOk: () => wheelJudge(true), wheelNo: () => wheelJudge(false), judgeOk: () => judge(true), judgeNo: () => judge(false) })[b.dataset.act]());
    updateLive();
  }

  function render() {
    const ph = resumeOffer ? 'setup' : S.phase;
    document.body.className = 'tv phase-' + ph;
    if (S.phase !== 'question') document.body.classList.remove('hurry');
    const r = { setup: renderSetup, lobby: renderLobby, intro: renderIntro, question: renderQuestion, video: renderVideo,
      suspense: renderSuspense, reveal: renderReveal, scoreboard: renderScoreboard, podium: renderPodium, awards: renderAwards, trailer: renderTrailer, wheel: renderWheel }[ph];
    r();
    showPause();
    sendRemote();
    fitScreen();
  }

  // Past het scherm niet (bijv. veel spelers of een lange vraag)? Dan alles iets kleiner maken in plaats van scrollen.
  let fitRaf = null;
  function fitScreen() {
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => {
      const m = document.querySelector('#app > main');
      if (!m) return;
      m.style.zoom = ''; m.style.minHeight = '';
      const h = m.scrollHeight, vh = window.innerHeight;
      if (h > vh + 2) {
        const z = Math.max(0.55, vh / h);
        m.style.zoom = z;
        m.style.minHeight = (vh / z) + 'px';
      }
      document.documentElement.style.overflow = 'hidden';
    });
  }
  window.addEventListener('resize', fitScreen);

  async function renderSetup() {
    app.innerHTML = `<main class="setup"><h1 class="title">🏆 De Slimste Lemmens</h1><p class="muted">Vragen laden…</p></main>`;
    await Promise.all([loadQuizzes(), loadTracks(), KQWheel.load(sb, KQ.cfg.bucket).then(l => { wheelTasks = l; })]);
    qInfo = await loadQuestions();
    if (S.phase !== 'setup' && !resumeOffer) return render();
    const haUrl = localStorage.getItem('kq_ha_url') || '';
    const haTok = localStorage.getItem('kq_ha_token') || '';
    app.innerHTML = `<main class="setup">
      <h1 class="title">🏆 De Slimste Lemmens</h1>
      ${resumeOffer ? `<section class="card">
        <h2>Spel hervatten?</h2>
        <p>Er loopt nog een spel: PIN ${esc(S.pin)}, ${players().length} spelers, bij vraag ${Math.max(1, S.qi + 1)} van ${S.questions.length}.</p>
        <div class="row"><button class="btn" id="resume">Doorgaan</button><button class="btn ghost" id="discard">Weggooien</button></div>
      </section>` : ''}
      <section class="card">
        <h2>Vragen</h2>
        ${quizList.length > 1 ? `<label>Welke quiz spelen we?<select id="quizsel">${quizList.map(z => `<option value="${esc(z.id)}" ${z.id === tvQuiz ? 'selected' : ''}>${esc(z.name)} (${z.n} vragen)</option>`).join('')}</select></label>` : quizList.length ? `<p class="muted">Quiz: <b>${esc(quizList[0].name)}</b></p>` : ''}
        <p>${qInfo.demo ? `Nog geen eigen vragen gevonden. Je speelt met <b>${DEMO.length} voorbeeldvragen</b>.` : `<b>${qInfo.list.length} vragen</b> klaar.`}</p>
        ${qInfo.err ? `<p class="warn">Database niet bereikbaar: ${esc(qInfo.err)}. Heb je setup.sql al uitgevoerd?</p>` : ''}
        <p class="muted small">Muziek: ${musicInfo.length ? 'eigen uploads (' + musicInfo.join(', ') + ')' : 'standaard kerstmuziek'}</p>
        <label class="chk"><input type="checkbox" id="trailerchk" ${trailerOn() ? 'checked' : ''}> Trailer afspelen als de quiz begint</label>
        <a class="link" href="admin.html">Vragen en muziek beheren</a> · <button class="link" id="famebtn">Hall of fame</button>
      </section>
      <section class="card remotecard">
        <div class="rqr">${qrSvg(remoteUrl())}</div>
        <div><h2>Afstandsbediening</h2>
          <p class="muted small">Scan dit met <b>je eigen</b> telefoon (niet met die van de spelers). Daarmee start, pauzeer en bedien je de quiz vanaf de bank, en zie je de goede antwoorden. Eén keer scannen is genoeg, daarna kun je de pagina bewaren.</p>
          <p class="small" id="rstat">${remoteOn ? 'Afstandsbediening verbonden.' : ''}</p></div>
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
    $('#famebtn').onclick = openFame;
    $('#trailerchk').onchange = e => localStorage.setItem('kq_trailer', e.target.checked ? '1' : '0');
    const qs = $('#quizsel');
    if (qs) qs.onchange = async () => { tvQuiz = qs.value; localStorage.setItem('kq_tv_quiz', tvQuiz); render(); };
    sendRemote();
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
        S.paused = false;
        if (S.phase === 'trailer') S.phase = 'lobby';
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
      ${topbar('<span class="brand">🏆 De Slimste Lemmens</span>')}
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
      <section class="chips ${list.length > 6 ? 'many' : ''}">${list.length ? list.map((p, i) => `<button class="pcard ${Date.now() - (p.fresh || 0) < 2500 ? 'fresh' : ''}" style="--tilt:${((i * 37) % 9) - 4}deg" data-kick="${esc(p.id)}" title="Klik om te verwijderen">${av(p.id)}<span>${esc(p.name)}</span>${p.nick ? `<em class="nick">${esc(p.nick)}</em>` : ''}${prompts().length ? `<small class="saidbadge ${saidCount(p.id) >= prompts().length ? 'done' : ''}">✍️ ${saidCount(p.id)}/${prompts().length}</small>` : ''}</button>`).join('') : '<p class="muted">Wachten op spelers…</p>'}</section>
      <footer class="tvfoot"><span class="count">${list.length} ${list.length === 1 ? 'speler' : 'spelers'}</span>
        <span class="row"><button class="btn ghost" data-act="bots" title="7 nep-spelers die zelf meespelen, om alles te testen">${bots().length ? 'Nep-spelers weghalen' : '🤖 Proefspel met nep-spelers'}</button>
        <button class="btn big" data-act="primary" ${list.length ? '' : 'disabled'}>Start quiz</button></span></footer>
    </main>`;
    $$('[data-kick]').forEach(b => b.onclick = () => kick(b.dataset.kick));
    updateSnowKing();
    if (trailerOn() && !document.getElementById('trailerpre')) { const l = document.createElement('link'); l.id = 'trailerpre'; l.rel = 'preload'; l.as = 'video'; l.href = 'video/trailer.mp4'; document.head.appendChild(l); }
    bindCommon();
  }

  function qHeader() {
    const q = cur();
    return `${q.round ? esc(q.round) + ' · ' : ''}Vraag ${S.qi + 1} van ${S.questions.length}${q.points === 'double' ? ' · <b class="gold">Dubbele punten</b>' : ''}${q.points === 'none' && q.type !== 'poll' ? ' · Oefenvraag' : ''}${q.type === 'poll' ? ' · <b class="gold">Familie-poll</b>' : ''}${q.type === 'buzzer' ? ' · <b class="gold">Buzzer-vraag</b>' : ''}${q.type === 'list' ? ' · <b class="gold">Opsommen</b>' : ''}${q.type === 'whosaid' ? ' · <b class="gold">Wie zei dat?</b>' : ''}${q.type === 'draw' ? ' · <b class="gold">Tekenen</b>' : ''}${q.type === 'selfie' ? ' · <b class="gold">Selfie-opdracht</b>' : ''}`;
  }

  function renderIntro() {
    const q = cur();
    const last = S.qi === S.questions.length - 1;
    const splash = last ? 'Laatste vraag!' : q.points === 'double' ? 'Dubbele punten!' : '';
    app.innerHTML = `<main class="screen intro">
      ${topbar(qHeader())}
      <div class="qbadge"><span>Vraag</span><b>${S.qi + 1}</b></div>
      ${splash ? `<div class="splash">${splash}${last && q.points === 'double' ? '<small>Dubbele punten</small>' : ''}</div>` : ''}
      <h1 class="qtext big">${q.type === 'draw' ? `✏️ ${esc(S.players[q.drawer]?.name || '?')} gaat tekenen!` : q.type === 'selfie' ? `📸 ${esc(q.text)}` : esc(q.text)}</h1>
      ${q.type === 'draw' ? `<div class="drawintro">${av(q.drawer, 'big')}<p class="hint">Het woord staat op de telefoon van ${esc(S.players[q.drawer]?.name || '')}. De rest raadt!</p></div>` : ''}
      <div class="bar"><i></i></div>
    </main>`;
    bindCommon();
  }

  function renderVideo() {
    app.innerHTML = `<main class="screen videoscr">
      ${topbar(qHeader() + ` · <b class="gold">${cur().media_type === 'audio' ? 'Luister goed!' : 'Kijk goed!'}</b>`)}
      <div class="video">${cur().media_url ? '<div id="yt"></div><div id="vhint" class="vhint" hidden></div>' : ''}</div>
      <footer class="tvfoot"><span class="muted">Na het fragment volgt de vraag.${cur().media_url ? '' : ' Reclame? Klik in het filmpje op <b>Overslaan</b>.'}
        ${!cur().media_url && cur().media_type === 'audio' ? '<button class="btn ghost sm" id="peek">Beeld tonen</button>' : ''}</span><button class="btn big" data-act="primary">Naar de vraag</button></footer>
    </main>`;
    bindCommon();
    const pk = $('#peek');
    if (pk) pk.onclick = () => { const d = document.getElementById('ytdock'); const on = !d?.classList.contains('blind'); setBlind(on); pk.textContent = on ? 'Beeld tonen' : 'Beeld verbergen'; };
    mountVideo();
  }

  function renderSuspense() {
    const q = cur();
    const n = Object.keys(S.answers).length;
    app.innerHTML = `<main class="screen suspense">
      ${topbar(qHeader())}
      <h1 class="qtext small">${esc(q.text)}</h1>
      ${q.type === 'quiz' || q.type === 'truefalse' ? `<div class="shake">${tiles(q, 'question')}</div>` : ''}
      <div class="suspense-msg"><span>${n === players().length ? 'Iedereen heeft geantwoord' : 'De tijd is om'}</span><b>${q.type === 'poll' ? 'Wat vindt de familie?' : 'Wat is het goede antwoord?'}</b></div>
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
    const bz = q.type === 'buzzer' && S.buzz;
    if (bz) {
      const b = S.buzz, waiting = b.order.filter(x => x !== b.turn && !b.out.includes(x));
      body = `<div class="buzzarea">
        ${b.turn ? `<div class="buzzturn">${av(b.turn, 'big')}<div><b>${esc(S.players[b.turn]?.name || '?')}</b><span>mag antwoorden!</span></div></div>`
          : `<p class="hint buzzhint">${b.out.length ? 'Fout! Wie weet het wel? ' : ''}Druk op de buzzer op je telefoon!</p>`}
        ${waiting.length || b.out.length ? `<div class="buzzq">${waiting.map((id, k) => `<span class="wchip on">${av(id, 'sm')}${esc(S.players[id]?.name || '')}&nbsp;<b>#${k + 2}</b></span>`).join('')}${b.out.map(id => `<span class="wchip out">${av(id, 'sm')}${esc(S.players[id]?.name || '')}</span>`).join('')}</div>` : ''}
      </div>`;
    } else if (q.type === 'whosaid') {
      body = `<blockquote class="said">„${esc(q.saidText || '')}”</blockquote>
        <div class="pollnames">${(q.pollIds || []).map((id, i) => `<div class="pollname">${av(id, 'md')}<span>${esc(q.answers[i])}</span></div>`).join('')}</div>
        <p class="hint small">Van wie is dit antwoord? Kies op je telefoon.</p>`;
    } else if (q.type === 'list') {
      body = `<div class="listgrid">${listItems(q).map((_, i) => `<div class="ltile" data-li="${i}"><span>${i + 1}</span><b class="lcnt"></b></div>`).join('')}</div>
        <p class="hint small">Typ zoveel mogelijk antwoorden op je telefoon · 200 punten per goed antwoord</p>`;
    } else if (q.type === 'draw') {
      body = `<p class="hint small">Typ op je telefoon wat er getekend wordt · sneller geraden = meer punten</p>`;
    } else if (q.type === 'selfie') {
      body = S.selfie?.stage === 'vote' ? `<p class="hint small">Stem op je telefoon op de leukste foto · niet op je eigen · 250 punten per stem</p>`
        : `<div class="selfiegrid wait">${players().map(p => `<div class="stile ${selfies[p.id] ? 'in' : ''}" data-sf="${esc(p.id)}">${av(p.id, 'md')}<span>${esc(p.name)}</span><b>${selfies[p.id] ? '📸 binnen' : '…'}</b></div>`).join('')}</div>
          <p class="hint small">Maak de foto met je telefoon. Daarna stemmen we op de leukste!</p>`;
    } else if (q.type === 'poll' && q.effect === 'players') body = `<div class="pollnames">${(q.pollIds || []).map((id, i) => `<div class="pollname">${av(id, 'md')}<span>${esc(q.answers[i])}</span></div>`).join('')}</div><p class="hint">Stem op je telefoon! Er zijn geen punten te verdienen.</p>`;
    else if (q.type === 'poll') body = tiles(q, 'question') + '<p class="hint small">Familie-poll: geen goed of fout, geen punten.</p>';
    else if (q.type === 'quiz' || q.type === 'truefalse') body = tiles(q, 'question');
    else if (q.type === 'slider') body = `<p class="hint">Kies een getal tussen <b>${q.slider_min}</b> en <b>${q.slider_max}</b> op je telefoon</p>`;
    else body = `<p class="hint">Typ je antwoord op je telefoon</p>`;
    const rem = Math.ceil(remMs() / 1000);
    let mid = null, qt = esc(q.text);
    if (q.type === 'draw') {
      qt = `✏️ <b class="gold">${esc(S.players[q.drawer]?.name || '?')}</b> tekent. Wat is het?`;
      mid = `<div class="drawwrap" id="drawwrap"><canvas id="pad" class="drawpad" aria-label="Tekening"></canvas><div class="dmask">${esc(wordMask(q.correct[0]))}</div></div>`;
    } else if (q.type === 'selfie') {
      qt = `📸 ${esc(q.text)}`;
      mid = S.selfie?.stage === 'vote'
        ? `<div class="selfiegrid vote ${S.selfie.order.length > 5 ? 'many' : ''}">${S.selfie.order.map((id, i) => `<figure class="sphoto"><img src="${selfies[id] || S.players[id]?.avatar || 'img/pack/noten.svg'}" alt="Foto ${i + 1}"><figcaption>${i + 1}</figcaption></figure>`).join('')}</div>`
        : `<div class="qimg empty selfiecam" aria-hidden="true">📸</div>`;
    }
    app.innerHTML = `<main class="screen question ${q.type === 'draw' ? 'drawq' : ''} ${q.type === 'selfie' ? 'selfieq' : ''}">
      ${topbar(qHeader())}
      <h1 class="qtext">${qt}</h1>
      <div class="qmid">
        <div class="timer" id="timer"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="44"/><circle class="ring" cx="50" cy="50" r="44" style="stroke-dashoffset:${276.5 * (1 - remMs() / S.qDur)}"/></svg><b>${rem}</b></div>
        ${mid ?? (q.image_url && q.effect === 'pixel' ? `<canvas class="qimg pixel" id="pix" aria-label="Wazige foto die langzaam scherper wordt"></canvas>` : q.image_url ? `<img class="qimg" src="${esc(q.image_url)}" alt="">` : (ytId(q.video_url) || q.media_url) ? `<img class="qimg" src="img/pack/noten.svg" alt="">` : '<div class="qimg empty"></div>')}
        <div class="answered"><span id="answered">${doneIds().length}</span><small>${q.type === 'selfie' ? (S.selfie?.stage === 'vote' ? 'stemmen' : "foto's") : q.type === 'draw' ? 'geraden' : 'antwoorden'}</small></div>
      </div>
      ${body}
      <footer class="tvfoot"><div class="who ${players().length > 6 ? 'many' : ''}">${players().map(p => `<span class="wchip ${isDone(p.id) ? 'on' : ''} ${cur().type === 'draw' && p.id === cur().drawer ? 'drawer' : ''}" data-who="${esc(p.id)}">${av(p.id, 'sm')}${esc(p.name)}</span>`).join('')}</div>
        ${bz && S.buzz.turn ? '<span class="row"><button class="btn good" data-act="judgeOk">Goed (G)</button><button class="btn bad" data-act="judgeNo">Fout (F)</button></span>' : `<button class="btn ghost" data-act="reveal">${bz ? 'Niemand weet het' : 'Tijd stoppen'}</button>`}</footer>
    </main>`;
    bindCommon();
    if (q.image_url && q.effect === 'pixel') startPixel(q.image_url);
    if (q.type === 'draw') { const cv = $('#pad'); padSize(cv); padDraw(cv, S.draw?.strokes); }
    updateListTiles();
  }

  // Foto begint grof gepixeld en wordt in ~85% van de tijd scherp
  let pixRaf = null;
  function startPixel(url) {
    cancelAnimationFrame(pixRaf);
    const cv = $('#pix'); if (!cv) return;
    const img = new Image();
    img.onload = () => {
      const maxH = window.innerHeight * 0.36, maxW = window.innerWidth * 0.6;
      const k = Math.min(maxW / img.width, maxH / img.height);
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      const ctx = cv.getContext('2d'), off = document.createElement('canvas'), o = off.getContext('2d');
      let lastBlocks = -1;
      const draw = () => {
        if (!document.body.contains(cv)) return;
        const prog = S.phase === 'question' ? Math.min(1, (Date.now() - S.qStart) / (S.qDur * 0.85)) : 1;
        const blocks = prog >= 1 ? 0 : Math.round(6 + Math.pow(prog, 2.2) * 120);
        if (blocks !== lastBlocks) {
          lastBlocks = blocks;
          if (!blocks) { ctx.imageSmoothingEnabled = true; ctx.drawImage(img, 0, 0, cv.width, cv.height); }
          else {
            off.width = blocks; off.height = Math.max(1, Math.round(blocks * cv.height / cv.width));
            o.drawImage(img, 0, 0, off.width, off.height);
            ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, cv.width, cv.height);
          }
        }
        if (blocks) pixRaf = requestAnimationFrame(draw);
      };
      draw();
    };
    img.src = url;
  }

  function renderReveal() {
    const q = cur();
    const res = S.results || {};
    const vals = Object.entries(res).filter(([, r]) => r.answered);
    let body = '';
    if (q.type === 'draw') {
      const dr = res[q.drawer] || {};
      const got = players().filter(p => S.answers[p.id]).sort((x, y) => S.answers[x.id].t - S.answers[y.id].t);
      body = `<div class="drawrev"><div class="drawwrap sm"><canvas id="pad" class="drawpad"></canvas></div>
        <div><p class="bignum">Het was: <b>${esc(q.correct[0] || '')}</b></p>
        <div class="buzzturn win">${av(q.drawer, 'md')}<div><b>${esc(S.players[q.drawer]?.name || '?')}</b><span>tekende ${dr.n ? `voor ${dr.n} ${dr.n === 1 ? 'rader' : 'raders'}: +${dr.points}` : '… maar niemand raadde het'}</span></div></div>
        ${got.length ? `<ol class="guesses">${got.map(p => `<li class="ok"><span>${esc(p.name)}</span><b>${(S.answers[p.id].t / 1000).toFixed(1)} s · +${(res[p.id]?.points || 0) + (res[p.id]?.bonus || 0)}</b></li>`).join('')}</ol>` : ''}</div></div>`;
    } else if (q.type === 'selfie') {
      const o = (S.selfie?.order || []).map((id, i) => ({ id, i, v: res[id]?.votes || 0 })).sort((x, y) => y.v - x.v);
      const top = o.length && o[0].v ? o[0].v : -1;
      body = o.length ? `<div class="selfiegrid result ${o.length > 5 ? 'many' : ''}">${o.map((x, k) => `<figure class="sphoto ${x.v === top ? 'win' : ''}" style="animation-delay:${k * 0.15}s">${x.v === top ? SVG.crown : ''}<img src="${selfies[x.id] || S.players[x.id]?.avatar || 'img/pack/noten.svg'}" alt="Foto van ${esc(S.players[x.id]?.name || '')}">
          <figcaption><b>${esc(S.players[x.id]?.name || '?')}</b><small>${x.v} ${x.v === 1 ? 'stem' : 'stemmen'}</small></figcaption></figure>`).join('')}</div>`
        : `<p class="pollwin">Er zijn geen foto's binnengekomen…</p>`;
      if (top > 0) setTimeout(() => Sound.wow(), 600);
    } else if (q.type === 'whosaid') {
      const au = q.saidAuthor, ar = res[au] || {};
      const opts = q.answers.map((a, i) => ({ a, i, id: q.pollIds[i], n: vals.filter(([pid, r]) => pid !== au && Number(r.value) === i).length })).filter(o => o.n).sort((x, y) => y.n - x.n);
      const max = Math.max(1, ...opts.map(o => o.n));
      body = `<blockquote class="said sm">„${esc(q.saidText || '')}”</blockquote>
        <div class="buzzturn win">${av(au, 'big')}<div><b>${esc(S.players[au]?.name || '?')}</b><span>${ar.fooled ? `had ${ar.fooled} ${ar.fooled === 1 ? 'iemand' : 'mensen'} beetgenomen! +${ar.points}` : 'was het!'}</span></div></div>
        ${opts.length ? `<ol class="pollbars">${opts.slice(0, 6).map((o, k) => `<li class="${o.id === au ? 'win' : ''}"><span class="pb-name">${av(o.id, 'md')}${esc(o.a)}</span>
          <span class="pb-bar"><i style="width:${o.n / max * 100}%;animation-delay:${k * 0.12}s"></i></span><b>${o.n}</b></li>`).join('')}</ol>` : ''}`;
    } else if (q.type === 'list') {
      const items = listItems(q);
      body = `<div class="listgrid reveal">${items.map((alts, i) => {
        const who = players().filter(p => (res[p.id]?.found || []).includes(i));
        return `<div class="ltile ${who.length ? 'found' : 'miss'}" style="animation-delay:${i * 0.12}s"><b>${esc(alts[0])}</b><span class="lwho">${who.map(p => av(p.id, 'sm')).join('')}</span></div>`;
      }).join('')}</div>`;
    } else if (q.type === 'buzzer') {
      const win = Object.keys(res).find(id => res[id].correct);
      const wrong = Object.keys(res).filter(id => res[id].wrong);
      body = `<p class="bignum">Goed antwoord: <b>${esc(q.correct[0] || '')}</b></p>
        ${win ? `<div class="buzzturn win">${av(win, 'big')}<div><b>${esc(S.players[win]?.name || '')}</b><span>had het goed! +${res[win].points + res[win].bonus}</span></div></div>` : '<p class="pollwin">Niemand had het goed…</p>'}
        ${wrong.length ? `<div class="buzzq">${wrong.map(id => `<span class="wchip out">${av(id, 'sm')}${esc(S.players[id]?.name || '')}</span>`).join('')}</div>` : ''}`;
    } else if (q.type === 'poll') {
      const opts = q.answers.map((a, i) => ({ a, i, id: q.pollIds ? q.pollIds[i] : null, n: vals.filter(([, r]) => Number(r.value) === i).length }))
        .sort((x, y) => y.n - x.n);
      const max = Math.max(1, ...opts.map(o => o.n));
      const top = opts[0] && opts[0].n > 0 ? opts.filter(o => o.n === opts[0].n) : [];
      body = `${top.length ? `<p class="pollwin">De familie heeft gesproken: <b>${top.map(o => esc(o.a)).join(' & ')}</b>!</p>` : '<p class="pollwin">Niemand heeft gestemd…</p>'}
        <ol class="pollbars">${opts.slice(0, 8).map((o, k) => `<li class="${top.includes(o) ? 'win' : ''}">
          <span class="pb-name">${o.id ? av(o.id, 'md') : `<span class="shape" style="background:${SHAPES[o.i % 4].color}">${shapeSvg(o.i % 4, 20)}</span>`}${esc(o.a)}</span>
          <span class="pb-bar"><i style="width:${o.n / max * 100}%;animation-delay:${k * 0.12}s"></i></span><b>${o.n}</b></li>`).join('')}</ol>`;
      setTimeout(() => { if (top.length) { Sound.wow(); } }, 600);
    } else if (q.type === 'quiz' || q.type === 'truefalse') {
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
      <h1 class="qtext small">${q.type === 'draw' ? '✏️ Tekenen' : q.type === 'selfie' ? '📸 ' + esc(q.text) : esc(q.text)}</h1>
      ${q.image_url && (q.effect === 'pixel' || (q.type !== 'quiz' && q.type !== 'truefalse')) ? `<img class="qimg sm" src="${esc(q.image_url)}" alt="">` : ''}
      ${body}
      <footer class="tvfoot"><span class="count">${q.type === 'poll' ? `${vals.length} van ${players().length} gestemd` : q.type === 'buzzer' ? `${Object.values(res).filter(r => r.buzzed).length} keer gebuzzerd` : q.type === 'list' ? `${Object.values(res).reduce((n, r) => n + (r.found || []).length, 0)} goede antwoorden in totaal` : q.type === 'selfie' ? `${Object.keys(S.answers).length} stemmen` : q.type === 'draw' ? `${Object.keys(S.answers).length} van ${players().length - 1} geraden` : `${nOk} van ${players().length} goed`}</span>
        <span class="row"><button class="btn ghost" data-act="wheel">🎡 Draai het rad</button><button class="btn big" data-act="primary">Volgende</button></span></footer>
    </main>`;
    bindCommon();
    if (q.type === 'draw') { const cv = $('#pad'); padSize(cv); padDraw(cv, S.draw?.strokes); }
  }

  const SVG = {
    crown: '<svg class="crown" viewBox="0 0 64 44" aria-hidden="true"><path d="M4 40 L8 12 L22 26 L32 4 L42 26 L56 12 L60 40 Z" fill="#f5c542" stroke="#a87a10" stroke-width="2.5" stroke-linejoin="round"/><circle cx="8" cy="10" r="4" fill="#f5c542"/><circle cx="32" cy="4" r="4" fill="#f5c542"/><circle cx="56" cy="10" r="4" fill="#f5c542"/><circle cx="22" cy="33" r="3.5" fill="#d32f2f"/><circle cx="32" cy="31" r="3.5" fill="#2b62b8"/><circle cx="42" cy="33" r="3.5" fill="#1e7a46"/></svg>',
    cloud: '<svg class="cloud" viewBox="0 0 64 56" aria-hidden="true"><path d="M16 30a12 12 0 0 1 2-23.8A15 15 0 0 1 46 10a10 10 0 0 1 2 20Z" fill="#cfd8dc"/><g stroke="#6fa8ff" stroke-width="3" stroke-linecap="round"><path class="drop d1" d="M20 36v6"/><path class="drop d2" d="M32 38v6"/><path class="drop d3" d="M44 36v6"/></g></svg>',
    flame: '<svg class="flame" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 2c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 5-12 0 4 2 6 4 6-2-6 1-12 3-18Z" fill="#ff7a1a"/><path d="M16 18c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9Z" fill="#ffd54a"/></svg>',
    rocket: '<svg class="rocket" viewBox="0 0 40 40" aria-hidden="true"><path d="M30 4c-8 0-16 6-19 14l-5 2 3 3 2 0 3 3 0 2 3 3 2-5c8-3 14-11 14-19Z" fill="#eceff1"/><circle cx="25" cy="15" r="3.5" fill="#2b62b8"/><path d="M9 25l-5 9 9-5Z" fill="#ff7a1a"/></svg>',
    sled: '<svg class="sled" viewBox="0 0 48 28" aria-hidden="true"><path d="M6 6h26l6 10H10Z" fill="#c62828"/><path d="M4 22h34c4 0 6-2 6-5" fill="none" stroke="#e8b84a" stroke-width="3" stroke-linecap="round"/><path d="M12 16v6M30 16v6" stroke="#e8b84a" stroke-width="3"/><rect x="14" y="0" width="12" height="8" rx="2" fill="#1e7a46"/><path d="M20 0v8M14 4h12" stroke="#e8b84a" stroke-width="2"/></svg>'
  };
  const QUIPS = [
    'Wie gaat er met de kerstpudding vandoor?', 'De arrenslee-race is begonnen!', 'Nog niets beslist onder de kerstboom!',
    'De kerstman houdt de score goed in de gaten…', 'Wie wordt dit jaar De Slimste Lemmens?', 'Rendieren aan de start, het gaat hard!'
  ];

  function renderScoreboard() {
    const all = ranks(), r = all.slice(0, 5);
    const last = S.qi >= S.questions.length - 1;
    const prev = S.prevRanks || {}, prevScores = S.prevScores || {};
    const leader = all[0];
    const newLeader = S.qi > 0 && leader && S.prevLeader && leader.id !== S.prevLeader && leader.score > 0;
    const gap = all.length > 1 ? all[0].score - all[1].score : 0;
    const maxScore = Math.max(1, ...all.map(p => p.score));
    const maxGain = Math.max(0, ...all.map(p => p.last || 0));
    const lastId = all.length > 2 ? all[all.length - 1].id : null;
    const move = p => { const d = (prev[p.id] || p.rank) - p.rank; return d > 0 ? `<span class="mv up">▲ ${d}</span>` : d < 0 ? `<span class="mv down">▼ ${-d}</span>` : ''; };
    const badges = p => {
      const b = [], streak = S.players[p.id]?.streak || 0;
      if (streak >= 3) b.push(`<span class="badge fire">${SVG.flame}On fire! ${streak} op rij</span>`);
      else if (streak === 2) b.push('<span class="badge">2 op rij</span>');
      if (p.last && p.last === maxGain && all.length > 1) b.push(`<span class="badge rocketb">${SVG.rocket}Raket van de ronde</span>`);
      if (!p.last && S.qi >= 0) b.push('<span class="badge sad">Even niks…</span>');
      if (p.id === lastId) b.push('<span class="badge lantern">Rode lantaarn</span>');
      return b.join('');
    };
    const quip = newLeader ? `<div class="banner">Nieuwe koploper: <b>${esc(leader.name)}</b></div>`
      : gap > 0 && gap < 400 && all.length > 1 ? `<div class="banner calm">Het is spannend: nog maar <b>${gap}</b> punten verschil!</div>`
      : `<div class="banner calm">${QUIPS[(S.qi + all.length) % QUIPS.length]}</div>`;
    app.innerHTML = `<main class="screen scoreboard">
      ${topbar(qHeader())}
      <h1 class="title">Tussenstand</h1>
      ${quip}
      <ol class="board">${r.map((p, i) => {
        const happy = p.last > 0, from = prevScores[p.id] ?? p.score;
        return `<li data-id="${esc(p.id)}" data-old="${Math.min(prev[p.id] || p.rank, r.length + 1)}" class="${i === 0 ? 'lead' : ''}">
        <span class="rank">${p.rank}</span>
        <span class="avwrap ${happy ? 'happy' : 'sad'}">${av(p.id, 'md')}${i === 0 && p.score > 0 ? SVG.crown : ''}${!happy ? SVG.cloud : ''}</span>
        <span class="nm"><span class="nmtop">${esc(p.name)}${move(p)}</span><span class="badges">${badges(p)}</span></span>
        <span class="delta">${p.last ? '+' + p.last : ''}</span>
        <span class="score" data-from="${from}" data-to="${p.score}">${from}</span>
        <span class="race"><i class="fill" data-to="${p.score / maxScore * 100}" style="width:${from / maxScore * 100}%"></i>${SVG.sled.replace('class="sled"', `class="sled" style="left:${from / maxScore * 100}%" data-to="${p.score / maxScore * 100}"`)}</span>
      </li>`;
      }).join('')}</ol>
      <footer class="tvfoot"><span></span><span class="row"><button class="btn ghost" data-act="wheel">🎡 Draai het rad</button><button class="btn big" data-act="primary">${last ? 'Naar de uitslag' : 'Volgende vraag'}</button></span></footer>
    </main>`;
    bindCommon();
    // rijen starten op hun oude plek en schuiven naar de nieuwe
    const rows = $$('.board li');
    const h = rows[0] ? rows[0].getBoundingClientRect().height + parseFloat(getComputedStyle($('.board')).rowGap || 0) : 0;
    rows.forEach((li, i) => { li.style.transform = `translateY(${(Number(li.dataset.old) - 1 - i) * h}px)`; });
    setTimeout(() => {
      rows.forEach(li => { li.style.transition = 'transform .9s cubic-bezier(.2,.8,.2,1)'; li.style.transform = ''; });
      $$('.board .score').forEach(el => countUp(el, Number(el.dataset.from), Number(el.dataset.to)));
      $$('.board .fill').forEach(el => { el.style.width = el.dataset.to + '%'; });
      $$('.board .sled').forEach(el => { el.style.left = el.dataset.to + '%'; });
      $('.scoreboard')?.classList.add('go');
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
      ${topbar('<span class="brand">🏆 De Slimste Lemmens</span>')}
      <h1 class="title">En de winnaar is…</h1>
      <div class="pods">${spot(r[1], 2, 1.8)}${spot(r[0], 1, 3.6)}${spot(r[2], 3, 0.4)}</div>
      ${r.length > 3 ? `<ol class="rest" start="4">${r.slice(3).map(p => `<li><span>${esc(p.name)}</span><b>${p.score}</b></li>`).join('')}</ol>` : ''}
      <footer class="tvfoot"><span class="row"><button class="btn ghost" data-act="newGame">Nieuw spel</button><button class="btn ghost" data-act="fame">Hall of fame</button></span>
        <button class="btn big" data-act="primary">Oorkondes uitreiken</button></footer>
    </main>`;
    bindCommon();
  }

  // ---------- Rad van fortuin ----------
  const WCOL = ['#c0392b', '#1e7a46', '#e8b84a', '#2b62b8', '#8e44ad', '#d35400', '#16a085', '#b03a64'];
  let wheelT = [];
  function startWheel(pid) {
    if (!['reveal', 'scoreboard'].includes(S.phase) || players().length < 1) return;
    const ps = players();
    const chosen = pid && S.players[pid] ? pid : ps[Math.floor(Math.random() * ps.length)].id;
    S.wheel = { prev: S.phase, step: 'player', pid: chosen, fixed: !!(pid && S.players[pid]), taskIdx: null, task: null, resolved: false, outcome: '' };
    S.phase = 'wheel';
    Sound.stopLoop();
    save(); render(); sendState();
  }
  function wheelSvg(items, colorOf) {
    const n = items.length, R = 300, a = 2 * Math.PI / n;
    const seg = i => {
      const a0 = -Math.PI / 2 + i * a - a / 2, a1 = a0 + a;
      const x0 = R * Math.cos(a0), y0 = R * Math.sin(a0), x1 = R * Math.cos(a1), y1 = R * Math.sin(a1);
      const mid = -90 + i * 360 / n;
      return `<path d="M0 0 L${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z" fill="${colorOf(i)}" stroke="#ffffff40" stroke-width="2"/>
        <g transform="rotate(${mid})"><text x="${R - 22}" y="0" text-anchor="end" dominant-baseline="middle" font-size="${n > 14 ? 22 : 28}" font-weight="800" fill="#fff" font-family="Inter, sans-serif">${esc(items[i])}</text></g>`;
    };
    return `<svg viewBox="-320 -320 640 640" class="wheelsvg"><circle r="312" fill="#0b1510" stroke="#e8b84a" stroke-width="10"/>
      <g id="wrot">${n === 1 ? `<circle r="${R}" fill="${colorOf(0)}"/><text x="0" y="-150" text-anchor="middle" font-size="30" font-weight="800" fill="#fff">${esc(items[0])}</text>` : items.map((_, i) => seg(i)).join('')}</g>
      <circle r="44" fill="#e8b84a" stroke="#fff" stroke-width="6"/><text y="12" text-anchor="middle" font-size="34">🎡</text></svg>`;
  }
  function spinTo(index, n, secs, done) {
    const g = document.getElementById('wrot');
    if (!g) return done();
    const segDeg = 360 / n;
    const target = 360 * (5 + Math.floor(Math.random() * 2)) - index * segDeg + (Math.random() - 0.5) * segDeg * 0.6;
    g.style.transition = 'none'; g.style.transform = 'rotate(0deg)';
    void g.getBoundingClientRect();
    g.style.transition = `transform ${secs}s cubic-bezier(.12,.6,.12,1)`;
    g.style.transform = `rotate(${target}deg)`;
    // tikjes die steeds trager worden
    wheelT.forEach(clearTimeout); wheelT = [];
    let t = 0, gap = 45;
    while (t < secs * 1000 - 150) { wheelT.push(setTimeout(() => Sound.click(), t)); t += gap; gap *= 1.07; }
    wheelT.push(setTimeout(done, secs * 1000 + 250));
  }
  function renderWheel() {
    const w = S.wheel;
    if (!w) { S.phase = 'scoreboard'; return render(); }
    const p = S.players[w.pid];
    let body = '', foot = '';
    if (w.step === 'player' || w.step === 'task') {
      const isP = w.step === 'player';
      const items = isP ? players().map(x => x.name.slice(0, 12)) : wheelTasks.map(t => (t.label || t.text).slice(0, 14));
      body = `<div class="wheelwrap"><div class="wheelptr">▼</div>${wheelSvg(items, i => WCOL[i % WCOL.length])}</div>
        <p class="wheelcap">${isP ? 'Wie is er aan de beurt?' : `${esc(p?.name || '')}, wat wordt het?`}</p>`;
      foot = `<span class="count">Rad van fortuin</span><span></span>`;
    } else {
      const t = w.task || {};
      const choose = t.kind === 'slachtoffer' || t.kind === 'compliment';
      const sign = t.kind === 'slachtoffer' || t.kind === 'straf' ? '−' : '+';
      body = `<div class="wheelres"><div class="wav">${av(w.pid, 'big')}</div><div><b>${esc(p?.name || '')}</b>
        <p class="wtask">${esc(t.text || '')}</p>${t.pts && !['niets', 'tomaat', 'dubbel', 'ruil'].includes(t.kind) ? `<p class="wpts">${sign}${t.pts} punten</p>` : ''}
        ${w.outcome ? `<p class="woutcome">${esc(w.outcome)}</p>` : ''}</div></div>
        ${choose && !w.resolved ? `<p class="hint">${esc(p?.name || '')} kiest op de telefoon…</p><div class="pollnames wpick">${players().filter(x => x.id !== w.pid).map(x => `<button class="pollname" data-wpick="${esc(x.id)}">${av(x.id, 'md')}<span>${esc(x.name)}</span></button>`).join('')}</div>` : ''}`;
      const secs = Number(t.secs) || 0;
      if (t.kind === 'doe' && secs && !w.resolved) {
        const rem = w.clockEnd ? Math.max(0, Math.ceil((w.clockEnd - Date.now()) / 1000)) : secs;
        body = `<div class="wclockrow">${body}<div class="wclock ${w.clockDone ? 'done' : rem <= 5 && w.clockEnd ? 'low' : ''}" id="wclock"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="rgba(0,0,0,.45)" stroke="#ffffff22" stroke-width="8"/>
          <circle id="wring" cx="50" cy="50" r="44" fill="none" stroke="#e8b84a" stroke-width="8" stroke-linecap="round" stroke-dasharray="276.5" style="stroke-dashoffset:${w.clockEnd ? 276.5 * (1 - rem / secs) : 0}"/></svg><b>${w.clockDone ? 'Tijd!' : rem}</b></div></div>`;
      }
      if (t.kind === 'doe' && !w.resolved) foot = `<span class="count">${secs && !w.clockEnd ? `<button class="btn big" data-act="wheelClock">▶ Start de klok (${secs} s)</button>` : 'Gelukt?'}</span><span class="row"><button class="btn good" data-act="wheelOk">Goed (G)</button><button class="btn bad" data-act="wheelNo">Fout (F)</button></span>`;
      else foot = `<span class="count">Rad van fortuin</span><button class="btn big" data-act="primary" ${w.resolved ? '' : 'disabled'}>Verder</button>`;
    }
    app.innerHTML = `<main class="screen wheel">${topbar('<span class="brand">🎡 Rad van fortuin</span>')}<div class="wheelbody">${body}</div><footer class="tvfoot">${foot}</footer></main>`;
    bindCommon();
    $$('[data-wpick]').forEach(b => b.onclick = () => wheelPick(b.dataset.wpick));
    if (w.step === 'player' && !w.spun) {
      w.spun = true;
      const ps = players(), idx = Math.max(0, ps.findIndex(x => x.id === w.pid));
      spinTo(idx, ps.length, w.fixed ? 2.5 : 5, () => {
        if (S.wheel !== w) return;
        Sound.reveal();
        setTimeout(() => { if (S.wheel !== w) return; w.step = 'task'; w.spun = false; save(); render(); sendState(); }, 1600);
      });
    } else if (w.step === 'task' && !w.spun) {
      w.spun = true;
      const idx = Math.floor(Math.random() * wheelTasks.length);
      w.taskIdx = idx; w.task = { ...wheelTasks[idx] };
      spinTo(idx, wheelTasks.length, 6, () => { if (S.wheel !== w) return; w.step = 'result'; applyTask(w); save(); render(); sendState(); });
    }
  }
  function addPts(id, n) { const p = S.players[id]; if (p) p.score = Math.max(0, (p.score || 0) + n); }
  function applyTask(w) {
    const t = w.task, p = S.players[w.pid], name = p?.name || '';
    const r = ranks(), i = r.findIndex(x => x.id === w.pid), nb = r[i + 1] || r[i - 1] || null;
    switch (t.kind) {
      case 'jackpot': addPts(w.pid, t.pts || 0); w.outcome = `${name} krijgt ${t.pts} punten!`; Sound.fanfare(); confetti(); w.resolved = true; break;
      case 'niets': w.outcome = 'Helemaal niets. Volgende!'; Sound.wrong(); w.resolved = true; break;
      case 'geef':
        if (nb) { const n = Math.min(t.pts || 0, Math.max(0, p.score || 0)); addPts(w.pid, -n); addPts(nb.id, n); w.outcome = `${name} geeft ${n} punten aan ${nb.name}.`; }
        else w.outcome = 'Er is niemand om aan te geven.';
        Sound.whoosh(); w.resolved = true; break;
      case 'ruil':
        if (nb) { const a = p.score || 0, b = S.players[nb.id].score || 0; p.score = b; S.players[nb.id].score = a; w.outcome = `${name} (${a}) en ${nb.name} (${b}) ruilen van stand!`; }
        else w.outcome = 'Er is niemand om mee te ruilen.';
        Sound.whoosh(); w.resolved = true; break;
      case 'tomaat': w.outcome = 'Tomatenregen!'; w.resolved = true; setTimeout(() => tomatoRain(w.pid), 500); break;
      case 'straf': p.wheelPenalty = t.pts || 200; w.outcome = `Fout op de volgende vraag? Dan gaat er ${p.wheelPenalty} af.`; Sound.sting(); w.resolved = true; break;
      case 'dubbel': p.wheelDouble = true; w.outcome = `Op de volgende vraag krijgt ${name} dubbele punten.`; Sound.reveal(); w.resolved = true; break;
      case 'slachtoffer': case 'compliment': if (players().length < 2) { w.outcome = 'Er is niemand anders.'; w.resolved = true; } else Sound.sting(); break;
      default: Sound.sting(); break;
    }
    ha('wheel', { name, task: t.label || t.text });
  }
  function wheelJudge(ok) {
    const w = S.wheel;
    if (S.phase !== 'wheel' || !w || w.step !== 'result' || w.resolved || w.task?.kind !== 'doe') return;
    stopWheelClock();
    w.resolved = true;
    if (ok) { addPts(w.pid, w.task.pts || 0); w.outcome = `Gelukt! +${w.task.pts || 0} punten.`; Sound.correct(); Sound.applause(); }
    else { w.outcome = 'Helaas, geen punten.'; Sound.wrong(); }
    save(); render(); sendState();
  }
  function wheelPick(target) {
    const w = S.wheel;
    if (S.phase !== 'wheel' || !w || w.step !== 'result' || w.resolved || !S.players[target] || target === w.pid) return;
    const t = w.task, tn = S.players[target].name, name = S.players[w.pid]?.name || '';
    if (t.kind === 'slachtoffer') { addPts(target, -(t.pts || 0)); w.outcome = `${name} kiest ${tn}: −${t.pts} punten!`; Sound.wrong(); }
    else if (t.kind === 'compliment') { addPts(target, t.pts || 0); w.outcome = `${tn} krijgt een compliment en ${t.pts} punten.`; Sound.correct(); }
    else return;
    w.resolved = true;
    save(); render(); sendState();
  }
  function tomatoRain(pid) {
    const box = document.querySelector('.wheelres .wav');
    if (!box) return;
    const r = box.getBoundingClientRect();
    players().filter(p => p.id !== pid).forEach((p, k) => setTimeout(() => {
      const t = document.createElement('div');
      t.className = 'tomato'; t.textContent = '🍅';
      const sx = innerWidth * (0.1 + Math.random() * 0.8), sy = innerHeight + 40;
      t.style.left = sx + 'px'; t.style.top = sy + 'px';
      document.body.appendChild(t);
      requestAnimationFrame(() => requestAnimationFrame(() => { t.style.transform = `translate(${r.left + r.width * (0.25 + Math.random() * 0.5) - sx}px, ${r.top + r.height * (0.25 + Math.random() * 0.5) - sy}px) rotate(540deg)`; }));
      setTimeout(() => {
        t.remove(); Sound.pop();
        const s = document.createElement('span');
        s.className = 'splat';
        s.style.inset = `${-20 + Math.random() * 30}% ${-20 + Math.random() * 30}%`;
        s.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="28" fill="#d62f1f"/><circle cx="20" cy="25" r="7" fill="#d62f1f"/><circle cx="82" cy="70" r="6" fill="#d62f1f"/><circle cx="75" cy="20" r="4" fill="#d62f1f"/></svg>';
        if (document.body.contains(box)) box.appendChild(s);
        setTimeout(() => s.remove(), 4500);
      }, 750);
    }, k * 350));
  }
  function pickRadTrack() {
    if (!radList.length) return 'music/vraag.mp3';
    const pool = radList.length > 1 ? radList.filter(u => u !== radLast) : radList;
    radLast = pool[Math.floor(Math.random() * pool.length)];
    return radLast;
  }
  function wheelClock() {
    const w = S.wheel, secs = Number(w?.task?.secs) || 0;
    if (S.phase !== 'wheel' || !w || w.step !== 'result' || w.resolved || !secs || w.clockEnd) return;
    w.clockEnd = Date.now() + secs * 1000;
    Sound.track(pickRadTrack());
    save(); render(); sendState();
    clearInterval(wclockI);
    wclockI = setInterval(() => {
      if (S.phase !== 'wheel' || S.wheel !== w) return stopWheelClock();
      const rem = Math.max(0, Math.ceil((w.clockEnd - Date.now()) / 1000));
      const el = $('#wclock');
      if (el) { el.querySelector('b').textContent = rem; el.classList.toggle('low', rem <= 5); const ring = $('#wring'); if (ring) ring.style.strokeDashoffset = 276.5 * (1 - rem / secs); }
      if (rem <= 5 && rem > 0 && rem !== w._lastTick) { w._lastTick = rem; Sound.click(); }
      if (rem <= 0) { stopWheelClock(); w.clockDone = true; Sound.wrong(); save(); render(); sendState(); }
    }, 200);
  }
  function stopWheelClock() { clearInterval(wclockI); wclockI = null; if (S.phase === 'wheel') Sound.stopLoop(); }
  function wheelDone() {
    stopWheelClock();
    const w = S.wheel;
    wheelT.forEach(clearTimeout); wheelT = [];
    S.wheel = null;
    S.phase = 'scoreboard';
    save(); render(); sendState();
    if (w?.prev === 'scoreboard' || w?.prev === 'reveal') Sound.track(scoreTrack());
  }
  // rad-effecten op de volgende vraag (niet bij polls)
  function applyWheelFlags(res, q) {
    if (q.type === 'poll') return;
    players().forEach(p => {
      const r = res[p.id];
      if (!r) return;
      if (p.wheelDouble) { const extra = (r.points || 0) + (r.bonus || 0); p.score += extra; p.last = (p.last || 0) + extra; r.points = (r.points || 0) + extra; r.wheel = 'dubbel'; delete p.wheelDouble; }
      if (p.wheelPenalty) { if (!r.correct && !r.author) { const pen = Math.min(p.wheelPenalty, Math.max(0, p.score)); p.score -= pen; p.last = (p.last || 0) - pen; r.penalty = pen; } delete p.wheelPenalty; }
    });
  }

  // ---------- Trailer bij de start ----------
  const trailerOn = () => localStorage.getItem('kq_trailer') !== '0';
  let trailerEl = null;
  function startTrailer() {
    S.phase = 'trailer';
    save();
    Sound.stopLoop();
    render();
    sendState();
    ha('trailer');
  }
  function renderTrailer() {
    app.innerHTML = `<main class="trailerscr"><video id="trailer" src="video/trailer.mp4" playsinline preload="auto"></video>
      <button class="btn ghost trailerskip" data-act="primary">Overslaan ›</button>
      <button class="btn big trailerplay" id="tplay" hidden>▶ Trailer starten</button></main>`;
    bindCommon();
    const el = trailerEl = $('#trailer');
    el.onended = () => { if (trailerEl === el) trailerDone(); };
    el.onerror = () => { if (trailerEl === el) trailerDone(); };
    el.addEventListener('playing', () => { const b = $('#tplay'); if (b) b.hidden = true; });
    el.play().catch(() => { const b = $('#tplay'); if (b) { b.hidden = false; b.onclick = () => { b.hidden = true; el.play(); }; } });
  }
  function trailerDone() {
    if (S.phase !== 'trailer') return;
    if (trailerEl) { try { trailerEl.pause(); } catch (e) { } trailerEl = null; }
    nextQuestion();
  }

  // ---------- Oorkondes ----------
  const dateStr = () => new Date(S.playedAt || Date.now()).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
  function startAwards() {
    if (!S.awards) return;
    S.awardOrder = ranks().map(r => r.id).reverse();
    S.awardIdx = 0;
    S.phase = 'awards';
    save(); render(); sendState();
  }
  function nextAward() {
    if (S.awardIdx < S.awardOrder.length - 1) { S.awardIdx++; save(); render(); sendState(); }
    else { S.phase = 'podium'; save(); render(); sendState(); }
  }
  async function renderAwards() {
    const id = S.awardOrder[S.awardIdx], p = S.players[id], a = S.awards[id];
    const lastOne = S.awardIdx === S.awardOrder.length - 1;
    app.innerHTML = `<main class="screen awards">
      ${topbar('<span class="brand">Oorkondes <small>De Slimste Lemmens</small></span>')}
      <div class="certwrap"><div class="certslot" id="cert"></div></div>
      <footer class="tvfoot"><span class="count">Oorkonde ${S.awardIdx + 1} van ${S.awardOrder.length}</span>
        <button class="btn big" data-act="primary">${lastOne ? 'Terug naar het podium' : 'Volgende oorkonde'}</button></footer>
    </main>`;
    bindCommon();
    if (!p || !a) return;
    const myIdx = S.awardIdx;
    const c = await KQAward.draw({ ...a, name: p.name, avatar: p.avatar, quizName: S.quizName, date: dateStr() });
    if (S.phase !== 'awards' || S.awardIdx !== myIdx) return;
    c.className = 'cert';
    $('#cert')?.appendChild(c);
    if (a.rank === 1) { Sound.fanfare(); confetti(); } else if (a.rank <= 3) Sound.reveal(); else Sound.bells();
  }

  // ---------- Hall of fame ----------
  async function saveGame() {
    if (S.saved || S.demo || !players().length || !S.awards || bots().length) return;
    S.saved = true; save();
    const r = ranks(), w = r[0];
    const row = { quiz_name: S.quizName || '', winner: w?.name || '', winner_score: w?.score || 0,
      winner_avatar: w && S.players[w.id]?.avatar || null,
      players: r.map(x => { const st = S.players[x.id]?.stats || {}; return { name: x.name, score: x.score, rank: x.rank,
        correct: st.correct || 0, maxStreak: st.maxStreak || 0, fastest: st.fastest ?? null, buzz: st.buzz || 0, title: S.awards[x.id]?.title || '' }; }) };
    const { error } = await sb.from('games').insert(row);
    if (error) console.warn('Hall of fame niet opgeslagen:', error.message);
  }
  async function openFame() {
    if ($('#fame')) return;
    const d = document.createElement('div');
    d.id = 'fame'; d.className = 'fame';
    d.innerHTML = '<p class="muted">Hall of fame laden…</p>';
    document.body.appendChild(d);
    sendRemote();
    const { data, error } = await sb.from('games').select('*').order('played_at', { ascending: false });
    if (!document.getElementById('fame')) return;
    if (error) { d.innerHTML = `<div class="famebox"><h1 class="title">Hall of fame</h1><p class="warn">Nog niet beschikbaar: voer het nieuwste stuk van setup.sql uit.</p><button class="btn" id="fclose">Sluiten</button></div>`; $('#fclose').onclick = closeFame; return; }
    const games = data || [];
    const fmt = t => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
    const all = {};
    games.forEach(g => (g.players || []).forEach(p => {
      const k = p.name.trim().toLowerCase();
      const a = all[k] || (all[k] = { name: p.name, wins: 0, podium: 0, games: 0, points: 0 });
      a.games++; a.points += p.score || 0; if (p.rank === 1) a.wins++; if (p.rank <= 3) a.podium++;
    }));
    const table = Object.values(all).sort((a, b) => b.wins - a.wins || b.podium - a.podium || b.points - a.points).slice(0, 10);
    const best = (fn, better) => { let r = null; games.forEach(g => (g.players || []).forEach(p => { const v = fn(p); if (v != null && (r == null || better(v, r.v))) r = { v, p, g }; })); return r; };
    const recs = [
      ['Hoogste score', best(p => p.score || null, (a, b) => a > b), v => v + ' punten'],
      ['Langste reeks', best(p => p.maxStreak >= 2 ? p.maxStreak : null, (a, b) => a > b), v => v + ' op rij goed'],
      ['Snelste antwoord', best(p => p.fastest ?? null, (a, b) => a < b), v => (v / 1000).toFixed(1).replace('.', ',') + ' sec'],
      ['Meeste goed in één spel', best(p => p.correct || null, (a, b) => a > b), v => v + ' vragen'],
      ['Buzzerkoning', best(p => p.buzz || null, (a, b) => a > b), v => v + '× eerste en goed']
    ].filter(x => x[1]);
    d.innerHTML = `<div class="famebox">
      <h1 class="title">Hall of fame</h1>
      ${games.length ? `<div class="famegrid">
        <section><h2>Ranglijst aller tijden</h2><ol class="fametable">${table.map(a => `<li><span>${esc(a.name)}</span><b>${a.wins} ${a.wins === 1 ? 'winst' : 'winsten'}</b><small>${a.podium}× podium · ${a.games} ${a.games === 1 ? 'spel' : 'spellen'}</small></li>`).join('')}</ol></section>
        <section><h2>Records</h2><ul class="famerecs">${recs.map(([t, r, f]) => `<li><small>${t}</small><b>${esc(f(r.v))}</b><span>${esc(r.p.name)} · ${fmt(r.g.played_at)}</span></li>`).join('')}</ul></section>
        <section><h2>Winnaars</h2><ul class="famewins">${games.slice(0, 8).map(g => `<li>${g.winner_avatar ? `<img class="av md" src="${esc(g.winner_avatar)}" alt="">` : ''}<span><b>${esc(g.winner || '?')}</b><small>${fmt(g.played_at)}${g.quiz_name ? ' · ' + esc(g.quiz_name) : ''} · ${g.winner_score} punten</small></span></li>`).join('')}</ul></section>
      </div>` : '<p class="muted">Nog geen gespeelde spellen. Na het eerste podium verschijnt hier de winnaar.</p>'}
      <button class="btn big" id="fclose">Sluiten</button></div>`;
    $('#fclose').onclick = closeFame;
  }
  function closeFame() { $('#fame')?.remove(); sendRemote(); }

  function openRemoteQr() {
    if ($('.modal')) return;
    const m = document.createElement('div');
    m.className = 'modal';
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="card"><h2>Afstandsbediening</h2><div class="rqr big">${qrSvg(remoteUrl())}</div>
      <p class="muted small">Scan met je eigen telefoon. Laat de spelers niet meekijken: je ziet daar de goede antwoorden.</p>
      <button class="btn ghost" data-m="cancel">Sluiten</button></div>`;
    document.body.appendChild(m);
    const close = () => m.remove();
    m.onclick = e => { if (e.target === m || e.target.dataset.m) close(); };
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
    clearInterval(tick); clearTimeout(introT); clearTimeout(videoT); clearInterval(videoPoll);
    cancelAnimationFrame(pixRaf);
    Sound.stopClock();
    if (mediaEl) { try { mediaEl.pause(); } catch (e) { } mediaEl = null; }
    if (trailerEl) { try { trailerEl.pause(); } catch (e) { } trailerEl = null; }
    wheelT.forEach(clearTimeout); wheelT = [];
    if (yt.player) { try { yt.player.pauseVideo(); yt.player.mute(); } catch (e) { } }
    yt.mode = 'idle'; yt.id = null;
    hideDock();
    document.body.classList.remove('playing');
    document.body.classList.remove('hurry');
  }

  function newGame() {
    botT.forEach(clearTimeout); botT = [];
    stopRunning();
    clearInterval(tick); clearTimeout(introT);
    Sound.stopLoop();
    if (ch) { send('state', { phase: 'ended', players: [] }); sb.removeChannel(ch); ch = null; }
    S = blank(); save(); showPause(); render();
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#fame')) return closeFame();
    if (e.target.matches('input, textarea, select') || $('.modal') || $('#fame')) return;
    if (isBuzz() && S.buzz.turn && (e.key === 'g' || e.key === 'f')) return judge(e.key === 'g');
    if (e.key === 'p') return togglePause();
    if (S.phase === 'wheel' && (e.key === 'g' || e.key === 'f')) return wheelJudge(e.key === 'g');
    if (e.target.matches('button, a, summary')) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); primary(); }
  });

  connectRemote();
  render();
})();
