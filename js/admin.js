// Beheerpagina: vragen en foto's
(() => {
  const { sb, cfg, SHAPES, shapeSvg, esc, normQuestion, TYPE_LABELS, DEMO, uid, $, $$ } = KQ;
  const app = $('#app');
  let list = [], editing = null, busy = false, music = {}, games = null, lobbyList = [], radList = [];
  // meerdere quizzen (tabel "quizzes"); zonder die tabel werkt alles zoals vroeger met één lijst
  let quizzes = [], multi = false, quizId = localStorage.getItem('kq_admin_quiz') || null;
  const withQuiz = row => multi && quizId ? { ...row, quiz_id: quizId } : row;
  const quizName = () => (quizzes.find(x => x.id === quizId) || {}).name || 'Kerstquiz';
  const SLOTS = [['lobby', 'Lobby, los nummer (zonder afspeellijst)'], ['vraag', 'Tijdens een vraag'], ['rad', 'Rad van fortuin, los nummer (aftellen)'], ['podium', 'Podium (eindstand)']];

  const blankQ = () => ({ type: 'quiz', text: '', round: '', image_url: null, answers: ['', '', '', ''], correct: [0],
    slider_min: 0, slider_max: 100, slider_step: 1, margin: 0, time_limit: 20, points: 'standard',
    video_url: '', video_start: null, video_end: null });
  // "1:23" of "83" -> 83 seconden
  const toSec = v => { v = String(v ?? '').trim(); if (!v) return null; const p = v.split(':').map(Number); if (p.some(isNaN)) return null; return p.reduce((a, b) => a * 60 + b, 0); };
  const fmtSec = n => n == null || n === '' ? '' : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const ytId = url => { const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null; };

  async function start() {
    const { data } = await sb.auth.getSession();
    if (data.session) loadList(); else renderLogin();
  }

  function renderLogin(msg = '') {
    app.innerHTML = `<main class="admin narrow">
      <h1 class="title">Vragen beheren</h1>
      <form id="lf" class="card">
        <p class="muted">Log in met het beheerdersaccount dat je in Supabase hebt aangemaakt.</p>
        <label>E-mail<input id="em" type="email" autocomplete="username" required></label>
        <label>Wachtwoord<input id="pw" type="password" autocomplete="current-password" required></label>
        <button class="btn big" type="submit">Inloggen</button>
        ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
      </form>
      <a class="link" href="index.html">Terug</a>
    </main>`;
    $('#lf').onsubmit = async e => {
      e.preventDefault();
      const { error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
      if (error) renderLogin('Inloggen mislukt: ' + error.message); else loadList();
    };
  }

  async function loadList() {
    const qz = await sb.from('quizzes').select('*').order('created_at');
    multi = !qz.error;
    quizzes = qz.data || [];
    if (multi && !quizzes.length) {
      const ins = await sb.from('quizzes').insert({ name: 'Kerstquiz 2026' }).select();
      if (!ins.error) quizzes = ins.data;
    }
    if (multi && quizzes.length && !quizzes.find(x => x.id === quizId)) quizId = quizzes[0].id;
    if (quizId) localStorage.setItem('kq_admin_quiz', quizId);
    let qb = sb.from('questions').select('*');
    if (multi && quizId) qb = qb.eq('quiz_id', quizId);
    const { data, error } = await qb.order('position').order('created_at');
    if (error) { app.innerHTML = `<main class="admin"><p class="warn">Fout bij laden: ${esc(error.message)}. Heb je setup.sql uitgevoerd?</p></main>`; return; }
    list = data;
    editing = null;
    music = {};
    const gm = await sb.from('games').select('id,played_at,quiz_name,winner,winner_score,players').order('played_at', { ascending: false });
    games = gm.error ? null : (gm.data || []);
    const m = await sb.storage.from(cfg.bucket).list('muziek');
    (m.data || []).forEach(f => { if (f.id) music[f.name] = f.updated_at || ''; });
    const ll = await sb.storage.from(cfg.bucket).list('muziek/lobbylijst', { limit: 100, sortBy: { column: 'name', order: 'asc' } });
    lobbyList = (ll.data || []).filter(f => f.id);
    const rl = await sb.storage.from(cfg.bucket).list('muziek/radlijst', { limit: 100, sortBy: { column: 'name', order: 'asc' } });
    radList = (rl.data || []).filter(f => f.id);
    renderList();
  }

  function renderList(msg = '') {
    app.innerHTML = `<main class="admin">
      <section class="card quizbar">
        ${multi ? `<label>Quiz<select id="qsel">${quizzes.map(z => `<option value="${esc(z.id)}" ${z.id === quizId ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select></label>
        <div class="row wrap">
          <button class="btn ghost sm" id="qnew">Nieuwe quiz</button>
          <button class="btn ghost sm" id="qren">Naam wijzigen</button>
          <button class="btn ghost sm" id="qcopy">Kopiëren</button>
          <button class="btn ghost sm danger" id="qdel">Quiz verwijderen</button>
        </div>` : '<p class="muted small">Wil je meerdere quizzen opslaan? Voer dan het laatste stuk van <b>setup.sql</b> uit in Supabase.</p>'}
      </section>
      <header class="abar"><h1 class="title">${multi ? esc(quizName()) : 'Vragen'} (${list.length})</h1>
        <div class="row wrap">
          <button class="btn" id="new">Nieuwe vraag</button>
          <button class="btn" id="wiz">Import-wizard</button>
          <button class="btn" id="packs">Vragenpakketten</button>
          ${list.length ? '' : '<button class="btn ghost" id="demo">Voorbeeldvragen toevoegen</button>'}
          <button class="btn ghost" id="exp">Exporteren</button>
          <label class="btn ghost filebtn">Importeren<input id="imp" type="file" accept="application/json" hidden></label>
          <a class="btn ghost" href="host.html">Naar tv-scherm</a>
          ${list.length ? '<button class="btn ghost danger" id="delall">Hele quiz wissen</button>' : ''}
          <button class="btn ghost" id="out">Uitloggen</button>
        </div></header>
      ${msg ? `<p class="note">${esc(msg)}</p>` : ''}
      <ol class="qlist">${list.map((q, i) => `<li class="card qrow">
        <div class="qinfo">
          <span class="muted small">${i + 1}. ${esc(TYPE_LABELS[q.type] || q.type)}${q.round ? ' · ' + esc(q.round) : ''} · ${q.time_limit}s${q.points === 'double' ? ' · dubbel' : q.points === 'none' ? ' · geen punten' : ''}${q.image_url ? ' · foto' : ''}${q.video_url ? ' · YouTube' : ''}${q.media_type === 'audio' ? ' · muziek' : q.media_type === 'video' ? ' · filmpje' : ''}</span>
          <span>${esc(q.text)}</span>
        </div>
        <div class="row">
          <button class="icon" data-up="${i}" aria-label="Omhoog" ${i ? '' : 'disabled'}>↑</button>
          <button class="icon" data-down="${i}" aria-label="Omlaag" ${i < list.length - 1 ? '' : 'disabled'}>↓</button>
          <button class="btn ghost sm" data-edit="${i}">Bewerken</button>
          <button class="btn ghost sm danger" data-del="${i}">Verwijderen</button>
        </div></li>`).join('')}</ol>
      <section class="card">
        <h2>Muziek (optioneel)</h2>
        <p class="muted small">Upload een mp3 of m4a. Zonder upload speelt de standaardmuziek. Gratis muziek vind je bijvoorbeeld op pixabay.com/music.</p>
        ${playlistRow('lobbylijst', 'Lobby-afspeellijst', lobbyList, music.lobby)}
        ${playlistRow('radlijst', 'Rad van fortuin: afspeellijst aftellen', radList, music.rad)}
        ${SLOTS.map(([k, label]) => `<div class="musrow">
          <span class="muslabel">${label}<small class="muted">${music[k] !== undefined ? 'eigen upload' : 'standaard'}</small></span>
          ${music[k] !== undefined ? `<audio controls preload="none" src="${esc(sb.storage.from(cfg.bucket).getPublicUrl('muziek/' + k).data.publicUrl + '?v=' + encodeURIComponent(music[k]))}"></audio>
            <button class="btn ghost sm danger" data-mdel="${k}">Verwijderen</button>` : ''}
          <label class="btn ghost sm filebtn">${music[k] !== undefined ? 'Vervangen' : 'Uploaden'}<input type="file" accept="audio/*" data-mup="${k}" hidden></label>
        </div>`).join('')}
        <p id="musstat" class="muted small"></p>
      </section>
      <section class="card">
        <h2>🎡 Rad van fortuin</h2>
        <p class="muted small">Het rad draai je tijdens het spel bij het antwoord of de tussenstand. Hier bepaal je welke opdrachten erop staan.</p>
        <button class="btn ghost" id="wheeledit">Opdrachten bewerken</button>
      </section>
      <section class="card">
        <h2>🎙️ Quizmaster-uitspraken</h2>
        <p class="muted small">Neem je eigen kreten op, met galm of echo. Tijdens het spel staan ze als knoppen onder 🎙️ Stem op je afstandsbediening.</p>
        <button class="btn ghost" id="stemedit">Uitspraken opnemen</button>
      </section>
      <section class="card">
        <h2>Hall of fame</h2>
        ${games == null ? '<p class="muted small">Voer het laatste stuk van <b>setup.sql</b> uit om gespeelde spellen te bewaren.</p>'
          : games.length ? `<p class="muted small">Elk spel dat tot het podium komt, wordt hier bewaard. Proefspelletjes kun je weghalen.</p>
            <ul class="gamelist">${games.map(g => `<li><span><b>${esc(g.winner || '?')}</b> won met ${g.winner_score} punten<small class="muted"> · ${new Date(g.played_at).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' })}${g.quiz_name ? ' · ' + esc(g.quiz_name) : ''} · ${(g.players || []).length} spelers</small></span>
              <button class="btn ghost sm danger" data-gdel="${esc(g.id)}">Verwijderen</button></li>`).join('')}</ul>`
          : '<p class="muted small">Nog geen gespeelde spellen.</p>'}
      </section>
      ${list.length ? '' : '<p class="muted">Nog geen vragen. Zolang de lijst leeg is, speelt het tv-scherm met voorbeeldvragen.</p>'}
    </main>`;
    $('#new').onclick = () => { editing = blankQ(); renderForm(); };
    if (multi) {
      $('#qsel').onchange = e => { quizId = e.target.value; localStorage.setItem('kq_admin_quiz', quizId); loadList(); };
      $('#qnew').onclick = async () => {
        const name = (prompt('Naam van de nieuwe quiz:', 'Nieuwe quiz') || '').trim().slice(0, 60);
        if (!name) return;
        const { data, error } = await sb.from('quizzes').insert({ name }).select();
        if (error) return renderList('Aanmaken mislukt: ' + error.message);
        quizId = data[0].id; loadList();
      };
      $('#qren').onclick = async () => {
        const name = (prompt('Nieuwe naam:', quizName()) || '').trim().slice(0, 60);
        if (!name) return;
        const { error } = await sb.from('quizzes').update({ name }).eq('id', quizId);
        if (error) return renderList('Hernoemen mislukt: ' + error.message);
        loadList();
      };
      $('#qcopy').onclick = async () => {
        const name = (prompt('Naam van de kopie:', quizName() + ' (kopie)') || '').trim().slice(0, 60);
        if (!name) return;
        const { data, error } = await sb.from('quizzes').insert({ name }).select();
        if (error) return renderList('Kopiëren mislukt: ' + error.message);
        const nid = data[0].id;
        if (list.length) {
          const rows = list.map((q, i) => ({ ...toRow(normQuestion(q)), position: i, quiz_id: nid }));
          const r = await sb.from('questions').insert(rows);
          if (r.error) return renderList('Vragen kopiëren mislukt: ' + r.error.message);
        }
        quizId = nid; loadList();
      };
      $('#qdel').onclick = async () => {
        if (!confirm(`Quiz "${quizName()}" met ${list.length} vragen verwijderen?\n\nDit kan niet ongedaan worden gemaakt.`)) return;
        const { error } = await sb.from('quizzes').delete().eq('id', quizId);
        if (error) return renderList('Verwijderen mislukt: ' + error.message);
        quizId = null; localStorage.removeItem('kq_admin_quiz'); loadList();
      };
    }
    $('#packs').onclick = () => renderPacks();
    $('#delall') && ($('#delall').onclick = () => renderDeleteAll());
    $('#wiz').onclick = () => KQWizard.open(app, {
      startPos: list.length ? Math.max(...list.map(x => x.position || 0)) + 1 : 0, quizId: multi ? quizId : null,
      onDone: () => loadList(), onCancel: () => renderList()
    });
    $('#demo') && ($('#demo').onclick = () => insertMany(DEMO));
    $('#exp').onclick = exportJson;
    $('#imp').onchange = importJson;
    $('#out').onclick = async () => { await sb.auth.signOut(); renderLogin(); };
    $$('[data-edit]').forEach(b => b.onclick = () => { editing = JSON.parse(JSON.stringify(normQuestion(list[b.dataset.edit]))); renderForm(); });
    $$('[data-del]').forEach(b => b.onclick = () => del(list[b.dataset.del]));
    $$('[data-up]').forEach(b => b.onclick = () => move(Number(b.dataset.up), -1));
    $$('[data-mup]').forEach(i => i.onchange = () => uploadMusic(i.dataset.mup, i.files[0]));
    $$('[data-mdel]').forEach(b => b.onclick = () => removeMusic(b.dataset.mdel));
    $$('[data-lladd]').forEach(i => i.onchange = e => addLobbyTracks([...e.target.files], i.dataset.lladd));
    $$('[data-lldel]').forEach(b => b.onclick = async () => {
      if (!confirm('Dit nummer uit de afspeellijst verwijderen?')) return;
      const { error } = await sb.storage.from(cfg.bucket).remove(['muziek/' + b.dataset.lldir + '/' + b.dataset.lldel]);
      if (error) { $('#musstat').textContent = 'Verwijderen mislukt: ' + error.message; return; }
      loadList();
    });
    $$('[data-down]').forEach(b => b.onclick = () => move(Number(b.dataset.down), 1));
    $('#wheeledit').onclick = () => renderWheelEditor();
    $('#stemedit').onclick = () => renderStem();
    $$('[data-gdel]').forEach(b => b.onclick = async () => {
      if (!confirm('Dit spel uit de hall of fame verwijderen?')) return;
      const { error } = await sb.from('games').delete().eq('id', b.dataset.gdel);
      if (error) return renderList('Verwijderen mislukt: ' + error.message);
      loadList();
    });
  }

  // ---------- Formulier ----------
  function renderForm(err = '') {
    const q = editing;
    let specific = '';
    if (q.type === 'quiz') {
      const ans = [...(q.answers || []), '', '', '', ''].slice(0, 4);
      specific = `<fieldset><legend>Antwoorden (vink de goede aan, minimaal 2 invullen)</legend>
        ${ans.map((a, i) => `<div class="ansrow">
          <span class="shape" style="background:${SHAPES[i].color}">${shapeSvg(i, 22)}</span>
          <input name="a${i}" maxlength="60" value="${esc(a)}" placeholder="Antwoord ${i + 1}${i > 1 ? ' (optioneel)' : ''}" aria-label="Antwoord ${i + 1}">
          <label class="chk"><input type="checkbox" name="c${i}" ${q.correct.map(Number).includes(i) ? 'checked' : ''}> Goed</label>
        </div>`).join('')}</fieldset>`;
    } else if (q.type === 'poll') {
      const own = q.effect !== 'players';
      const ans = [...(q.answers || []), '', '', '', ''].slice(0, 4);
      specific = `<fieldset><legend>Waarop wordt gestemd?</legend>
        <label class="chk"><input type="radio" name="pollkind" value="players" ${own ? '' : 'checked'}> Op een van de spelers (bijv. "Wie is de grootste snoeper?")</label>
        <label class="chk"><input type="radio" name="pollkind" value="own" ${own ? 'checked' : ''}> Eigen keuzes</label>
        ${own ? ans.map((a, i) => `<div class="ansrow"><span class="shape" style="background:${SHAPES[i].color}">${shapeSvg(i, 22)}</span>
          <input name="a${i}" maxlength="60" value="${esc(a)}" placeholder="Keuze ${i + 1}${i > 1 ? ' (optioneel)' : ''}" aria-label="Keuze ${i + 1}"></div>`).join('') : ''}
        <p class="muted small">Geen goed of fout en geen punten: de uitslag verschijnt als grafiek.</p></fieldset>`;
    } else if (q.type === 'whosaid') {
      specific = `<fieldset><legend>Hoe werkt dit?</legend>
        <p class="muted small">De vraag hierboven (bijv. "Wat is je lievelingskerstfilm?") krijgt iedereen in de lobby stiekem op de telefoon. Tijdens de quiz verschijnt één antwoord op de tv en raden de anderen van wie het is. Wie het antwoord gaf, krijgt 100 punten per speler die zich laat foppen. Zet dezelfde vraag meerdere keren in de quiz voor meer rondes met andere antwoorden.</p></fieldset>`;
    } else if (q.type === 'draw') {
      specific = `<fieldset><legend>Wat moet er getekend worden?</legend>
        <textarea name="drawacc" rows="3" placeholder="Sneeuwpop&#10;Sneeuwman">${esc((q.correct || []).join('\n'))}</textarea>
        <p class="muted small">De eerste regel is het woord dat de tekenaar op zijn telefoon ziet. Andere goede antwoorden zet je eronder. Een willekeurige speler tekent (iedereen komt om de beurt), de rest typt wat het is. Raden: tot 1000 punten (sneller = meer). Tekenaar: 250 punten per speler die het raadt.</p></fieldset>`;
    } else if (q.type === 'selfie') {
      specific = `<fieldset><legend>Hoe werkt dit?</legend>
        <p class="muted small">De vraag hierboven is de opdracht, bijvoorbeeld "Trek je beste kerstgezicht". Iedereen maakt een foto met zijn telefoon. Daarna verschijnen de foto's genummerd op de tv en stemt iedereen op de leukste (niet op de eigen). 250 punten per stem. De tijd is voor het fotograferen; stemmen duurt 30 seconden. De foto's worden nergens online opgeslagen.</p></fieldset>`;
    } else if (q.type === 'list') {
      specific = `<fieldset><legend>Goede antwoorden (één per regel)</legend>
        <textarea name="listacc" rows="8" placeholder="Rudolf / Rudolph&#10;Dasher&#10;Dancer / Danser">${esc((q.correct || []).join('\n'))}</textarea>
        <p class="muted small">Zet andere schrijfwijzen achter een <b>/</b> op dezelfde regel. Hoofdletters, accenten en één tikfout maken niet uit. Elk goed antwoord is 200 punten waard.</p></fieldset>`;
    } else if (q.type === 'buzzer') {
      specific = `<fieldset><legend>Goede antwoord</legend>
        <input name="buzans" maxlength="80" value="${esc(q.correct[0] ?? '')}" placeholder="Bijv. Jingle Bells">
        <p class="muted small">Wie het eerst drukt, zegt het antwoord hardop. Jij ziet het goede antwoord op je afstandsbediening en keurt goed of fout. De tijd is hoe lang er gedrukt mag worden.</p></fieldset>`;
    } else if (q.type === 'truefalse') {
      const c = Number(q.correct[0] ?? 0);
      specific = `<fieldset><legend>Wat is goed?</legend>
        <label class="chk"><input type="radio" name="tf" value="0" ${c === 0 ? 'checked' : ''}> Waar</label>
        <label class="chk"><input type="radio" name="tf" value="1" ${c === 1 ? 'checked' : ''}> Niet waar</label></fieldset>`;
    } else if (q.type === 'slider') {
      specific = `<fieldset><legend>Getal</legend><div class="grid3">
        <label>Minimum<input name="smin" type="number" value="${q.slider_min}"></label>
        <label>Maximum<input name="smax" type="number" value="${q.slider_max}"></label>
        <label>Stapgrootte<input name="sstep" type="number" min="0.01" step="any" value="${q.slider_step}"></label>
        <label>Goede antwoord<input name="scor" type="number" step="any" value="${q.correct[0] ?? ''}"></label>
        <label>Marge (±)<input name="smar" type="number" min="0" step="any" value="${q.margin || 0}"></label>
      </div><p class="muted small">Binnen de marge telt het als goed; hoe dichterbij, hoe meer punten.</p></fieldset>`;
    } else {
      specific = `<fieldset><legend>Goede antwoorden (één per regel)</legend>
        <textarea name="acc" rows="3" placeholder="Rudolf&#10;Rudolph">${esc((q.correct || []).join('\n'))}</textarea>
        <p class="muted small">Hoofdletters, accenten en één tikfout maken niet uit.</p></fieldset>`;
    }
    app.innerHTML = `<main class="admin narrow">
      <form id="qf" class="card">
        <h2>${q.id ? 'Vraag bewerken' : 'Nieuwe vraag'}</h2>
        <label>Soort vraag<select name="type">${Object.entries(TYPE_LABELS).map(([k, v]) => `<option value="${k}" ${q.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Vraag<textarea name="text" rows="2" maxlength="200" required>${esc(q.text)}</textarea></label>
        <label>Ronde (optioneel)<input name="round" maxlength="40" value="${esc(q.round || '')}" placeholder="Bijv. Babyfoto's"></label>
        <div class="imgbox">
          ${q.image_url ? `<img src="${esc(q.image_url)}" alt="Foto bij de vraag"><button type="button" class="btn ghost sm" id="rmimg">Foto weghalen</button>`
            : `<label class="btn ghost filebtn">Foto toevoegen<input id="img" type="file" accept="image/*" hidden></label>`}
          <span id="imgstat" class="muted small"></span>
        </div>
        ${q.image_url && q.type !== 'poll' ? `<label class="chk"><input type="checkbox" name="pixel" ${q.effect === 'pixel' ? 'checked' : ''}> Wazige foto: begint gepixeld en wordt langzaam scherp</label>` : ''}
        ${q.media_url ? `<fieldset><legend>Eigen ${q.media_type === 'video' ? 'filmpje' : 'muziek'}</legend>
          ${q.media_type === 'video' ? `<video src="${esc(q.media_url)}" controls preload="metadata" style="max-width:100%;border-radius:12px"></video>` : `<audio src="${esc(q.media_url)}" controls preload="none"></audio>`}
          <p class="muted small">Het fragment loopt van de begin- tot de eindtijd hieronder.</p>
          <button type="button" class="btn ghost sm danger" id="rmmedia">Bestand loskoppelen</button></fieldset>` : ''}
        <fieldset><legend>${q.media_url ? 'Fragment' : 'YouTube-fragment (optioneel)'}</legend>
          <label>Link<input name="video" value="${esc(q.video_url || '')}" placeholder="https://www.youtube.com/watch?v=…"></label>
          <div class="grid3">
            <label>Begin (m:ss)<input name="vstart" value="${esc(fmtSec(q.video_start))}" placeholder="0:00" inputmode="numeric"></label>
            <label>Einde (m:ss)<input name="vend" value="${esc(fmtSec(q.video_end))}" placeholder="bijv. 0:45" inputmode="numeric"></label>
          </div>
          ${q.media_url ? '' : `<label class="chk"><input type="checkbox" name="audioonly" ${q.media_type === 'audio' ? 'checked' : ''}> Alleen geluid (beeld afdekken, handig bij "wie zingt dit?")</label>`}
          <p class="muted small">Het fragment speelt eerst op de tv, daarna verschijnt de vraag. Laat einde leeg om tot het eind te spelen.</p>
        </fieldset>
        ${specific}
        <div class="grid3">
          <label>Tijd<select name="time">${[5, 10, 15, 20, 30, 45, 60, 90, 120].map(t => `<option value="${t}" ${Number(q.time_limit) === t ? 'selected' : ''}>${t} seconden</option>`).join('')}</select></label>
          <label>Punten<select name="points">
            <option value="standard" ${q.points === 'standard' ? 'selected' : ''}>Normaal</option>
            <option value="double" ${q.points === 'double' ? 'selected' : ''}>Dubbele punten</option>
            <option value="none" ${q.points === 'none' ? 'selected' : ''}>Geen punten (oefenvraag)</option></select></label>
        </div>
        ${err ? `<p class="warn">${esc(err)}</p>` : ''}
        <div class="row"><button class="btn big" type="submit">Opslaan</button><button class="btn ghost" type="button" id="cancel">Annuleren</button></div>
      </form></main>`;
    const f = $('#qf');
    f.type.onchange = () => {
      readForm();
      const t = f.type.value;
      editing.type = t;
      if (t === 'quiz') { editing.answers = ['', '', '', '']; editing.correct = [0]; }
      if (t === 'truefalse') { editing.answers = ['Waar', 'Niet waar']; editing.correct = [0]; }
      if (t === 'slider') { editing.correct = []; }
      if (t === 'type') { editing.correct = []; }
      if (t === 'buzzer') { editing.answers = []; editing.correct = []; editing.time_limit = 30; }
      if (t === 'list') { editing.answers = []; editing.correct = []; editing.time_limit = 60; }
      if (t === 'whosaid') { editing.answers = []; editing.correct = []; editing.time_limit = 20; }
      if (t === 'draw') { editing.answers = []; editing.correct = []; editing.time_limit = 90; if (!editing.text) editing.text = 'Wat wordt er getekend?'; }
      if (t === 'selfie') { editing.answers = []; editing.correct = []; editing.time_limit = 60; }
      if (t === 'poll') { editing.answers = []; editing.correct = []; editing.effect = 'players'; editing.points = 'none'; }
      renderForm();
    };
    f.onsubmit = e => { e.preventDefault(); saveQ(); };
    $$('input[name=pollkind]', f).forEach(r => r.onchange = () => { readForm(); editing.effect = r.value === 'players' ? 'players' : 'own'; if (r.value === 'own' && !editing.answers.length) editing.answers = ['', '']; renderForm(); });
    $('#cancel').onclick = () => { editing = null; renderList(); };
    $('#rmmedia') && ($('#rmmedia').onclick = () => { readForm(); editing.media_url = null; editing.media_type = null; renderForm(); });
    $('#rmimg') && ($('#rmimg').onclick = () => { readForm(); editing.image_url = null; renderForm(); });
    $('#img') && ($('#img').onchange = e => uploadImage(e.target.files[0]));
  }

  function readForm() {
    const f = $('#qf');
    if (!f) return;
    const q = editing;
    q.text = f.text.value.trim();
    q.round = f.round.value.trim();
    q.time_limit = Number(f.time.value);
    q.points = f.points.value;
    q.video_url = f.video.value.trim();
    if (!q.media_url) q.media_type = q.video_url && f.audioonly?.checked ? 'audio' : null;
    q.video_start = toSec(f.vstart.value);
    q.video_end = toSec(f.vend.value);
    // tijd uit de link (&t=83 of ?t=1m23s) als begin gebruiken
    if (q.video_start == null) { const t = q.video_url.match(/[?&](?:t|start)=(\d+)m?(\d+)?s?/); if (t) q.video_start = t[2] ? Number(t[1]) * 60 + Number(t[2]) : Number(t[1]); }
    if (q.type !== 'poll') q.effect = f.pixel?.checked && q.image_url ? 'pixel' : null;
    if (q.type === 'poll') {
      const kind = (f.querySelector('input[name=pollkind]:checked') || {}).value || 'players';
      q.effect = kind === 'players' ? 'players' : null;
      q.correct = [];
      if (kind === 'own' && f.a0) q.answers = [0, 1, 2, 3].map(i => f['a' + i].value.trim()).filter(Boolean);
      else if (kind === 'players') q.answers = [];
    } else if (q.type === 'quiz') {
      const raw = [0, 1, 2, 3].map(i => ({ a: f['a' + i].value.trim(), c: f['c' + i].checked }));
      const kept = raw.filter(x => x.a);
      q.answers = kept.map(x => x.a);
      q.correct = kept.map((x, i) => x.c ? i : -1).filter(i => i >= 0);
      q._raw = raw;
    } else if (q.type === 'whosaid' || q.type === 'selfie') {
      q.answers = []; q.correct = [];
    } else if (q.type === 'draw') {
      q.answers = []; q.correct = f.drawacc.value.split('\n').map(x => x.trim()).filter(Boolean);
    } else if (q.type === 'list') {
      q.answers = []; q.correct = f.listacc.value.split('\n').map(x => x.trim()).filter(Boolean);
    } else if (q.type === 'buzzer') {
      const v = f.buzans.value.trim();
      q.answers = []; q.correct = v ? [v] : [];
    } else if (q.type === 'truefalse') {
      delete q._raw;
      q.answers = ['Waar', 'Niet waar'];
      q.correct = [Number((f.querySelector('input[name=tf]:checked') || {}).value || 0)];
    } else if (q.type === 'slider') {
      q.slider_min = Number(f.smin.value);
      q.slider_max = Number(f.smax.value);
      q.slider_step = Number(f.sstep.value) || 1;
      q.margin = Number(f.smar.value) || 0;
      q.correct = f.scor.value === '' ? [] : [Number(f.scor.value)];
    } else {
      q.correct = f.acc.value.split('\n').map(s => s.trim()).filter(Boolean);
    }
  }

  function validate(q) {
    if (!q.text) return 'Vul de vraag in.';
    if (q.video_url && !ytId(q.video_url)) return 'Dit is geen geldige YouTube-link.';
    if (q.video_url && q.media_url) return 'Kies óf een YouTube-link óf een eigen bestand, niet allebei.';
    if (q.video_end != null && q.video_start != null && q.video_end <= q.video_start) return 'Het einde van het fragment moet na het begin liggen.';
    if (q.type === 'quiz') {
      if (q.answers.length < 2) return 'Vul minimaal 2 antwoorden in.';
      if (!q.correct.length) return 'Vink minimaal één goed antwoord aan.';
    }
    if (q.type === 'slider') {
      if (!(q.slider_max > q.slider_min)) return 'Maximum moet groter zijn dan minimum.';
      if (!q.correct.length) return 'Vul het goede antwoord in.';
      if (q.correct[0] < q.slider_min || q.correct[0] > q.slider_max) return 'Het goede antwoord moet tussen minimum en maximum liggen.';
    }
    if (q.type === 'buzzer' && !q.correct.length) return 'Vul het goede antwoord in.';
    if (q.type === 'list' && q.correct.length < 2) return 'Vul minimaal 2 goede antwoorden in.';
    if (q.type === 'draw' && !q.correct.length) return 'Vul in wat er getekend moet worden.';
    if (q.type === 'type' && !q.correct.length) return 'Vul minimaal één goed antwoord in.';
    if (q.type === 'poll' && q.effect !== 'players' && q.answers.length < 2) return 'Vul minimaal 2 keuzes in.';
    return '';
  }

  function toRow(q) {
    return { type: q.type, text: q.text, round: q.round || '', image_url: q.image_url || null,
      answers: q.type === 'quiz' || q.type === 'truefalse' || (q.type === 'poll' && q.effect !== 'players') ? q.answers : [], correct: q.type === 'poll' ? [] : q.correct,
      effect: q.effect === 'pixel' || q.effect === 'players' ? q.effect : null,
      slider_min: q.type === 'slider' ? q.slider_min : null, slider_max: q.type === 'slider' ? q.slider_max : null,
      slider_step: q.type === 'slider' ? q.slider_step : null, margin: q.type === 'slider' ? q.margin : 0,
      time_limit: q.time_limit, points: q.points,
      video_url: q.video_url || null, video_start: q.video_start ?? null, video_end: q.video_end ?? null,
      media_url: q.media_url || null, media_type: (q.media_url || q.video_url) ? (q.media_type || null) : null };
  }

  async function saveQ() {
    if (busy) return;
    readForm();
    const q = editing;
    if (q.type === 'quiz' && q._raw) {
      // aangevinkt maar leeg antwoord: waarschuwen
      if (q._raw.some(x => x.c && !x.a)) return renderForm('Een aangevinkt antwoord is leeg.');
    }
    const err = validate(q);
    if (err) return renderForm(err);
    busy = true;
    const row = toRow(q);
    let res;
    if (q.id) res = await sb.from('questions').update(row).eq('id', q.id);
    else res = await sb.from('questions').insert({ ...withQuiz(row), position: list.length ? Math.max(...list.map(x => x.position || 0)) + 1 : 0 });
    busy = false;
    if (res.error) return renderForm('Opslaan mislukt: ' + res.error.message);
    await loadList();
  }

  async function del(q) {
    if (!confirm('Deze vraag verwijderen?\n\n' + q.text)) return;
    const { error } = await sb.from('questions').delete().eq('id', q.id);
    if (error) return renderList('Verwijderen mislukt: ' + error.message);
    loadList();
  }

  async function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    renderList();
    const updates = list.map((q, k) => q.position !== k ? sb.from('questions').update({ position: k }).eq('id', q.id) : null).filter(Boolean);
    list.forEach((q, k) => q.position = k);
    const results = await Promise.all(updates);
    const bad = results.find(r => r.error);
    if (bad) renderList('Volgorde opslaan mislukt: ' + bad.error.message);
  }

  async function insertMany(items) {
    const base = list.length ? Math.max(...list.map(x => x.position || 0)) + 1 : 0;
    const rows = items.map((q, i) => ({ ...withQuiz(toRow(normQuestion(q))), position: base + i }));
    const { error } = await sb.from('questions').insert(rows);
    if (error) return renderList('Toevoegen mislukt: ' + error.message);
    loadList();
  }

  function exportJson() {
    const data = list.map(q => { const r = toRow(normQuestion(q)); return r; });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (multi ? quizName() : 'kerstquiz-vragen').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importJson(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error('Geen lijst met vragen');
      await insertMany(data);
    } catch (err) { renderList('Importeren mislukt: ' + err.message); }
  }

  async function uploadMusic(slot, file) {
    if (!file) return;
    const stat = $('#musstat');
    if (file.size > 45 * 1024 * 1024) { stat.textContent = 'Bestand is te groot (max. 45 MB).'; return; }
    stat.textContent = 'Uploaden… (' + Math.round(file.size / 1024 / 1024 * 10) / 10 + ' MB)';
    const path = 'muziek/' + slot;
    if (music[slot] !== undefined) await sb.storage.from(cfg.bucket).remove([path]);
    const { error } = await sb.storage.from(cfg.bucket).upload(path, file, { contentType: file.type || 'audio/mpeg', cacheControl: '60', upsert: true });
    if (error) { stat.textContent = 'Uploaden mislukt: ' + error.message; return; }
    loadList();
  }
  function playlistRow(dir, label, arr, single) {
    return `<div class="musrow lobbylist">
          <span class="muslabel">${label}<small class="muted">${arr.length ? `${arr.length + (single !== undefined ? 1 : 0)} eigen nummers, in willekeurige volgorde` : 'nog leeg: dan speelt het losse nummer hieronder'}</small></span>
          <label class="btn ghost sm filebtn">Nummers toevoegen<input type="file" accept="audio/*" multiple data-lladd="${dir}" hidden></label>
          ${arr.length ? `<ul class="lltracks">${arr.map(f => `<li><span>${esc(f.name.replace(/^\d+-/, ''))}</span>
            <audio controls preload="none" src="${esc(sb.storage.from(cfg.bucket).getPublicUrl('muziek/' + dir + '/' + f.name).data.publicUrl)}"></audio>
            <button class="btn ghost sm danger" data-lldir="${dir}" data-lldel="${esc(f.name)}">Verwijderen</button></li>`).join('')}</ul>` : ''}
        </div>`;
  }
  async function addLobbyTracks(files, dir = 'lobbylijst') {
    const stat = $('#musstat');
    let n = 0;
    for (const file of files) {
      if (file.size > 45 * 1024 * 1024) { stat.textContent = `${file.name} is te groot (max. 45 MB), overgeslagen.`; continue; }
      n++;
      stat.textContent = `Uploaden ${n} van ${files.length}: ${file.name}…`;
      const safe = file.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(-80) || 'nummer.mp3';
      const { error } = await sb.storage.from(cfg.bucket).upload(`muziek/${dir}/${Date.now()}-${safe}`, file, { contentType: file.type || 'audio/mpeg', cacheControl: '3600' });
      if (error) { stat.textContent = `Uploaden van ${file.name} mislukt: ${error.message}`; return; }
    }
    loadList();
  }
  async function removeMusic(slot) {
    if (!confirm('Eigen muziek verwijderen? Dan speelt weer de standaardmuziek.')) return;
    const { error } = await sb.storage.from(cfg.bucket).remove(['muziek/' + slot]);
    if (error) { $('#musstat').textContent = 'Verwijderen mislukt: ' + error.message; return; }
    loadList();
  }

  // ---------- Hele quiz wissen ----------
  function renderDeleteAll(msg = '') {
    const ownFiles = list.flatMap(q => [q.image_url, q.media_url]).filter(u => u && u.includes('/storage/v1/object/public/' + cfg.bucket + '/'));
    app.innerHTML = `<main class="admin narrow">
      <h1 class="title">Hele quiz wissen</h1>
      <section class="card">
        <p>Hiermee verwijder je <b>alle ${list.length} vragen</b>. Dit kan niet ongedaan worden gemaakt.</p>
        <p class="muted small">Tip: klik eerst op <b>Exporteren</b> in het overzicht, dan heb je een reservekopie die je later weer kunt importeren.</p>
        ${ownFiles.length ? `<label class="chk"><input type="checkbox" id="delfiles" checked> Ook de ${ownFiles.length} geüploade foto's, muziek en filmpjes verwijderen</label>` : ''}
        <label><span>Typ <b>WISSEN</b> om te bevestigen</span><input id="delword" autocomplete="off"></label>
        ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
        <div class="row wrap"><button class="btn big danger-fill" id="delgo">Alles verwijderen</button><button class="btn ghost" id="delcancel">Annuleren</button></div>
        <p id="delstat" class="muted small"></p>
      </section>
    </main>`;
    $('#delcancel').onclick = () => renderList();
    $('#delgo').onclick = async () => {
      if ($('#delword').value.trim().toUpperCase() !== 'WISSEN') return renderDeleteAll('Typ WISSEN om te bevestigen.');
      $('#delgo').disabled = true;
      const stat = $('#delstat');
      stat.textContent = 'Vragen verwijderen…';
      const ids = list.map(q => q.id);
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await sb.from('questions').delete().in('id', ids.slice(i, i + 100));
        if (error) return renderDeleteAll('Verwijderen mislukt: ' + error.message);
      }
      let note = `${ids.length} vragen verwijderd.`;
      if ($('#delfiles')?.checked && ownFiles.length) {
        stat.textContent = 'Bestanden verwijderen…';
        const marker = '/storage/v1/object/public/' + cfg.bucket + '/';
        const paths = [...new Set(ownFiles.map(u => decodeURIComponent(u.split(marker)[1].split('?')[0])))];
        const { error } = await sb.storage.from(cfg.bucket).remove(paths);
        note += error ? ' Bestanden konden niet worden verwijderd: ' + error.message : ` ${paths.length} bestanden verwijderd.`;
      }
      await loadList();
      renderList(note);
    };
  }

  // ---------- Vragenpakketten ----------
  // ---------- Rad van fortuin: opdrachten bewerken ----------
  let wheelList = null;
  async function renderWheelEditor(msg = '') {
    if (!wheelList) {
      const saved = await KQWheel.loadAll(sb, cfg.bucket);
      wheelList = (saved || KQWheel.DEFAULT).map(t => ({ on: true, ...t }));
    }
    const K = KQWheel.KINDS;
    app.innerHTML = `<main class="admin narrow">
      <h1 class="title">🎡 Rad van fortuin</h1>
      <p class="muted">Elke regel is een vak op het rad. Het korte woord staat op het rad, de opdracht verschijnt groot op de tv. Kolommen: aan, kort woord, opdracht, soort, punten, seconden aftellen (0 = geen klok). Eigen aftelmuziek upload je bij Muziek → Rad van fortuin.</p>
      <section class="card">
        ${wheelList.map((t, i) => `<div class="wrow">
          <label class="chk"><input type="checkbox" data-won="${i}" ${t.on !== false ? 'checked' : ''} aria-label="Aan"></label>
          <input data-wl="${i}" value="${esc(t.label || '')}" maxlength="14" placeholder="Op het rad" aria-label="Kort woord">
          <input data-wt="${i}" value="${esc(t.text || '')}" maxlength="140" placeholder="Opdracht" aria-label="Opdracht">
          <select data-wk="${i}" aria-label="Soort">${Object.entries(K).map(([k, v]) => `<option value="${k}" ${t.kind === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          <input data-wp="${i}" type="number" min="0" max="2000" step="50" value="${Number(t.pts) || 0}" aria-label="Punten" title="Punten">
          <input data-ws="${i}" type="number" min="0" max="300" step="5" value="${Number(t.secs) || 0}" aria-label="Seconden aftellen (0 = geen klok)" title="Seconden aftellen (0 = geen klok)">
          <button class="btn ghost sm danger" data-wdel="${i}" aria-label="Verwijderen">✕</button>
        </div>`).join('')}
        <button class="btn ghost" id="wadd">+ Opdracht toevoegen</button>
      </section>
      ${msg ? `<p class="${msg.startsWith('Opgeslagen') ? 'ok' : 'warn'}">${esc(msg)}</p>` : ''}
      <div class="row wrap"><button class="btn big" id="wsave">Opslaan</button><button class="btn ghost" id="wreset">Standaardlijst terugzetten</button><button class="btn ghost" id="wback">Terug</button></div>
    </main>`;
    const read = () => { wheelList = wheelList.map((t, i) => ({ label: $(`[data-wl="${i}"]`).value.trim(), text: $(`[data-wt="${i}"]`).value.trim(), kind: $(`[data-wk="${i}"]`).value, pts: Number($(`[data-wp="${i}"]`).value) || 0, secs: Number($(`[data-ws="${i}"]`).value) || 0, on: $(`[data-won="${i}"]`).checked })); };
    $('#wadd').onclick = () => { read(); wheelList.push({ label: '', text: '', kind: 'doe', pts: 200, on: true }); renderWheelEditor(); };
    $$('[data-wdel]').forEach(b => b.onclick = () => { read(); wheelList.splice(Number(b.dataset.wdel), 1); renderWheelEditor(); });
    $('#wback').onclick = () => { wheelList = null; renderList(); };
    $('#wreset').onclick = () => { if (confirm('De standaardopdrachten terugzetten? Je eigen wijzigingen verdwijnen na Opslaan.')) { wheelList = KQWheel.DEFAULT.map(t => ({ on: true, ...t })); renderWheelEditor('Standaardlijst teruggezet. Klik op Opslaan om te bewaren.'); } };
    $('#wsave').onclick = async () => {
      read();
      const list = wheelList.filter(t => t.text);
      if (list.filter(t => t.on).length < 2) return renderWheelEditor('Zet minstens 2 opdrachten aan.');
      list.forEach(t => { if (!t.label) t.label = t.text.split(' ').slice(0, 2).join(' ').slice(0, 14); });
      const { error } = await KQWheel.save(sb, cfg.bucket, list);
      wheelList = list;
      renderWheelEditor(error ? 'Opslaan mislukt: ' + error.message : 'Opgeslagen. Ververs de tv-pagina om de nieuwe lijst te gebruiken.');
    };
  }

  // ---------- Quizmaster-uitspraken opnemen ----------
  let stemList = null, rec = null, take = null;
  function stopRec() { if (rec && rec.mr.state !== 'inactive') rec.mr.stop(); }
  async function renderStem(msg = '') {
    if (!stemList) stemList = await KQStem.load(sb, cfg.bucket);
    const FX = KQStem.FX;
    const fxSel = (name, val) => `<select ${name} aria-label="Effect">${Object.entries(FX).map(([k, v]) => `<option value="${k}" ${val === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    app.innerHTML = `<main class="admin narrow">
      <h1 class="title">🎙️ Quizmaster-uitspraken</h1>
      <section class="card">
        <h2>Nieuwe opname</h2>
        <p class="muted small">Druk op opnemen, zeg je zin en druk op stop (maximaal 20 seconden). Luister terug met het effect en sla op. Tip: houd de telefoon of laptop zo'n 20 cm van je mond.</p>
        <div class="row wrap">
          <button class="btn big ${rec ? 'bad' : ''}" id="srec">${rec ? '■ Stop' : '● Opnemen'}</button>
          <span id="stime" class="muted">${rec ? 'Bezig…' : take ? `Opname van ${take.sec.toFixed(1)} s` : ''}</span>
          <label class="btn ghost sm filebtn">Of bestand kiezen<input type="file" accept="audio/*" id="sfile" hidden></label>
        </div>
        ${take ? `<div class="grid3 stemnew">
          <label>Naam van de knop<input id="slabel" maxlength="30" placeholder="Bijv. Is dat je eindantwoord?" value="${esc(take.label || '')}"></label>
          <label>Effect${fxSel('id="sfx"', take.fx || 'galm')}</label>
        </div>
        <div class="row wrap"><button class="btn ghost" id="splay">▶ Beluisteren</button><button class="btn big" id="ssave">Opslaan</button><button class="btn ghost" id="sdiscard">Weggooien</button></div>` : ''}
      </section>
      <section class="card">
        <h2>Jouw uitspraken (${stemList.length})</h2>
        ${stemList.length ? `<ul class="stemlist">${stemList.map((c, i) => `<li>
          <input data-sl="${i}" value="${esc(c.label)}" maxlength="30" aria-label="Naam">
          ${fxSel(`data-sf="${i}"`, c.fx)}
          <button class="btn ghost sm" data-sp="${i}" aria-label="Beluisteren">▶</button>
          <button class="btn ghost sm" data-su="${i}" ${i ? '' : 'disabled'} aria-label="Omhoog">↑</button>
          <button class="btn ghost sm danger" data-sd="${i}" aria-label="Verwijderen">✕</button></li>`).join('')}</ul>
          <button class="btn" id="slistsave">Wijzigingen opslaan</button>` : '<p class="muted">Nog niets opgenomen.</p>'}
      </section>
      ${msg ? `<p class="${/^(Opgeslagen|Verwijderd)/.test(msg) ? 'ok' : 'warn'}">${esc(msg)}</p>` : ''}
      <button class="btn ghost" id="sback">Terug</button>
    </main>`;
    const readTake = () => { if (take && $('#slabel')) { take.label = $('#slabel').value.trim(); take.fx = $('#sfx').value; } };
    const readList = () => { stemList.forEach((c, i) => { c.label = $(`[data-sl="${i}"]`).value.trim() || c.label; c.fx = $(`[data-sf="${i}"]`).value; }); };
    $('#sback').onclick = () => { stopRec(); stemList = null; take = null; renderList(); };
    $('#srec').onclick = async () => {
      if (rec) return stopRec();
      readTake();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
        const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
        const chunks = [], t0 = Date.now();
        mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        mr.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          clearInterval(rec?.iv); clearTimeout(rec?.max);
          const blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' });
          rec = null;
          take = { blob, url: URL.createObjectURL(blob), sec: (Date.now() - t0) / 1000, label: take?.label || '', fx: take?.fx || 'galm' };
          renderStem();
        };
        mr.start();
        rec = { mr, iv: setInterval(() => { const el = $('#stime'); if (el) el.textContent = `Opnemen… ${((Date.now() - t0) / 1000).toFixed(0)} s`; }, 250), max: setTimeout(stopRec, 20000) };
        renderStem();
      } catch (e) { rec = null; renderStem('Microfoon niet beschikbaar: geef de browser toestemming voor de microfoon. (' + e.message + ')'); }
    };
    $('#sfile').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 5 * 1024 * 1024) return renderStem('Dit bestand is te groot (max. 5 MB).');
      readTake();
      take = { blob: f, url: URL.createObjectURL(f), sec: 0, label: take?.label || f.name.replace(/\.[^.]+$/, '').slice(0, 30), fx: take?.fx || 'galm' };
      renderStem();
    };
    if (take) {
      $('#splay').onclick = () => { readTake(); Sound.init(); Sound.voice(take.url, take.fx).catch(() => renderStem('Afspelen mislukt.')); };
      $('#sdiscard').onclick = () => { take = null; renderStem(); };
      $('#ssave').onclick = async () => {
        readTake();
        if (!take.label) return renderStem('Geef de knop een naam.');
        $('#ssave').disabled = true;
        const ext = /mp4|m4a|aac/.test(take.blob.type) ? 'm4a' : /ogg/.test(take.blob.type) ? 'ogg' : /mpeg|mp3/.test(take.blob.type) ? 'mp3' : /wav/.test(take.blob.type) ? 'wav' : 'webm';
        const id = Date.now().toString(36), file = `muziek/stem/${id}.${ext}`;
        const up = await sb.storage.from(cfg.bucket).upload(file, take.blob, { contentType: take.blob.type || 'audio/webm', cacheControl: '3600' });
        if (up.error) return renderStem('Uploaden mislukt: ' + up.error.message);
        stemList.push({ id, label: take.label, fx: take.fx, file });
        const { error } = await KQStem.save(sb, cfg.bucket, stemList);
        take = null;
        renderStem(error ? 'Lijst opslaan mislukt: ' + error.message : 'Opgeslagen! Staat nu op je afstandsbediening.');
      };
    }
    $$('[data-sp]').forEach(b => b.onclick = () => { readList(); const c = stemList[b.dataset.sp]; Sound.init(); Sound.voice(KQStem.url(sb, cfg.bucket, c), c.fx).catch(() => renderStem('Afspelen mislukt.')); });
    $$('[data-su]').forEach(b => b.onclick = () => { readList(); const i = Number(b.dataset.su); [stemList[i - 1], stemList[i]] = [stemList[i], stemList[i - 1]]; renderStem('Volgorde aangepast. Klik op Wijzigingen opslaan.'); });
    $$('[data-sd]').forEach(b => b.onclick = async () => {
      readList();
      const c = stemList[b.dataset.sd];
      if (!confirm(`"${c.label}" verwijderen?`)) return;
      await sb.storage.from(cfg.bucket).remove([c.file]);
      stemList = stemList.filter(x => x !== c);
      const { error } = await KQStem.save(sb, cfg.bucket, stemList);
      renderStem(error ? 'Opslaan mislukt: ' + error.message : 'Verwijderd.');
    });
    const ls = $('#slistsave');
    if (ls) ls.onclick = async () => { readList(); const { error } = await KQStem.save(sb, cfg.bucket, stemList); renderStem(error ? 'Opslaan mislukt: ' + error.message : 'Opgeslagen.'); };
  }

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function packRows(picked, time) {
    return picked.map(it => {
      let answers = it.answers || [], correct = it.correct;
      if (it.type === 'quiz') { const good = answers[0]; answers = shuffle(answers); correct = [answers.indexOf(good)]; }
      return normQuestion({ ...it, answers, correct, time_limit: it.time_limit ? Math.max(it.time_limit, time) : time, points: it.type === 'poll' ? 'none' : it.level === 'hard' ? 'double' : 'standard' });
    });
  }
  // Willekeurige quiz uit alle pakketten: om de beurt een onderwerp, ongeveer de helft moeilijk
  function randomQuiz(n, specials) {
    const P = KQPacks.PACKS;
    const CAP = { 'Tekenen': 2, 'Selfie-opdrachten': 1, 'Wie zei dat?': 2, 'Familie-polls': 1 };
    const pools = Object.entries(P).filter(([k]) => specials || !CAP[k])
      .map(([k, l]) => ({ k, easy: shuffle(l.filter(x => x.level !== 'hard')), hard: shuffle(l.filter(x => x.level === 'hard')), cap: CAP[k] ?? Math.ceil(n / 8), n: 0 }));
    const targetHard = Math.round(n * 0.45);
    const picked = [];
    let hard = 0, guard = 0;
    while (picked.length < n && guard++ < 50) {
      for (const pl of shuffle(pools)) {
        if (picked.length >= n) break;
        if (pl.n >= pl.cap) continue;
        const wantHard = pl.hard.length && hard < targetHard && (Math.random() < 0.5 || n - picked.length <= targetHard - hard);
        const it = wantHard ? pl.hard.pop() : pl.easy.pop() || (hard < targetHard ? pl.hard.pop() : null);
        if (!it) continue;
        if (it.level === 'hard') hard++;
        pl.n++;
        picked.push({ ...it, round: pl.k + (it.level === 'hard' ? ' · moeilijk' : '') });
      }
    }
    let out = shuffle(picked);
    const special = it => ['draw', 'selfie', 'whosaid', 'poll'].includes(it.type);
    // geen twee vragen uit hetzelfde onderwerp achter elkaar
    const topic = it => it.round.replace(' · moeilijk', '');
    for (let pass = 0; pass < 4; pass++) for (let i = 1; i < out.length; i++) {
      if (topic(out[i]) !== topic(out[i - 1])) continue;
      const j = out.findIndex((x, k) => k > i && topic(x) !== topic(out[i - 1]) && (!out[k + 1] || topic(out[k + 1]) !== topic(out[i])));
      if (j > 0) [out[i], out[j]] = [out[j], out[i]];
    }
    // makkelijke opwarmer vooraan, moeilijke finale achteraan
    const fi = out.findIndex(x => x.level !== 'hard' && !special(x) && x.type !== 'buzzer' && !x.video_url && !x.media_url);
    if (fi > 0) out.unshift(...out.splice(fi, 1));
    const li = out.map((x, i) => [x, i]).reverse().find(([x]) => x.level === 'hard' && !special(x))?.[1];
    if (li != null && li !== out.length - 1) out.push(...out.splice(li, 1));
    return out;
  }

  function renderPacks(msg = '') {
    const P = KQPacks.PACKS;
    app.innerHTML = `<main class="admin narrow">
      <h1 class="title">Vragenpakketten</h1>
      <section class="card rndcard">
        <h2>🎲 Willekeurige quiz</h2>
        <p class="muted small">Maakt in één klik een <b>nieuwe quiz</b> met vragen uit alle pakketten: makkelijk en moeilijk door elkaar (moeilijk telt dubbel), elk onderwerp een paar keer, een makkelijke opwarmer aan het begin en een moeilijke finale aan het eind. Je huidige quizzen blijven zoals ze zijn.</p>
        <div class="grid3">
          <label>Aantal vragen<select id="rn">${[20, 30, 40].map(n => `<option ${n === 30 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="chk"><input type="checkbox" id="rspec" checked> Met speciale rondes (tekenen, selfie, wie zei dat?, poll)</label>
        </div>
        <button class="btn big" id="rgo">🎲 Maak willekeurige quiz</button>
      </section>
      <p class="muted">Of kies zelf onderwerpen en hoeveel vragen per onderwerp. Ze worden willekeurig gekozen en achteraan je quiz toegevoegd.</p>
      <section class="card">
        ${Object.entries(P).map(([k, list]) => `<div class="packrow">
          <label class="chk"><input type="checkbox" data-pack="${esc(k)}"> <b>${esc(k)}</b> <span class="muted small">(${list.filter(x => x.level !== 'hard').length} makkelijk${list.some(x => x.level === 'hard') ? ` + ${list.filter(x => x.level === 'hard').length} moeilijk` : ''})</span></label>
          <select data-n="${esc(k)}" aria-label="Aantal vragen ${esc(k)}">${[3, 5, 10].filter(n => n < list.length).map(n => `<option value="${n}" ${n === 5 ? 'selected' : ''}>${n} vragen</option>`).join('')}<option value="${list.length}">alle ${list.length}</option></select>
        </div>`).join('')}
      </section>
      <section class="card">
        <div class="grid3">
          <label>Tijd per vraag<select id="ptime">${[10, 15, 20, 30].map(t => `<option ${t === 20 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="chk"><input type="checkbox" id="pmix"> Onderwerpen door elkaar</label>
          <label>Moeilijkheid<select id="plevel"><option value="mix" selected>Mix: helft makkelijk, helft moeilijk</option><option value="easy">Alleen makkelijk</option><option value="hard">Alleen moeilijk</option></select></label>
        </div>
        <p class="muted small">Moeilijke vragen tellen voor dubbele punten. Pakketten zonder moeilijke vragen (zoals polls) blijven gewoon zoals ze zijn.</p>
        ${msg ? `<p class="warn">${esc(msg)}</p>` : ''}
        <div class="row wrap"><button class="btn big" id="padd">Toevoegen</button><button class="btn ghost" id="pcancel">Annuleren</button></div>
      </section>
      <section class="card">
        <h2>Al toegevoegd zonder plaatjes?</h2>
        <p class="muted small">Pakketvragen die al in je quiz staan krijgen hiermee alsnog hun illustratie.</p>
        <button class="btn ghost" id="pimg">Plaatjes toevoegen aan bestaande vragen</button> <span id="pimgstat" class="muted small"></span>
      </section>
    </main>`;
    $('#pcancel').onclick = () => renderList();
    $('#rgo').onclick = async () => {
      const n = Number($('#rn').value), picked = randomQuiz(n, $('#rspec').checked);
      $('#rgo').disabled = true; $('#rgo').textContent = 'Bezig…';
      if (multi) {
        const d = new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
        const { data, error } = await sb.from('quizzes').insert({ name: `Willekeurige quiz ${d}` }).select();
        if (error) return renderPacks('Aanmaken mislukt: ' + error.message);
        quizId = data[0].id; localStorage.setItem('kq_admin_quiz', quizId); list = [];
      }
      await insertMany(packRows(picked, 20));
    };
    $('#pimg').onclick = async () => {
      const byText = {};
      Object.values(P).flat().forEach(it => { if (it.image_url) byText[it.text] = it.image_url; });
      const todo = list.filter(qq => !qq.image_url && byText[qq.text]);
      $('#pimgstat').textContent = todo.length ? `Bezig met ${todo.length} vragen…` : 'Geen vragen gevonden die een plaatje missen.';
      for (const qq of todo) {
        const { error } = await sb.from('questions').update({ image_url: byText[qq.text] }).eq('id', qq.id);
        if (error) { $('#pimgstat').textContent = 'Mislukt: ' + error.message; return; }
      }
      if (todo.length) loadList();
    };
    $('#padd').onclick = async () => {
      const time = Number($('#ptime').value), level = $('#plevel').value;
      let picked = [];
      $$('[data-pack]:checked').forEach(cb => {
        const k = cb.dataset.pack, n = Number($(`[data-n="${k}"]`).value);
        const easy = shuffle(P[k].filter(x => x.level !== 'hard')), hard = shuffle(P[k].filter(x => x.level === 'hard'));
        let sel;
        if (!hard.length || level === 'easy') sel = (easy.length ? easy : hard).slice(0, n);
        else if (level === 'hard') sel = hard.slice(0, n);
        else { const nh = Math.min(hard.length, Math.ceil(n / 2)); sel = shuffle([...hard.slice(0, nh), ...easy.slice(0, n - nh)]); }
        sel.forEach(item => picked.push({ ...item, round: k + (item.level === 'hard' ? ' · moeilijk' : '') }));
      });
      if (!picked.length) return renderPacks('Vink minstens één onderwerp aan.');
      if ($('#pmix').checked) picked = shuffle(picked);
      const rows = packRows(picked, time);
      $('#padd').disabled = true;
      await insertMany(rows);
    };
  }

  // Foto verkleinen (max 1600 px) en uploaden naar Supabase Storage
  async function uploadImage(file) {
    if (!file) return;
    readForm();
    const stat = $('#imgstat');
    stat.textContent = 'Foto verkleinen…';
    try {
      const bmp = await loadImage(file);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
      stat.textContent = 'Uploaden…';
      const path = `img/${uid()}.jpg`;
      const { error } = await sb.storage.from(cfg.bucket).upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      editing.image_url = sb.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl;
      renderForm();
    } catch (err) {
      stat.textContent = 'Uploaden mislukt: ' + (err.message || err);
    }
  }
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Kon de foto niet lezen'));
      img.src = URL.createObjectURL(file);
    });
  }

  start();
})();
