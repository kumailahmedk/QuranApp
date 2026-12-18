#!/usr/bin/env node
/**
 * Builds signed, verified content packs for the app from authentic source files.
 *
 *   node scripts/build-content.mjs --config content-sources/content.config.json --out dist-content
 *
 * Rules this script enforces (it stops with an error rather than ship doubtful content):
 *  - Quran text is copied from the source script files exactly; nothing is typed or edited.
 *  - Every word in the script appears on exactly one line of the layout.
 *  - Tajweed-tagged text must match the plain text letter for letter once tags are removed.
 *  - Every pack must name its source and its reviewer, and translations a licence reference,
 *    unless --draft is given. Draft manifests are refused by release builds of the app.
 *  - A full build must contain all 114 surahs and 6236 ayahs.
 *  - Each pack gets a SHA-256 fingerprint and the manifest is signed with Ed25519.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nacl from 'tweetnacl';

import { openDb } from './sqlite.mjs';

// ---------------------------------------------------------------- args
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const DRAFT = args.includes('--draft');
const configPath = path.resolve(arg('config', 'content-sources/content.config.json'));
const outDir = path.resolve(arg('out', 'dist-content'));
const keyPath = path.resolve(arg('key', 'content-keys/secret.key'));
const baseDir = path.dirname(configPath);
const src = (p) => path.resolve(baseDir, p);

const TOTAL_SURAHS = 114;
const TOTAL_AYAHS = 6236;

class BuildError extends Error {}
const fail = (msg) => {
  throw new BuildError(msg);
};
const warn = (msg) => console.warn(`  ! ${msg}`);
const log = (msg) => console.log(msg);

// ---------------------------------------------------------------- helpers
const sha256File = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const readJson = (file) => JSON.parse(fs.readFileSync(src(file), 'utf8'));

function finalise(tmpFile, id, ext) {
  const sha = sha256File(tmpFile);
  const name = `${id}.${sha.slice(0, 12)}.${ext}`;
  fs.renameSync(tmpFile, path.join(outDir, name));
  return { file: name, sha256: sha, size: fs.statSync(path.join(outDir, name)).size };
}

function provenance(entry, kind) {
  const p = {
    source: entry.source ?? '',
    reviewedBy: entry.reviewedBy ?? '',
    reviewedOn: entry.reviewedOn ?? '',
    ...(entry.licenseRef ? { licenseRef: entry.licenseRef } : {}),
  };
  const missing = [];
  if (!p.source) missing.push('source');
  if (!p.reviewedBy) missing.push('reviewedBy');
  if (!p.reviewedOn) missing.push('reviewedOn');
  const needsLicence = kind === 'translation' || entry.rendering === 'page-fonts' || entry.licenseRequired;
  if (needsLicence && !p.licenseRef) missing.push('licenseRef');
  if (missing.length) {
    const msg = `${kind} "${entry.id}" is missing ${missing.join(', ')}`;
    if (DRAFT) warn(`${msg} (allowed only because of --draft)`);
    else fail(`${msg}. Content must be reviewed (and licensed) before release, or build with --draft.`);
  }
  return p;
}

function columns(db, table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
}
function pick(cols, options, what) {
  const found = options.find((o) => cols.includes(o));
  if (!found) fail(`Could not find a ${what} column (tried ${options.join(', ')}); columns are ${cols.join(', ')}`);
  return found;
}
function parseKey(key) {
  const [s, a, w] = String(key).split(':').map(Number);
  return { surah: s, ayah: a, word: Number.isFinite(w) ? w : null };
}

/** Ayah-number markers (Arabic-Indic digits and end-of-ayah ornaments) are not part of the Bismillah. */
const AYAH_MARKER = /^[\s٠-٩۰-۹۝﴾﴿۞]+$/;
const stripTajweed = (s) => s.replace(/<\/?rule[^>]*>/g, '');

// ---------------------------------------------------------------- word scripts
/** Scripts are shared by several layouts, so each is read once per build. Callers get their own copies. */
const wordsCache = new Map();
function readWords(dbFile) {
  if (!wordsCache.has(dbFile)) wordsCache.set(dbFile, readWordsUncached(dbFile));
  return wordsCache.get(dbFile).map((w) => ({ ...w }));
}

