#!/usr/bin/env node
/**
 * Turns QUL surah info, transliteration, word-by-word translation, word transliteration and
 * morphology (root, lemma, stem) exports into JSON for build-content.mjs.
 *
 *   node scripts/prepare-qul-extra.mjs <folder with the unzipped QUL files> content-sources
 *
 * Only markup is removed. Words, meanings and roots are copied as they are.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [srcDir, outRoot] = process.argv.slice(2);
const out = path.join(outRoot, 'qul/extra');
fs.mkdirSync(out, { recursive: true });
const open = (dir) => {
  const d = path.join(srcDir, dir);
  const f = fs.readdirSync(d).find((x) => /\.(db|sqlite)$/.test(x));
  return new DatabaseSync(path.join(d, f), { readOnly: true });
};
const ENT = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
const htmlToText = (h) =>
  String(h ?? '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n\n')
    .replace(/<h[1-6][^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m))
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

// Surah info
for (const [dir, lang] of [['surah-info-urdu', 'ur'], ['surah-info-english', 'en']]) {
  const db = open(dir);
  const res = {};
  for (const r of db.prepare('SELECT surah_number, surah_name, text, short_text FROM surah_infos ORDER BY surah_number').all()) {
    res[r.surah_number] = { name: r.surah_name, short: htmlToText(r.short_text) || null, text: htmlToText(r.text) };
  }
  fs.writeFileSync(path.join(out, `surah-info-${lang}.json`), JSON.stringify(res));
  console.log(`surah info ${lang}: ${Object.keys(res).length} surahs`);
}

// Ayah transliteration
{
  const db = open('transliteration');
  const res = {};
  for (const r of db.prepare('SELECT sura, ayah, text FROM transliterations ORDER BY sura, ayah').all()) res[`${r.sura}:${r.ayah}`] = htmlToText(r.text);
  fs.writeFileSync(path.join(out, 'transliteration-en.json'), JSON.stringify(res));
  console.log(`transliteration: ${Object.keys(res).length} ayahs`);
}

// Word data: meaning (ur, en), transliteration, root, lemma, stem, keyed "s:a:w"
{
  const words = {};
  const put = (k, field, v) => {
    if (v == null || v === '') return;
    (words[k] ??= {})[field] = v;
  };
  const wbw = (dir, table, field) => {
    const db = open(dir);
    for (const r of db.prepare(`SELECT surah_number s, ayah_number a, word_number w, text FROM ${table}`).all())
      put(`${r.s}:${r.a}:${Number(r.w)}`, field, htmlToText(r.text));
  };
  wbw('urdu-wbw-translation', 'word_translation', 'ur');
  wbw('english-word-by-word-translation', 'word_translation', 'en');
  wbw('english-wbw-transliteration', 'word_transliteration', 'tr');
  const morph = (dir, items, links, idCol, textExpr, field) => {
    const db = open(dir);
    const text = new Map(db.prepare(`SELECT id, ${textExpr} AS t FROM ${items}`).all().map((r) => [r.id, r.t]));
    for (const r of db.prepare(`SELECT ${idCol} AS id, word_location AS loc FROM ${links}`).all()) put(r.loc, field, text.get(r.id));
  };
  // Root letters come spaced out ("ر   س   و"); one space between letters is kept.
  morph('quran-word-roots', 'roots', 'root_words', 'root_id', "replace(replace(arabic_trilateral, '   ', ' '), '  ', ' ')", 'root');
  morph('word-lemma', 'lemmas', 'lemma_words', 'lemma_id', 'text', 'lemma');
  morph('word-stem', 'stems', 'stem_words', 'stem_id', 'text', 'stem');
  fs.writeFileSync(path.join(out, 'word-data.json'), JSON.stringify(words));
  const n = Object.keys(words).length;
  const count = (f) => Object.values(words).filter((w) => w[f]).length;
  console.log(`word data: ${n} words; ur ${count('ur')}, en ${count('en')}, translit ${count('tr')}, root ${count('root')}, lemma ${count('lemma')}, stem ${count('stem')}`);
}

// Scripts and fonts: copied as they are.
for (const [dir, name] of [
  ['uthmani-word-by-word', 'uthmani'],
  ['uthmani-simple-word-by-word', 'uthmani-simple'],
  ['imlaei-script-word-by-word', 'imlaei'],
  ['indopak-word-by-word', 'indopak'],
]) {
  const d = path.join(srcDir, dir);
  const f = fs.readdirSync(d).find((x) => x.endsWith('.db'));
  fs.copyFileSync(path.join(d, f), path.join(outRoot, 'qul/scripts', `${name}-word-by-word.db`));
}
for (const [dir, name] of [['me-quran-font', 'me-quran.ttf'], ['digital-khatt-v2-font', 'digital-khatt-v2.otf']]) {
  const d = path.join(srcDir, dir);
  const f = fs.readdirSync(d).find((x) => /\.(ttf|otf)$/.test(x));
  fs.copyFileSync(path.join(d, f), path.join(outRoot, 'fonts', name));
}
console.log('scripts and fonts copied');
