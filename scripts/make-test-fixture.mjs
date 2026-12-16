#!/usr/bin/env node
// Writes a tiny SYNTHETIC dataset for testing the build pipeline.
// It contains placeholder words ("w1", "w2", …), NOT Quran text,
// and must never be uploaded to the content server.
import fs from 'node:fs';
import path from 'node:path';
import nacl from 'tweetnacl';

import { openDb } from './sqlite.mjs';

const dir = path.resolve('content-sources/fixture');
fs.mkdirSync(dir, { recursive: true });

// 2 surahs: surah 1 has 3 ayahs of 4 words, surah 2 has 2 ayahs of 5 words.
const shape = { 1: [4, 4, 4], 2: [5, 5] };
const words = [];
let id = 0;
for (const [s, ayahs] of Object.entries(shape)) {
  ayahs.forEach((n, i) => {
    for (let w = 1; w <= n; w++) {
      id++;
      // Last word of each ayah stands in for the ayah-number marker.
      const text = w === n ? String.fromCharCode(0x0660 + i + 1) : `w${id}`;
      words.push({ id, surah: Number(s), ayah: i + 1, key: `${s}:${i + 1}:${w}`, text });
    }
  });
}

function writeScript(file, tagged) {
  fs.rmSync(file, { force: true });
  const db = openDb(file);
  db.exec('CREATE TABLE words (word_index INTEGER PRIMARY KEY, word_key TEXT, surah INTEGER, ayah INTEGER, text TEXT)');
  const ins = db.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?)');
  for (const w of words) {
    const text = tagged && w.text.startsWith('w') ? `<rule class=ghunnah>${w.text.slice(0, 1)}</rule>${w.text.slice(1)}` : w.text;
    ins.run(w.id, w.key, w.surah, w.ayah, text);
  }
  db.close();
}
writeScript(path.join(dir, 'script.db'), false);
writeScript(path.join(dir, 'script-tajweed.db'), true);

// Layout: page 1 = surah name, 3 lines of surah 1; page 2 = surah name, basmallah, surah 2.
const layout = [
  [1, 1, 'surah_name', 1, null, null, 1],
  [1, 2, 'ayah', 1, 1, 4, null],
  [1, 3, 'ayah', 0, 5, 8, null],
  [1, 4, 'ayah', 0, 9, 12, null],
  [2, 1, 'surah_name', 1, null, null, 2],
  [2, 2, 'basmallah', 1, null, null, null],
  [2, 3, 'ayah', 0, 13, 17, null],
  [2, 4, 'ayah', 0, 18, 22, null],
];
const lf = path.join(dir, 'layout.db');
fs.rmSync(lf, { force: true });
const ldb = openDb(lf);
ldb.exec(
  'CREATE TABLE pages (page_number INTEGER, line_number INTEGER, line_type TEXT, is_centered INTEGER, first_word_id INTEGER, last_word_id INTEGER, surah_number INTEGER)',
);
const li = ldb.prepare('INSERT INTO pages VALUES (?, ?, ?, ?, ?, ?, ?)');
for (const r of layout) li.run(...r);
// Same shape as the `info` table in QUL layout downloads.
ldb.exec('CREATE TABLE info (name TEXT, number_of_pages INTEGER, lines_per_page INTEGER, font_name TEXT)');
ldb.prepare('INSERT INTO info VALUES (?, ?, ?, ?)').run('Synthetic test layout', 2, 13, 'test-font');
ldb.close();

// A second copy of the layout for a page-font (glyph) mushaf, with one font per page.
fs.copyFileSync(lf, path.join(dir, 'layout-glyph.db'));
fs.mkdirSync(path.join(dir, 'page-fonts'), { recursive: true });
for (const pg of [1, 2]) fs.writeFileSync(path.join(dir, 'page-fonts', `p${pg}.ttf`), `not a real font: page ${pg}`);

