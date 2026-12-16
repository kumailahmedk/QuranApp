#!/usr/bin/env node
// End-to-end test of the content pipeline with the synthetic fixture:
// builds packs, then checks them the same way the app does, then checks
// that tampering and unreviewed content are refused.
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nacl from 'tweetnacl';

import { openDb } from './sqlite.mjs';

const out = path.resolve('dist-content-test');
const cfg = 'content-sources/fixture/content.config.json';
const key = 'content-keys/test-secret.key';
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
const build = (...extra) =>
  spawnSync('node', ['scripts/build-content.mjs', '--config', cfg, '--out', out, '--key', key, ...extra], { encoding: 'utf8' });

execFileSync('node', ['scripts/make-test-fixture.mjs'], { stdio: 'inherit' });

// 1. A non-draft build of unreviewed content must stop.
const strict = build();
check(strict.status !== 0 && /missing source|missing reviewedBy|missing .*reviewedBy/.test(strict.stderr), 'unreviewed content is refused without --draft');

// 2. Draft build succeeds.
const draft = build('--draft');
check(draft.status === 0, 'draft build succeeds');
if (draft.status !== 0) {
  console.error(draft.stdout, draft.stderr);
  process.exit(1);
}

// 3. Verify signature and fingerprints the way the app does.
const text = fs.readFileSync(path.join(out, 'manifest.json'), 'utf8');
const sig = Buffer.from(fs.readFileSync(path.join(out, 'manifest.sig'), 'utf8'), 'hex');
const pub = Buffer.from(fs.readFileSync('content-keys/test-public.key', 'utf8'), 'hex');
check(nacl.sign.detached.verify(Buffer.from(text, 'utf8'), sig, pub), 'manifest signature verifies');
const tampered = text.replace('"draft": true', '"draft": false');
check(!nacl.sign.detached.verify(Buffer.from(tampered, 'utf8'), sig, pub), 'edited manifest fails the signature check');

const m = JSON.parse(text);
const files = [...m.mushafs.flatMap((x) => [x.db, ...(x.font ? [x.font] : []), ...(x.pageFonts ?? [])]), ...m.recitations.map((x) => x.db), ...m.translations.map((x) => x.db)];
for (const f of files) {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f.file))).digest('hex');
  check(sha === f.sha256, `fingerprint matches for ${f.file}`);
}

// 4. Pack contents.
const mdb = openDb(path.join(out, m.mushafs[0].db.file), { readonly: true });
check(mdb.prepare('SELECT COUNT(*) n FROM words').get().n === 22, 'all 22 fixture words copied');
check(mdb.prepare("SELECT value FROM meta WHERE key='basmallah'").get().value === 'w1 w2 w3', 'bismillah taken from 1:1 without the ayah marker');
check(mdb.prepare('SELECT start_page FROM surahs WHERE number=2').get().start_page === 2, 'surah 2 starts on page 2');
check(mdb.prepare('SELECT position FROM words WHERE id=6').get().position === 2, 'word positions come from word keys');
check(m.mushafs[0].hasTajweed === true, 'matching tajweed script accepted');
check(m.mushafs[0].lines === 13 && m.mushafs[0].layoutName === 'Synthetic test layout', 'lines and name read from the QUL info table');
mdb.close();

const glyph = m.mushafs.find((x) => x.id === 'test-glyph');
check(glyph?.rendering === 'page-fonts' && glyph.pageFonts?.length === 2 && !glyph.font, 'page-font layout gets one verified font per page');
check(glyph?.colourFont === true && glyph.script === 'madani', 'colour-font and script flags carried into the manifest');
const gdb = openDb(path.join(out, glyph.db.file), { readonly: true });
check(gdb.prepare("SELECT value FROM meta WHERE key='basmallahPage'").get().value === '1', 'Bismillah page recorded for glyph fonts');
gdb.close();
const tdb = openDb(path.join(out, m.translations[0].db.file), { readonly: true });
check(tdb.prepare('SELECT tafseer FROM ayahs WHERE surah=1 AND ayah=2').get().tafseer !== null, 'ranged tafseer key reaches every ayah in the range');
tdb.close();
const rdb = openDb(path.join(out, m.recitations[0].db.file), { readonly: true });
check(rdb.prepare('SELECT url FROM audio WHERE surah=2').get().url === 'https://example.invalid/002.mp3', 'audio URL template filled');
check(rdb.prepare('SELECT COUNT(*) n FROM segments').get().n === 22, 'every word has a timing');
rdb.close();

// 5. A tajweed script whose letters differ from the plain script must stop the build.
const tj = openDb('content-sources/fixture/script-tajweed.db');
tj.prepare("UPDATE words SET text = 'CHANGED' WHERE word_index = 1").run();
tj.close();
const bad = build('--draft');
check(bad.status !== 0 && /tajweed words do not match/.test(bad.stderr), 'altered tajweed text is refused');

// 5b. A config whose line count disagrees with the QUL info table must stop the build.
execFileSync('node', ['scripts/make-test-fixture.mjs']);
const cfgJson = JSON.parse(fs.readFileSync(cfg, 'utf8'));
cfgJson.mushafs[0].lines = 15;
fs.writeFileSync(cfg, JSON.stringify(cfgJson));
const wrongLines = build('--draft');
check(wrongLines.status !== 0 && /QUL file says 13/.test(wrongLines.stderr), 'line count that contradicts the QUL file is refused');

// 5c. A missing page font must stop the build.
execFileSync('node', ['scripts/make-test-fixture.mjs']);
fs.rmSync('content-sources/fixture/page-fonts/p2.ttf');
const noFont = build('--draft');
check(noFont.status !== 0 && /Font not found/.test(noFont.stderr), 'missing page font is refused');

// 6. A word placed on two lines must stop the build.
execFileSync('node', ['scripts/make-test-fixture.mjs']);
const ly = openDb('content-sources/fixture/layout.db');
ly.prepare('UPDATE pages SET first_word_id = 4 WHERE page_number = 1 AND line_number = 3').run();
ly.close();
const dup = build('--draft');
check(dup.status !== 0 && /more than one line/.test(dup.stderr), 'a word on two lines is refused');

execFileSync('node', ['scripts/make-test-fixture.mjs']);
console.log(failures ? `\n${failures} check(s) failed` : '\nAll content pipeline checks passed');
process.exit(failures ? 1 : 0);
