#!/usr/bin/env node
/**
 * Turns QUL translation / tafsir SQLite exports and the QUL mutashabihat export
 * into the JSON files that build-content.mjs reads.
 *
 *   node scripts/prepare-qul-text.mjs <folder with the unzipped QUL files> content-sources
 *
 * Only markup is removed (HTML tags, entities). The words are copied as they are.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [srcDir, outRoot] = process.argv.slice(2);
if (!srcDir || !outRoot) {
  console.error('usage: prepare-qul-text.mjs <qul folder> <content-sources>');
  process.exit(1);
}

const ENTITIES = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

/** HTML to plain text with paragraph breaks. */
export function htmlToText(html) {
  return String(html ?? '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Like htmlToText but keeps the spaces at the ends of a piece (used for text split around footnote marks). */
function inlineText(html) {
  const lead = /^\s/.test(html) ? ' ' : '';
  const trail = /\s$/.test(html) ? ' ' : '';
  const body = htmlToText(html);
  return body ? lead + body + trail : lead || trail;
}

const open = (f) => new DatabaseSync(f, { readOnly: true });
const find = (dir, re) => {
  const d = path.join(srcDir, dir);
  const f = fs.readdirSync(d).find((x) => re.test(x));
  if (!f) throw new Error(`No file matching ${re} in ${d}`);
  return path.join(d, f);
};

// ---------------------------------------------------------------- translations
// "simple": plain text per ayah. "chunks": text pieces with {"f": n} footnote markers plus a footnotes object.
const translations = [
  { id: 'jalandhari-ur', dir: 'fatah-muhammad-jalandhari', file: /simple\.db$/, kind: 'simple' },
  { id: 'mahmud-al-hasan-usmani-ur', dir: 'shaykh-al-hind-mahmud-al-hasan-with-tafsir-e-usmani', file: /chunks\.db$/, kind: 'chunks' },
  { id: 'junagarhi-ur', dir: 'maulana-muhammad-junagarhi', file: /chunks\.db$/, kind: 'chunks' },
  { id: 'maududi-ur', dir: 'tafheem-e-qur-an-syed-abu-ali-maududi', file: /chunks\.db$/, kind: 'chunks' },
  { id: 'taqi-usmani-en', dir: 'mufti-taqi-usmani', file: /simple\.db$/, kind: 'simple' },
  { id: 'saheeh-international-en', dir: 'saheeh-international', file: /chunks\.db$/, kind: 'chunks' },
];
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n) => String(n).split('').map((d) => SUP[Number(d)] ?? d).join('');

for (const t of translations) {
  const db = open(find(t.dir, t.file));
  const out = {};
  let notes = 0;
  for (const r of db.prepare('SELECT * FROM translation ORDER BY sura, ayah').all()) {
    const key = `${r.sura}:${r.ayah}`;
    if (t.kind === 'simple') {
      out[key] = htmlToText(r.text);
      continue;
    }
    const parts = JSON.parse(r.text);
    const text = (Array.isArray(parts) ? parts : [parts])
      // Pieces keep their own spaces; only tags are removed. A footnote mark always has a space after it.
      .map((p) => (typeof p === 'string' ? inlineText(p) : p && p.f != null ? `${sup(p.f)} ` : ''))
      .join('')
      .replace(/ {2,}/g, ' ')
      .trim();
    const f = r.footnotes ? JSON.parse(r.footnotes) : null;
    if (f && Object.keys(f).length) {
      const fn = {};
      for (const [k, v] of Object.entries(f)) fn[k] = `${sup(k)} ${htmlToText(v)}`;
      out[key] = { t: text, f: fn };
      notes += Object.keys(fn).length;
    } else out[key] = text;
  }
  db.close();
  fs.writeFileSync(path.join(outRoot, 'qul/translations', `${t.id}.json`), JSON.stringify(out));
  console.log(`translation ${t.id}: ${Object.keys(out).length} ayahs, ${notes} footnotes`);
}

// ---------------------------------------------------------------- tafsirs
// QUL stores one text per group of ayahs (from_ayah .. to_ayah). Written as "s:a-b" keys.
const tafsirs = [
  { id: 'ibn-kathir-ur', dir: 'tafsir-ibn-kathir-urdu' },
  { id: 'bayan-ul-quran-ur', dir: 'tafsir-bayan-ul-quran' },
  { id: 'as-saadi-ur', dir: 'tafsir-as-saadi-urdu' },
  { id: 'ibn-kathir-en', dir: 'tafsir-ibn-kathir-english' },
];
for (const t of tafsirs) {
  const db = open(find(t.dir, /\.db$/));
  const out = {};
  const seen = new Set();
  let covered = 0;
  for (const r of db.prepare('SELECT * FROM tafsir WHERE ayah_key = group_ayah_key ORDER BY rowid').all()) {
    const text = htmlToText(r.text);
    if (!text) continue;
    // ayah_keys lists every ayah of the group; a group can run across the end of a surah.
    const keys = String(r.ayah_keys || r.ayah_key).split(',').map((k) => k.trim().split(':').map(Number));
    const bySurah = new Map();
    for (const [s, a] of keys) bySurah.set(s, [...(bySurah.get(s) ?? []), a]);
    for (const [s, list] of bySurah) {
      for (const a of list) {
        if (seen.has(`${s}:${a}`)) console.warn(`  ! ${t.id}: ${s}:${a} is in more than one group (${r.group_ayah_key}); the later group is used`);
        seen.add(`${s}:${a}`);
      }
      const lo = Math.min(...list), hi = Math.max(...list);
      if (hi - lo + 1 !== list.length) throw new Error(`${t.id}: group ${r.group_ayah_key} has a gap`);
      out[lo === hi ? `${s}:${lo}` : `${s}:${lo}-${hi}`] = text;
      covered += list.length;
    }
  }
  db.close();
  fs.writeFileSync(path.join(outRoot, 'qul/tafsirs', `${t.id}.json`), JSON.stringify(out));
  console.log(`tafsir ${t.id}: ${Object.keys(out).length} groups covering ${covered} ayahs`);
}

// ---------------------------------------------------------------- mutashabihat
const mDir = path.join(srcDir, 'mutashabihat');
if (fs.existsSync(path.join(mDir, 'phrases.json'))) {
  fs.copyFileSync(path.join(mDir, 'phrases.json'), path.join(outRoot, 'qul/mutashabihat/phrases.json'));
  const n = Object.keys(JSON.parse(fs.readFileSync(path.join(mDir, 'phrases.json'), 'utf8'))).length;
  console.log(`mutashabihat: ${n} phrases`);
}