function readWordsUncached(dbFile) {
  const db = openDb(src(dbFile), { readonly: true });
  const cols = columns(db, 'words');
  const idCol = pick(cols, ['word_index', 'id', 'word_id'], 'word id');
  const keyCol = cols.includes('word_key') ? 'word_key' : cols.includes('location') ? 'location' : null;
  const textCol = pick(cols, ['text', 'text_indopak', 'text_qpc_nastaleeq', 'text_uthmani'], 'word text');
  const surahCol = pick(cols, ['surah', 'surah_number', 'chapter_id'], 'surah');
  const ayahCol = pick(cols, ['ayah', 'ayah_number', 'verse_number'], 'ayah');
  const rows = db
    .prepare(
      `SELECT ${idCol} AS id, ${surahCol} AS surah, ${ayahCol} AS ayah, ${textCol} AS text${
        keyCol ? `, ${keyCol} AS key` : ''
      } FROM words ORDER BY ${idCol}`,
    )
    .all();
  db.close();
  return rows;
}

// ---------------------------------------------------------------- mushaf pack
function buildMushaf(entry) {
  log(`Mushaf ${entry.id}`);
  const prov = provenance(entry, 'mushaf');

  const rendering = entry.rendering ?? 'font';
  if (!['font', 'page-fonts'].includes(rendering)) fail(`Unknown rendering "${rendering}" for ${entry.id}`);
  if (!['indopak', 'madani'].includes(entry.script)) fail(`Set "script" to "indopak" or "madani" for ${entry.id}`);

  const layoutDb = openDb(src(entry.layoutDb), { readonly: true });
  // QUL layout files carry an `info` table: name, number_of_pages, lines_per_page, font_name.
  const hasInfo = layoutDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='info'").get();
  const info = hasInfo ? layoutDb.prepare('SELECT * FROM info LIMIT 1').get() ?? {} : {};
  const declaredLines = Number(entry.lines ?? info.lines_per_page);
  if (!declaredLines) fail(`Lines per page unknown for ${entry.id}: set "lines" or use a QUL file with an info table`);
  if (entry.lines && info.lines_per_page && Number(info.lines_per_page) !== Number(entry.lines)) {
    fail(`${entry.id}: config says ${entry.lines} lines but the QUL file says ${info.lines_per_page}`);
  }
  if (info.font_name) log(`  QUL layout "${info.name ?? ''}" pairs with font: ${info.font_name}`);
  const lcols = columns(layoutDb, 'pages');
  const L = {
    page: pick(lcols, ['page_number', 'page'], 'page'),
    line: pick(lcols, ['line_number', 'line'], 'line'),
    type: pick(lcols, ['line_type', 'type'], 'line type'),
    centered: pick(lcols, ['is_centered', 'centered'], 'centered'),
    first: pick(lcols, ['first_word_id', 'first_word'], 'first word'),
    last: pick(lcols, ['last_word_id', 'last_word'], 'last word'),
    surah: pick(lcols, ['surah_number', 'surah'], 'surah'),
  };
  const lines = layoutDb
    .prepare(
      `SELECT ${L.page} AS page, ${L.line} AS line, ${L.type} AS type, ${L.centered} AS centered,
              ${L.first} AS first, ${L.last} AS last, ${L.surah} AS surah
         FROM pages ORDER BY ${L.page}, ${L.line}`,
    )
    .all();
  layoutDb.close();

  const words = readWords(entry.scriptDb);
  const byId = new Map(words.map((w) => [w.id, w]));

  // Word positions inside each ayah.
  const counter = new Map();
  for (const w of words) {
    const k = `${w.surah}:${w.ayah}`;
    const parsed = w.key ? parseKey(w.key) : null;
    const n = (counter.get(k) ?? 0) + 1;
    counter.set(k, n);
    w.position = parsed?.word ?? n;
  }

  // Optional tajweed script: must equal the plain text once the tags are removed.
  let tajweed = null;
  if (entry.tajweedScriptDb) {
    tajweed = new Map(readWords(entry.tajweedScriptDb).map((w) => [w.id, w.text]));
    let mismatches = 0;
    for (const w of words) {
      const tagged = tajweed.get(w.id);
      if (tagged == null || stripTajweed(tagged) !== w.text) {
        mismatches++;
        if (mismatches <= 5) warn(`tajweed text differs from plain text for word ${w.id} (${w.surah}:${w.ayah})`);
      }
    }
    if (mismatches > 0) {
      fail(`${mismatches} tajweed words do not match the plain script. Use a tajweed script made for the same text.`);
    }
  }

  // Layout checks: line types, word ranges, each word on exactly one line.
  const seen = new Uint8Array((words.at(-1)?.id ?? 0) + 1);
  const pages = new Set();
  let maxLinesOnPage = 0;
  const perPage = new Map();
  for (const l of lines) {
    pages.add(l.page);
    perPage.set(l.page, (perPage.get(l.page) ?? 0) + 1);
    if (!['ayah', 'surah_name', 'basmallah'].includes(l.type)) fail(`Unknown line type "${l.type}" on page ${l.page}`);
    if (l.type === 'ayah') {
      if (l.first == null || l.last == null) fail(`Ayah line without words on page ${l.page} line ${l.line}`);
      for (let id = l.first; id <= l.last; id++) {
        if (!byId.has(id)) fail(`Page ${l.page} line ${l.line} points to word ${id}, which is not in the script`);
        if (seen[id]) fail(`Word ${id} appears on more than one line (page ${l.page})`);
        seen[id] = 1;
      }
    }
  }
  for (const n of perPage.values()) maxLinesOnPage = Math.max(maxLinesOnPage, n);
  const unplaced = words.filter((w) => !seen[w.id]).length;
  if (unplaced) fail(`${unplaced} words of the script are not placed on any line`);
  if (maxLinesOnPage > declaredLines) fail(`A page has ${maxLinesOnPage} lines but the mushaf is declared as ${declaredLines}-line`);
  if (info.number_of_pages && Number(info.number_of_pages) !== pages.size) {
    (DRAFT ? warn : fail)(`${entry.id}: QUL info says ${info.number_of_pages} pages but the layout has ${pages.size}`);
  }

  const ayahCount = new Set(words.map((w) => `${w.surah}:${w.ayah}`)).size;
  const surahCount = new Set(words.map((w) => w.surah)).size;
  if (ayahCount !== TOTAL_AYAHS || surahCount !== TOTAL_SURAHS) {
    const msg = `script has ${surahCount} surahs and ${ayahCount} ayahs (expected ${TOTAL_SURAHS} and ${TOTAL_AYAHS})`;
    if (DRAFT) warn(msg);
    else fail(msg);
  }

  // Page of every word, for surah and para start pages.
  const pageOfWord = new Map();
  for (const l of lines) if (l.type === 'ayah') for (let id = l.first; id <= l.last; id++) pageOfWord.set(id, l.page);
  const firstWordOfAyah = new Map();
  for (const w of words) {
    const k = `${w.surah}:${w.ayah}`;
    if (!firstWordOfAyah.has(k)) firstWordOfAyah.set(k, w.id);
  }
  const pageOfAyah = (key) => pageOfWord.get(firstWordOfAyah.get(key));

  // Surah names from the metadata file.
  const namesRaw = readJson(entry.surahNamesJson);
  const nameList = Array.isArray(namesRaw)
    ? namesRaw
    : Object.entries(namesRaw).map(([k, v]) => ({ id: Number(k), ...(typeof v === 'object' ? v : { name: v }) }));
  const names = new Map(
    nameList.map((n) => [
      Number(n.id ?? n.number ?? n.surah_number),
      {
        ar: n.name_arabic ?? n.arabic ?? n.name_ar ?? n.name ?? '',
        en: n.name_simple ?? n.transliteration ?? n.name_en ?? n.name_complex ?? n.name ?? '',
      },
    ]),
  );

  // Bismillah taken from the script (by default the words of 1:1), never typed by hand.
  const bKey = entry.basmallahFrom ?? '1:1';
  const { surah: bs, ayah: ba } = parseKey(bKey);
  const basmallah = words
    .filter((w) => w.surah === bs && w.ayah === ba && !AYAH_MARKER.test(w.text))
    .map((w) => w.text)
    .join(' ');
  if (!basmallah) fail(`Could not take the Bismillah from ${bKey}`);

  // Write the pack.
  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE lines (page INTEGER, line INTEGER, type TEXT, centered INTEGER, first_word INTEGER, last_word INTEGER, surah INTEGER,
                        PRIMARY KEY (page, line));
    CREATE TABLE words (id INTEGER PRIMARY KEY, surah INTEGER, ayah INTEGER, position INTEGER, text TEXT NOT NULL, text_tajweed TEXT);
    CREATE INDEX words_ayah ON words (surah, ayah);
    CREATE TABLE surahs (number INTEGER PRIMARY KEY, name_ar TEXT, name_en TEXT, start_page INTEGER);
    CREATE TABLE juz (juz INTEGER PRIMARY KEY, start_page INTEGER);
  `);
  const insMeta = out.prepare('INSERT INTO meta VALUES (?, ?)');
  const insLine = out.prepare('INSERT INTO lines VALUES (?, ?, ?, ?, ?, ?, ?)');
  const insWord = out.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?, ?)');
  const insSurah = out.prepare('INSERT INTO surahs VALUES (?, ?, ?, ?)');
  const insJuz = out.prepare('INSERT INTO juz VALUES (?, ?)');

  out.transaction(() => {
    insMeta.run('basmallah', basmallah);
    // Glyph fonts only hold the shapes for their own page, so the Bismillah is drawn
    // with the font of the page where its source ayah sits.
    insMeta.run('basmallahPage', String(pageOfAyah(bKey) ?? 1));
    insMeta.run('source', prov.source);
    insMeta.run('reviewedBy', prov.reviewedBy);
    insMeta.run('reviewedOn', prov.reviewedOn);
    for (const l of lines)
      insLine.run(l.page, l.line, l.type, l.centered ? 1 : 0, l.type === 'ayah' ? l.first : null, l.type === 'ayah' ? l.last : null, l.surah ?? null);
    for (const w of words) insWord.run(w.id, w.surah, w.ayah, w.position, w.text, tajweed ? tajweed.get(w.id) : null);
    for (const s of [...new Set(words.map((w) => w.surah))].sort((a, b) => a - b)) {
      const n = names.get(s);
      if (!n) fail(`No name for surah ${s} in ${entry.surahNamesJson}`);
      insSurah.run(s, n.ar, n.en, pageOfAyah(`${s}:1`) ?? null);
    }
    if (entry.juzJson) {
      const raw = readJson(entry.juzJson);
      const list = Array.isArray(raw) ? raw : Object.entries(raw).map(([k, v]) => ({ juz: Number(k), ...(typeof v === 'object' ? v : { first_verse_key: v }) }));
      for (const j of list) {
        const n = Number(j.juz ?? j.juz_number ?? j.id);
        const first = j.first_verse_key ?? j.first_verse ?? Object.keys(j.verse_mapping ?? {})[0]?.concat(':1');
        const page = first ? pageOfAyah(first) : null;
        if (!page) fail(`Could not find the start page of para ${n}`);
        insJuz.run(n, page);
      }
    }
  })();
  out.close();

  const db = finalise(tmp, entry.id, 'db');
  const copyFont = (file, id) => {
    const from = src(file);
    if (!fs.existsSync(from)) fail(`Font not found: ${from}`);
    const ext = path.extname(from).slice(1).toLowerCase();
    if (!['ttf', 'otf'].includes(ext)) fail(`${from}: phones need .ttf or .otf fonts (not ${ext})`);
    const t = path.join(outDir, `${id}.font.tmp`);
    fs.copyFileSync(from, t);
    return finalise(t, id, ext);
  };

  let font;
  let pageFonts;
  if (rendering === 'font') {
    if (!entry.font) fail(`${entry.id}: set "font" (one font for the whole mushaf)`);
    font = copyFont(entry.font, `${entry.id}-font`);
  } else {
    if (!entry.pageFontDir) fail(`${entry.id}: set "pageFontDir" (folder with p1.ttf … pN.ttf)`);
    const pattern = entry.pageFontPattern ?? 'p{page}.ttf';
    const lastPage = Math.max(...pages);
    pageFonts = [];
    for (let pg = 1; pg <= lastPage; pg++) {
      pageFonts.push(copyFont(path.join(entry.pageFontDir, pattern.replace('{page}', String(pg))), `${entry.id}-p${pg}`));
    }
  }
  log(`  ${pages.size} pages, ${words.length} words, ${ayahCount} ayahs, ${rendering === 'font' ? '1 font' : `${pageFonts.length} page fonts`}`);

  return {
    id: entry.id,
    layoutName: entry.layoutName ?? info.name ?? entry.id,
    script: entry.script,
    lines: declaredLines,
    name: entry.name,
    // Name of the script and font (the khat), so the picker can group one layout's khats together.
    ...(entry.khat ? { khat: entry.khat } : {}),
    pages: pages.size,
    rendering,
    hasTajweed: !!tajweed,
    colourFont: !!entry.colourFont,
    db,
    ...(font ? { font } : {}),
    ...(pageFonts ? { pageFonts } : {}),
    ...prov,
  };
}

// ---------------------------------------------------------------- recitation pack
function normaliseTimings(raw) {
  // Returns [{ surah, ayah, from, to, segments, url }]
  const out = [];
  const push = (key, v, url) => {
    const { surah, ayah } = parseKey(key ?? `${v.surah ?? v.surah_number}:${v.ayah ?? v.ayah_number}`);
    out.push({
      surah,
      ayah,
      from: Number(v.timestamp_from ?? v.from ?? 0),
      to: Number(v.timestamp_to ?? v.to ?? 0),
      segments: Array.isArray(v.segments) ? v.segments : [],
      url: v.audio_url ?? url ?? null,
    });
  };
  const files = raw?.audio_files ?? (Array.isArray(raw) && raw[0]?.timestamps ? raw : null);
  if (files) {
    for (const f of files) for (const ts of f.timestamps ?? []) push(ts.verse_key, ts, f.audio_url);
  } else if (Array.isArray(raw)) {
    for (const v of raw) push(null, v);
  } else {
    for (const [k, v] of Object.entries(raw)) push(k, v);
  }
  return out;
}

function buildRecitation(entry) {
  log(`Recitation ${entry.id}`);
  const prov = provenance(entry, 'recitation');
  const items = normaliseTimings(readJson(entry.segmentsJson));
  if (!items.length) fail(`No timings found in ${entry.segmentsJson}`);
  const base = entry.segmentPositionBase ?? 1;

  const urls = new Map();
  for (const it of items) if (it.url && !urls.has(it.surah)) urls.set(it.surah, it.url);
  const surahs = [...new Set(items.map((i) => i.surah))].sort((a, b) => a - b);
  for (const s of surahs) {
    if (!urls.has(s)) {
      if (!entry.audioUrlTemplate) fail(`No audio URL for surah ${s}; add audioUrlTemplate`);
      urls.set(
        s,
        entry.audioUrlTemplate.replace('{surah3}', String(s).padStart(3, '0')).replace('{surah}', String(s)),
      );
    }
  }

  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`
    CREATE TABLE audio (surah INTEGER PRIMARY KEY, url TEXT NOT NULL);
    CREATE TABLE ayahs (surah INTEGER, ayah INTEGER, from_ms INTEGER, to_ms INTEGER, PRIMARY KEY (surah, ayah));
    CREATE TABLE segments (surah INTEGER, ayah INTEGER, position INTEGER, start_ms INTEGER, end_ms INTEGER);
    CREATE INDEX segments_surah ON segments (surah, start_ms);
  `);
  const insA = out.prepare('INSERT INTO audio VALUES (?, ?)');
  const insY = out.prepare('INSERT INTO ayahs VALUES (?, ?, ?, ?)');
  const insS = out.prepare('INSERT INTO segments VALUES (?, ?, ?, ?, ?)');
  let segCount = 0;
  out.transaction(() => {
    for (const s of surahs) insA.run(s, urls.get(s));
    for (const it of items) {
      if (it.to && it.to < it.from) fail(`Timing for ${it.surah}:${it.ayah} ends before it starts`);
      insY.run(it.surah, it.ayah, it.from, it.to);
      for (const seg of it.segments) {
        // [position, start, end]; some exports add a fourth value, which is ignored.
        const [pos, start, end] = seg;
        if (![pos, start, end].every(Number.isFinite)) continue;
        insS.run(it.surah, it.ayah, pos - base + 1, start, end);
        segCount++;
      }
    }
  })();
  out.close();
  const ayahs = items.length;
  if (ayahs !== TOTAL_AYAHS) (DRAFT ? warn : fail)(`recitation ${entry.id} has timings for ${ayahs} ayahs (expected ${TOTAL_AYAHS})`);
  log(`  ${surahs.length} surahs, ${ayahs} ayahs, ${segCount} word timings`);
  return {
    id: entry.id,
    name: entry.name,
    style: entry.style ?? 'murattal',
    wordTimings: segCount > 0,
    db: finalise(tmp, entry.id, 'db'),
    ...prov,
  };
}

// ---------------------------------------------------------------- translation pack
function readAyahMap(file, kind) {
  const raw = readJson(file);
  const map = new Map();
  const put = (key, v) => {
    const text = typeof v === 'string' ? v : v.t ?? v.text ?? v.translation ?? null;
    if (text == null) fail(`No ${kind} text for ${key} in ${file}`);
    let notes = typeof v === 'object' ? v.f ?? v.footnotes ?? null : null;
    if (notes && typeof notes === 'object') notes = Object.values(notes).join('\n');
    // A key may cover a range, e.g. "2:1-5"; the same text is linked to each ayah.
    const m = String(key).match(/^(\d+):(\d+)(?:-(\d+))?$/);
    if (!m) fail(`Bad ayah key "${key}" in ${file}`);
    const [, s, a, b] = m;
    for (let ay = Number(a); ay <= Number(b ?? a); ay++) map.set(`${Number(s)}:${ay}`, { text, notes });
  };
  if (Array.isArray(raw)) for (const v of raw) put(`${v.surah ?? v.sura}:${v.ayah ?? v.aya}`, v);
  else for (const [k, v] of Object.entries(raw)) put(k, v);
  return map;
}

function buildTranslation(entry) {
  log(`Translation ${entry.id}`);
  const prov = provenance(entry, 'translation');
  const tr = readAyahMap(entry.json, 'translation');
  const tafseer = entry.tafseerJson ? readAyahMap(entry.tafseerJson, 'tafseer') : null;
  if (tr.size !== TOTAL_AYAHS) (DRAFT ? warn : fail)(`translation ${entry.id} has ${tr.size} ayahs (expected ${TOTAL_AYAHS})`);

  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`CREATE TABLE ayahs (surah INTEGER, ayah INTEGER, text TEXT NOT NULL, footnotes TEXT, tafseer TEXT,
                                PRIMARY KEY (surah, ayah));`);
  const ins = out.prepare('INSERT INTO ayahs VALUES (?, ?, ?, ?, ?)');
  out.transaction(() => {
    for (const [key, v] of tr) {
      const { surah, ayah } = parseKey(key);
      ins.run(surah, ayah, v.text, v.notes ?? null, tafseer?.get(key)?.text ?? null);
    }
  })();
  out.close();
  log(`  ${tr.size} ayahs${tafseer ? `, tafseer for ${tafseer.size}` : ''}`);
  return {
    id: entry.id,
    lang: entry.lang,
    name: entry.name,
    hasTafseer: !!tafseer,
    db: finalise(tmp, entry.id, 'db'),
    ...prov,
  };
}

// ---------------------------------------------------------------- tafsir pack
// A tafsir is chosen separately from the tarjuma. QUL writes one text for a group of ayahs,
// so the pack stores each text once and links every ayah to its group.
function buildTafsir(entry) {
  log(`Tafsir ${entry.id}`);
  const prov = provenance(entry, 'translation');
  const raw = readJson(entry.json);
  const groups = [];
  const ayahGroup = new Map();
  for (const [key, v] of Object.entries(raw)) {
    const text = typeof v === 'string' ? v : v?.text ?? v?.t ?? null;
    if (!text) fail(`No tafsir text for ${key} in ${entry.json}`);
    const m = String(key).match(/^(\d+):(\d+)(?:-(\d+))?$/);
    if (!m) fail(`Bad ayah key "${key}" in ${entry.json}`);
    const surah = Number(m[1]);
    const from = Number(m[2]);
    const to = Number(m[3] ?? m[2]);
    if (to < from) fail(`Range ${key} in ${entry.json} runs backwards`);
    const id = groups.length + 1;
    groups.push({ id, surah, from, to, text });
    for (let a = from; a <= to; a++) ayahGroup.set(`${surah}:${a}`, id);
  }
  if (ayahGroup.size !== TOTAL_AYAHS) (DRAFT ? warn : fail)(`tafsir ${entry.id} covers ${ayahGroup.size} ayahs (expected ${TOTAL_AYAHS})`);

  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`
    CREATE TABLE groups (id INTEGER PRIMARY KEY, surah INTEGER, from_ayah INTEGER, to_ayah INTEGER, text TEXT NOT NULL);
    CREATE TABLE ayahs (surah INTEGER, ayah INTEGER, group_id INTEGER, PRIMARY KEY (surah, ayah));
  `);
  const insG = out.prepare('INSERT INTO groups VALUES (?, ?, ?, ?, ?)');
  const insA = out.prepare('INSERT INTO ayahs VALUES (?, ?, ?)');
  out.transaction(() => {
    for (const g of groups) insG.run(g.id, g.surah, g.from, g.to, g.text);
    for (const [key, id] of ayahGroup) {
      const { surah, ayah } = parseKey(key);
      insA.run(surah, ayah, id);
    }
  })();
  out.close();
  log(`  ${groups.length} groups, ${ayahGroup.size} ayahs`);
  return { id: entry.id, lang: entry.lang, name: entry.name, db: finalise(tmp, entry.id, 'db'), ...prov };
}

// ---------------------------------------------------------------- mutashabihat pack
// QUL mutashabihat: phrases that repeat across the Quran, each with the word range in every ayah
// where it appears. Only positions are stored; the app shows the words from the reader's own mushaf.
function buildMutashabihat(entry, wordCounts) {
  log(`Mutashabihat ${entry.id}`);
  const prov = provenance(entry, 'mutashabihat');
  const phrases = readJson(entry.phrasesJson);
  const rows = [];
  const occ = [];
  let skipped = 0;
  for (const [id, ph] of Object.entries(phrases)) {
    const src = ph.source ?? {};
    const { surah: ss, ayah: sa } = parseKey(src.key ?? '');
    rows.push([Number(id), Number(ph.count ?? 0), Number(ph.surahs ?? 0), Number(ph.ayahs ?? 0), ss, sa, Number(src.from), Number(src.to)]);
    for (const [key, ranges] of Object.entries(ph.ayah ?? {})) {
      const { surah, ayah } = parseKey(key);
      const n = wordCounts.get(`${surah}:${ayah}`);
      if (!n) fail(`Mutashabihat phrase ${id}: ${key} is not an ayah`);
      for (const [from, to] of ranges) {
        // A range that does not fit the ayah is a fault in the source data: it is left out, never guessed.
        if (!(from >= 1 && to >= from && to <= n)) {
          warn(`mutashabihat phrase ${id}: words ${from}-${to} do not fit ${key} (${n} words); left out`);
          skipped++;
          continue;
        }
        occ.push([Number(id), surah, ayah, from, to]);
      }
    }
  }
  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`
    CREATE TABLE phrases (id INTEGER PRIMARY KEY, count INTEGER, surahs INTEGER, ayahs INTEGER,
                          src_surah INTEGER, src_ayah INTEGER, src_from INTEGER, src_to INTEGER);
    CREATE TABLE occurrences (phrase_id INTEGER, surah INTEGER, ayah INTEGER, from_pos INTEGER, to_pos INTEGER);
    CREATE INDEX occ_ayah ON occurrences (surah, ayah);
    CREATE INDEX occ_phrase ON occurrences (phrase_id);
  `);
  const insP = out.prepare('INSERT INTO phrases VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const insO = out.prepare('INSERT INTO occurrences VALUES (?, ?, ?, ?, ?)');
  out.transaction(() => {
    for (const r of rows) insP.run(...r);
    for (const o of occ) insO.run(...o);
  })();
  out.close();
  log(`  ${rows.length} phrases, ${occ.length} places${skipped ? `, ${skipped} left out` : ''}`);
  return { id: entry.id, name: entry.name, db: finalise(tmp, entry.id, 'db'), ...prov };
}

// ---------------------------------------------------------------- surah info pack
function buildSurahInfo(entry) {
  log(`Surah info ${entry.id}`);
  const prov = provenance(entry, 'translation');
  const raw = readJson(entry.json);
  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec('CREATE TABLE surahs (surah INTEGER PRIMARY KEY, short_text TEXT, text TEXT NOT NULL);');
  const ins = out.prepare('INSERT INTO surahs VALUES (?, ?, ?)');
  let n = 0;
  out.transaction(() => {
    for (const [k, v] of Object.entries(raw)) {
      const surah = Number(k);
      if (!(surah >= 1 && surah <= 114)) fail(`Bad surah number ${k} in ${entry.json}`);
      if (!v?.text) fail(`No text for surah ${k} in ${entry.json}`);
      ins.run(surah, v.short ?? null, v.text);
      n++;
    }
  })();
  out.close();
  if (n !== TOTAL_SURAHS) (DRAFT ? warn : fail)(`surah info ${entry.id} has ${n} surahs (expected ${TOTAL_SURAHS})`);
  log(`  ${n} surahs`);
  return { id: entry.id, lang: entry.lang, name: entry.name, db: finalise(tmp, entry.id, 'db'), ...prov };
}

// ---------------------------------------------------------------- transliteration pack
function buildTransliteration(entry) {
  log(`Transliteration ${entry.id}`);
  const prov = provenance(entry, 'translation');
  const map = readAyahMap(entry.json, 'transliteration');
  if (map.size !== TOTAL_AYAHS) (DRAFT ? warn : fail)(`transliteration ${entry.id} has ${map.size} ayahs (expected ${TOTAL_AYAHS})`);
  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec('CREATE TABLE ayahs (surah INTEGER, ayah INTEGER, text TEXT NOT NULL, PRIMARY KEY (surah, ayah));');
  const ins = out.prepare('INSERT INTO ayahs VALUES (?, ?, ?)');
  out.transaction(() => {
    for (const [key, v] of map) {
      const { surah, ayah } = parseKey(key);
      ins.run(surah, ayah, v.text);
    }
  })();
  out.close();
  log(`  ${map.size} ayahs`);
  return { id: entry.id, name: entry.name, db: finalise(tmp, entry.id, 'db'), ...prov };
}

// ---------------------------------------------------------------- word data pack
// Per word: meaning in Urdu and English, transliteration, root, lemma and stem.
function buildWordData(entry, wordCounts) {
  log(`Word data ${entry.id}`);
  const prov = provenance(entry, 'translation');
  const raw = readJson(entry.json);
  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`
    CREATE TABLE words (surah INTEGER, ayah INTEGER, position INTEGER, meaning_ur TEXT, meaning_en TEXT,
                        translit TEXT, root TEXT, lemma TEXT, stem TEXT, PRIMARY KEY (surah, ayah, position));
    CREATE INDEX words_root ON words (root);
  `);
  const ins = out.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  let n = 0;
  out.transaction(() => {
    for (const [k, v] of Object.entries(raw)) {
      const { surah, ayah, word } = parseKey(k);
      const max = wordCounts.get(`${surah}:${ayah}`);
      if (!max || !(word >= 1 && word <= max)) fail(`Word data ${k} is not a word of the Quran script`);
      ins.run(surah, ayah, word, v.ur ?? null, v.en ?? null, v.tr ?? null, v.root ?? null, v.lemma ?? null, v.stem ?? null);
      n++;
    }
  })();
  out.close();
  log(`  ${n} words`);
  return { id: entry.id, name: entry.name, db: finalise(tmp, entry.id, 'db'), ...prov };
}

// ---------------------------------------------------------------- script pack
// Another rasm of the same text (Uthmani, Imlaei, Indo-Pak...), for the tarjuma view and ayah sheet.
// Must use the same word numbering as the mushaf scripts.
function buildScript(entry, wordCounts) {
  log(`Script ${entry.id}`);
  const prov = provenance(entry, 'script');
  const words = readWords(entry.scriptDb);
  if (words.length !== [...wordCounts.values()].reduce((a, b) => a + b, 0)) fail(`Script ${entry.id} has ${words.length} words; the mushaf scripts have a different count`);
  const counter = new Map();
  for (const w of words) {
    const k = `${w.surah}:${w.ayah}`;
    const n = (counter.get(k) ?? 0) + 1;
    counter.set(k, n);
    w.position = w.key ? parseKey(w.key).word ?? n : n;
  }
  for (const [k, n] of counter) if (wordCounts.get(k) !== n) fail(`Script ${entry.id}: ${k} has ${n} words, the mushaf scripts have ${wordCounts.get(k)}`);
  const tmp = path.join(outDir, `${entry.id}.tmp.db`);
  fs.rmSync(tmp, { force: true });
  const out = openDb(tmp);
  out.exec(`CREATE TABLE words (id INTEGER PRIMARY KEY, surah INTEGER, ayah INTEGER, position INTEGER, text TEXT NOT NULL);
            CREATE INDEX words_ayah ON words (surah, ayah);`);
  const ins = out.prepare('INSERT INTO words VALUES (?, ?, ?, ?, ?)');
  out.transaction(() => {
    for (const w of words) ins.run(w.id, w.surah, w.ayah, w.position, w.text);
  })();
  out.close();
  let font;
  if (entry.font) {
    const from = src(entry.font);
    if (!fs.existsSync(from)) fail(`Font not found: ${from}`);
    const ext = path.extname(from).slice(1).toLowerCase();
    const t = path.join(outDir, `${entry.id}-font.tmp`);
    fs.copyFileSync(from, t);
    font = finalise(t, `${entry.id}-font`, ext);
  }
  log(`  ${words.length} words${font ? ', 1 font' : ', system font'}`);
  return { id: entry.id, name: entry.name, db: finalise(tmp, entry.id, 'db'), ...(font ? { font } : {}), ...prov };
}

// ---------------------------------------------------------------- main
/** Words per ayah, from the first mushaf's script (all QUL word-by-word scripts share word numbering). */
function wordCountsOf(config) {
  const first = config.mushafs?.[0];
  if (!first) fail('No mushaf in the config');
  const counts = new Map();
  for (const w of readWords(first.scriptDb)) {
    const k = `${w.surah}:${w.ayah}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

function main() {
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  if (!fs.existsSync(keyPath)) fail(`Signing key not found at ${keyPath}. Run: npm run content:keys`);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const manifest = {
    version: config.version ?? new Date().toISOString().slice(0, 10),
    generatedAt: new Date().toISOString(),
    draft: DRAFT,
    mushafs: (config.mushafs ?? []).map(buildMushaf),
    recitations: (config.recitations ?? []).map(buildRecitation),
    translations: (config.translations ?? []).map(buildTranslation),
    tafsirs: (config.tafsirs ?? []).map(buildTafsir),
    mutashabihat: config.mutashabihat ? buildMutashabihat(config.mutashabihat, wordCountsOf(config)) : null,
    surahInfo: (config.surahInfo ?? []).map(buildSurahInfo),
    transliteration: config.transliteration ? buildTransliteration(config.transliteration) : null,
    wordData: config.wordData ? buildWordData(config.wordData, wordCountsOf(config)) : null,
    scripts: (config.scripts ?? []).map((e) => buildScript(e, wordCountsOf(config))),
  };
  if (!manifest.mushafs.length) fail('No mushaf in the config');

  const text = JSON.stringify(manifest, null, 2);
  const secret = Buffer.from(fs.readFileSync(keyPath, 'utf8').trim(), 'hex');
  const sig = nacl.sign.detached(Buffer.from(text, 'utf8'), secret);
  fs.writeFileSync(path.join(outDir, 'manifest.json'), text);
  fs.writeFileSync(path.join(outDir, 'manifest.sig'), Buffer.from(sig).toString('hex'));

  log(`\nWrote ${outDir}${DRAFT ? ' (DRAFT: release builds will refuse it)' : ''}`);
  log('Upload every file in that folder to the CDN at contentBaseUrl.');
}

try {
  main();
} catch (e) {
  if (e instanceof BuildError) {
    console.error(`\nBuild stopped: ${e.message}`);
    process.exit(1);
  }
  throw e;
}
