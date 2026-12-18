// node --test scripts/test-hafs-playback.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

const originalLoader = require.extensions['.ts'];
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  module._compile(outputText, filename);
};
const { ayahForPosition, correctTimings, followPlayback, windowForAyah } =
  require('../lib/quran-reader/audio/ayahPlayback.ts');
const { loadAyahTimings, clearAyahTimingCache } =
  require('../lib/quran-reader/audio/ayahTimingRepository.ts');
const { DEFAULT_RECITER_ID, getReciter, qaloonSurahUrl } =
  require('../lib/quran-reader/reciters.ts');
require.extensions['.ts'] = originalLoader;

// MP3Quran, Shuraim, Al-Ikhlas. Le premier intervalle est la basmala.
const rows = [
  [0, 0, 2592], [1, 2601, 4504], [2, 4800, 6223],
  [3, 6510, 8462], [4, 8760, 12350],
];
const timings = correctTimings(rows.map(([ayah, start, end]) => ({ ayah, start, end })));

test('la sélection commence au début du verset, sans sauter à la basmala', () => {
  assert.deepEqual(windowForAyah(timings, 1, 12364), { start: 2601, end: 4504 });
  assert.deepEqual(windowForAyah(timings, 3, 12364), { start: 6510, end: 8462 });
  assert.equal(windowForAyah(timings, 5, 12364), null);
});

test('en lecture continue, le surlignage change au début suivant, sans seek', () => {
  assert.equal(ayahForPosition(timings, 4504), 1);
  assert.equal(ayahForPosition(timings, 4799), 1);
  assert.equal(ayahForPosition(timings, 4800), 2);
  const moved = follow(5150);
  assert.equal(moved.ayah, 2);
  assert.equal(moved.kind, 'move');
  assert.equal(moved.seekTo, null);
});

test('la répétition et la fin d’un passage utilisent sa fin réelle', () => {
  assert.equal(follow(4503, { repeat: true }).kind, 'none');
  assert.equal(follow(4504, { repeat: true }).seekTo, 2601);
  assert.equal(follow(4504, { stopAtAyah: 1 }).kind, 'complete');
  assert.equal(follow(11000, { ayah: 4, durationMs: 12570 }).kind, 'none');
  assert.equal(follow(12569, { ayah: 4, durationMs: 12570 }).kind, 'none');
  assert.equal(follow(12570, { ayah: 4, durationMs: 12570 }).kind, 'complete');
});

test('un saut de position accepté ne dépasse pas le dernier verset sélectionné', () => {
  assert.equal(follow(6200, { stopAtAyah: 2 }).kind, 'move');
  const completed = follow(6600, { stopAtAyah: 2 });
  assert.equal(completed.kind, 'complete');
  assert.equal(completed.ayah, 2);
});

test('les minutages Mujawwad couvrent tous les versets, sans requête réseau', async (t) => {
  clearAyahTimingCache();
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('pas de réseau'); });
  const reciter = getReciter(DEFAULT_RECITER_ID);
  assert.equal(reciter.id, 'abdulbasit-mujawwad');
  assert.equal(reciter.moshafId, 51);
  assert.equal(qaloonSurahUrl(reciter.server, 112), 'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r1/112.mp3');
  assert.notEqual(getReciter('abdulbasit').server, reciter.server);

  const search = require('../assets/search/ayah_search.json');
  const counts = new Map();
  for (const verse of search) counts.set(verse.surah, (counts.get(verse.surah) ?? 0) + 1);
  assert.equal(counts.size, 114);
  for (const [surah, count] of counts) {
    const verses = await loadAyahTimings(reciter, surah, count);
    assert.equal(verses.length, count, `sourate ${surah}`);
  }
  const ikhlas = await loadAyahTimings(reciter, 112, 4);
  assert.deepEqual(windowForAyah(ikhlas, 2, 41412), { start: 18440, end: 21720 });
  assert.equal(ayahForPosition(ikhlas, 18439), 1);
  assert.equal(ayahForPosition(ikhlas, 18440), 2);
  const fatiha = await loadAyahTimings(reciter, 1, 7);
  assert.equal(fatiha[0].start, 9040); // Basmala numérotée, pas l’istiʿādha.
  assert.equal(fetch.mock.callCount(), 0);
});

test('des données incomplètes peuvent être retentées et ne sont pas décalées', async (t) => {
  clearAyahTimingCache();
  const toPayload = (rs) => rs.map(([ayah, start_time, end_time]) => ({ ayah, start_time, end_time }));
  let payload = toPayload(rows.filter(([ayah]) => ayah !== 2));
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => payload }));
  const reciter = { id: 'shuraim', moshafId: 31 };
  assert.deepEqual(await loadAyahTimings(reciter, 112, 4), []);
  payload = toPayload(rows);
  assert.deepEqual(await loadAyahTimings(reciter, 112, 4), timings);
});

function follow(pos, extra = {}) {
  return followPlayback({
    pos, now: 1050, lastAt: 1000, lastPos: pos - 50, speed: 1,
    timings, ayah: 1, ayahCount: 4, repeat: false, pendingSeek: null, ...extra,
  });
}
