// Rad van fortuin: standaardopdrachten en laden/opslaan (Supabase Storage, config/rad.json)
(() => {
  // kind: doe = quizmaster keurt goed/fout · jackpot = +punten · niets · geef = geeft punten aan buurman
  //       ruil = ruilt punten met de speler onder hem · tomaat = iedereen gooit · straf = volgende vraag −punten bij fout
  //       slachtoffer = speler kiest wie punten verliest · dubbel = volgende vraag dubbele punten · compliment = speler kiest wie punten krijgt
  const KINDS = {
    doe: 'Opdracht (jij keurt goed/fout)', jackpot: 'Punten erbij', niets: 'Niets', geef: 'Geeft punten aan buurman',
    ruil: 'Ruilt punten met speler eronder', tomaat: 'Tomatenregen', straf: 'Straf bij fout op volgende vraag',
    slachtoffer: 'Kiest slachtoffer (verliest punten)', dubbel: 'Dubbele punten volgende vraag', compliment: 'Kiest iemand die punten krijgt'
  };
  const DEFAULT = [
    { label: 'Zing!', text: 'Zing het refrein van een kerstlied. De rest raadt welk lied.', kind: 'doe', pts: 300 , secs: 30 },
    { label: 'Neurie', text: 'Neurie een filmtune. De rest raadt de film.', kind: 'doe', pts: 300 , secs: 30 },
    { label: 'Nadoen', text: 'Doe een familielid na. De rest raadt wie.', kind: 'doe', pts: 300 , secs: 30 },
    { label: 'Uitbeelden', text: 'Beeld een film of serie uit de jaren 80 uit, zonder te praten.', kind: 'doe', pts: 300 , secs: 60 },
    { label: 'Limburgs', text: 'Praat 30 seconden lang Limburgs.', kind: 'doe', pts: 200 , secs: 30 },
    { label: 'Rendieren', text: 'Noem binnen 20 seconden 5 rendieren van de Kerstman.', kind: 'doe', pts: 400 , secs: 20 },
    { label: 'Steden', text: 'Noem binnen 10 seconden 3 Limburgse steden.', kind: 'doe', pts: 200 , secs: 10 },
    { label: 'Tekenen', text: 'Maak een sneltekening. De rest raadt wat het is.', kind: 'doe', pts: 300 , secs: 60 },
    { label: 'Cadeautje', text: 'Geef 200 punten aan je buurman in de stand.', kind: 'geef', pts: 200 },
    { label: 'Ruilen', text: 'Ruil je punten met de speler onder je in de stand.', kind: 'ruil', pts: 0 },
    { label: 'Tomaten', text: 'Tomatenregen! Iedereen gooit een tomaat naar jou.', kind: 'tomaat', pts: 0 },
    { label: 'Pas op', text: 'Heb je de volgende vraag fout? Dan gaat er 200 af.', kind: 'straf', pts: 200 },
    { label: 'JACKPOT', text: 'Jackpot! Je krijgt 500 punten.', kind: 'jackpot', pts: 500 },
    { label: 'Niets', text: 'Niets. Pech gehad!', kind: 'niets', pts: 0 },
    { label: 'Slachtoffer', text: 'Kies een slachtoffer: die verliest 300 punten.', kind: 'slachtoffer', pts: 300 },
    { label: 'Dubbel', text: 'De volgende vraag krijg je dubbele punten.', kind: 'dubbel', pts: 0 },
    { label: 'Compliment', text: 'Geef iemand een compliment. Die krijgt 200 punten.', kind: 'compliment', pts: 200 },
    { label: 'Herinnering', text: 'Vertel je mooiste kerstherinnering.', kind: 'doe', pts: 200 , secs: 60 }
  ];
  const PATH = 'config/rad.json';
  async function load(sb, bucket) {
    try {
      const url = sb.storage.from(bucket).getPublicUrl(PATH).data.publicUrl;
      const r = await fetch(url + '?t=' + Date.now());
      if (!r.ok) return DEFAULT.slice();
      const d = await r.json();
      const list = (Array.isArray(d) ? d : []).filter(t => t && t.text && KINDS[t.kind] && t.on !== false);
      return list.length >= 2 ? list : DEFAULT.slice();
    } catch (e) { return DEFAULT.slice(); }
  }
  async function loadAll(sb, bucket) {
    try {
      const url = sb.storage.from(bucket).getPublicUrl(PATH).data.publicUrl;
      const r = await fetch(url + '?t=' + Date.now());
      if (!r.ok) return null;
      const d = await r.json();
      return Array.isArray(d) ? d : null;
    } catch (e) { return null; }
  }
  async function save(sb, bucket, list) {
    const blob = new Blob([JSON.stringify(list, null, 1)], { type: 'application/json' });
    return sb.storage.from(bucket).upload(PATH, blob, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  }
  window.KQWheel = { KINDS, DEFAULT, load, loadAll, save };
})();
