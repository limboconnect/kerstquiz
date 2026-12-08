// Quizmaster-uitspraken: eigen opnames met galm/echo (lijst in config/stem.json, geluid in muziek/stem/)
(() => {
  const PATH = 'config/stem.json';
  const FX = { geen: 'Geen effect', galm: 'Galm (grote zaal)', echo: 'Echo', stadion: 'Stadion (galm + echo)', megafoon: 'Megafoon' };
  // vaste effectgeluiden die altijd op de afstandsbediening staan
  const SFX = [['applause', '👏 Applaus'], ['drumroll', '🥁 Tromgeroffel'], ['wrong', '❌ Fout'], ['correct', '✅ Goed'], ['tada', '🎉 Tada'], ['wow', '😮 Ooooh'], ['hohoho', '🎅 Ho ho ho'], ['fireworks', '🎆 Vuurwerk']];
  async function load(sb, bucket) {
    try {
      const url = sb.storage.from(bucket).getPublicUrl(PATH).data.publicUrl;
      const r = await fetch(url + '?t=' + Date.now());
      if (!r.ok) return [];
      const d = await r.json();
      return (Array.isArray(d) ? d : []).filter(c => c && c.id && c.file);
    } catch (e) { return []; }
  }
  async function save(sb, bucket, list) {
    const blob = new Blob([JSON.stringify(list, null, 1)], { type: 'application/json' });
    return sb.storage.from(bucket).upload(PATH, blob, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  }
  const url = (sb, bucket, c) => sb.storage.from(bucket).getPublicUrl(c.file).data.publicUrl;
  window.KQStem = { FX, SFX, load, save, url };
})();
