// node --test scripts/test-hafs-layouts.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const zlib = require('node:zlib');
const ts = require('typescript');

const originalLoader = require.extensions['.ts'];
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  module._compile(outputText, filename);
};
const { MushafPageCoordinateTransform } = require('../lib/quran-reader/word-data/coordinateTransform.ts');
const { HifzWordMatcher } = require('../lib/quran-reader/hifz/hifzWordMatcher.ts');
require.extensions['.ts'] = originalLoader;

const assets = path.join(__dirname, '../assets');
const load = (page) => JSON.parse(zlib.gunzipSync(fs.readFileSync(
  path.join(assets, `word_data/pages_gz/${page}.json.gz`)
)));

test('les 604 pages conservent leurs identifiants de recherche et 6236 médaillons Hafs', () => {
  const search = JSON.parse(fs.readFileSync(path.join(assets, 'search/ayah_search.json')));
  const words = new Map();
  const markers = new Set();
  for (let page = 1; page <= 604; page++) {
    const layout = load(page);
    assert.equal(layout.page, page);
    let line = 0;
    for (const word of layout.words) {
      const { id, surah, ayah, rect: [x, y, w, h] } = word;
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= layout.width && y + h <= layout.height, id);
      assert.ok(word.line >= line, id);
      line = word.line;
      const key = `${surah}:${ayah}`;
      if (word.marker) {
        assert.deepEqual(word.marker, word.rect);
        assert.equal(word.text, '');
        assert.ok(!markers.has(key), key);
        markers.add(key);
      } else {
        assert.ok(!words.has(id), id);
        words.set(id, key);
      }
    }
  }
  assert.equal(markers.size, 6236);
  assert.equal(search.length, 6236);
  for (const verse of search) {
    assert.ok(markers.has(verse.sourceId), verse.sourceId);
    for (const id of verse.wordIds) assert.equal(words.get(id), verse.sourceId);
  }
});

test('les retours à la ligne et la basmala suivent les scans Tajwid', () => {
  const fatiha = load(1).words.filter((w) => w.ayah === 1);
  assert.equal(fatiha.length, 5);
  assert.ok(fatiha.slice(0, 4).every((w) => w.line === 2 && !w.marker));
  assert.ok(fatiha.at(-1).marker);
  const p379 = load(379);
  assert.equal(p379.words.find((w) => w.id === 'p0379-w088').line, 10);
  const p604 = load(604);
  // Les bandes 1/2, 5/6 et 10/11 sont titres et basmalas non numérotées.
  assert.deepEqual([...new Set(p604.words.map((w) => w.line))], [3, 4, 7, 8, 9, 12, 13, 14, 15]);
});

test('7ifd masque les mots en attente sans confondre texte et médaillons', () => {
  const page = load(604);
  const matcher = new HifzWordMatcher(HifzWordMatcher.fromLayout(page));
  const verse = page.words.filter((word) => word.surah === 112 && word.ayah === 1);
  const text = verse.filter((word) => !word.marker);
  assert.ok(text.every((word) => matcher.hiddenIds.has(word.id)));
  assert.ok(page.words.filter((word) => word.marker).every((word) => !matcher.hiddenIds.has(word.id)));
  matcher.applyPartial('قل');
  assert.equal(matcher.hiddenIds.has(text[0].id), false);
  assert.ok(text.slice(1).every((word) => matcher.hiddenIds.has(word.id)));
  matcher.commitUtterance('قل هو الله أحد');
  assert.ok(text.every((word) => !matcher.hiddenIds.has(word.id)));
  assert.ok(page.words.filter((word) => !word.marker && !verse.includes(word))
    .every((word) => matcher.hiddenIds.has(word.id)));

  // Sur le JPEG 604, le 1er mot d'Al-Ikhlâs est à droite sur la première
  // ligne de texte, au-delà de x=600 dans l'aperçu 659×1024.
  const transform = new MushafPageCoordinateTransform(page.width, page.height, 659, 1024, 604);
  const box = transform.layoutRectToScreen(text[0].rect);
  assert.ok(box.x > 600 && box.y > 150 && box.y + box.height < 210, JSON.stringify(box));
});