fs.writeFileSync(
  path.join(dir, 'surah-names.json'),
  JSON.stringify({ 1: { name_arabic: 'TEST-ONE', name_simple: 'Test One' }, 2: { name_arabic: 'TEST-TWO', name_simple: 'Test Two' } }),
);
fs.writeFileSync(path.join(dir, 'juz.json'), JSON.stringify({ 1: { first_verse_key: '1:1' } }));
fs.writeFileSync(path.join(dir, 'font.ttf'), 'not a real font: test fixture only');

// Timings, surah-by-surah format with [position, start_ms, end_ms].
const timings = {};
let t = 0;
for (const [s, ayahs] of Object.entries(shape)) {
  t = 0;
  ayahs.forEach((n, i) => {
    const from = t;
    const segments = [];
    for (let w = 1; w <= n; w++) {
      segments.push([w, t, t + 400]);
      t += 450;
    }
    timings[`${s}:${i + 1}`] = { timestamp_from: from, timestamp_to: t, segments };
  });
}
fs.writeFileSync(path.join(dir, 'timings.json'), JSON.stringify(timings));

const tr = {};
for (const [s, ayahs] of Object.entries(shape)) ayahs.forEach((_, i) => (tr[`${s}:${i + 1}`] = { t: `translation placeholder ${s}:${i + 1}`, f: { 1: 'note' } }));
fs.writeFileSync(path.join(dir, 'translation.json'), JSON.stringify(tr));
fs.writeFileSync(path.join(dir, 'tafseer.json'), JSON.stringify({ '1:1-3': 'tafseer placeholder for 1:1 to 1:3' }));

const config = {
  version: 'test',
  mushafs: [
    {
      id: 'test-13',
      script: 'indopak',
      name: { en: 'Test layout', ur: 'Test layout' },
      layoutDb: 'layout.db',
      scriptDb: 'script.db',
      tajweedScriptDb: 'script-tajweed.db',
      surahNamesJson: 'surah-names.json',
      juzJson: 'juz.json',
      font: 'font.ttf',
      source: 'SYNTHETIC TEST FIXTURE',
      reviewedBy: '',
      reviewedOn: '',
    },
    {
      id: 'test-glyph',
      script: 'madani',
      lines: 13,
      rendering: 'page-fonts',
      colourFont: true,
      name: { en: 'Test glyph layout', ur: 'Test glyph layout' },
      layoutDb: 'layout-glyph.db',
      scriptDb: 'script.db',
      surahNamesJson: 'surah-names.json',
      pageFontDir: 'page-fonts',
      source: 'SYNTHETIC TEST FIXTURE',
    },
  ],
  recitations: [
    {
      id: 'test-qari',
      name: { en: 'Test qari', ur: 'Test qari' },
      style: 'murattal',
      segmentsJson: 'timings.json',
      audioUrlTemplate: 'https://example.invalid/{surah3}.mp3',
      source: 'SYNTHETIC TEST FIXTURE',
    },
  ],
  translations: [
    {
      id: 'test-ur',
      lang: 'ur',
      name: { en: 'Test translation', ur: 'Test translation' },
      json: 'translation.json',
      tafseerJson: 'tafseer.json',
      source: 'SYNTHETIC TEST FIXTURE',
    },
  ],
};
fs.writeFileSync(path.join(dir, 'content.config.json'), JSON.stringify(config, null, 2));

// Test-only signing key, kept apart from the real one.
const keyDir = path.resolve('content-keys');
fs.mkdirSync(keyDir, { recursive: true });
if (!fs.existsSync(path.join(keyDir, 'test-secret.key'))) {
  const kp = nacl.sign.keyPair();
  fs.writeFileSync(path.join(keyDir, 'test-secret.key'), Buffer.from(kp.secretKey).toString('hex'));
  fs.writeFileSync(path.join(keyDir, 'test-public.key'), Buffer.from(kp.publicKey).toString('hex'));
}
console.log(`Synthetic fixture written to ${dir}`);
