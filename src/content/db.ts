import * as SQLite from 'expo-sqlite';

import { packDir } from './packs';
import type { Line, LineType, Page, Surah, Word } from './types';

const cache = new Map<string, Promise<SQLite.SQLiteDatabase>>();

function packDirPath(): string {
  return decodeURIComponent(packDir.uri.replace(/^file:\/\//, '')).replace(/\/$/, '');
}

/** Opens a verified pack read-only. Packs are never written to by the app. */
export function openPack(file: string): Promise<SQLite.SQLiteDatabase> {
  let db = cache.get(file);
  if (!db) {
    db = SQLite.openDatabaseAsync(file, { useNewConnection: true }, packDirPath());
    cache.set(file, db);
  }
  return db;
}

// ---------- mushaf pack ----------

type LineRow = {
  line: number;
  type: LineType;
  centered: number;
  first_word: number | null;
  last_word: number | null;
  surah: number | null;
};

type WordRow = {
  id: number;
  surah: number;
  ayah: number;
  position: number;
  text: string;
  text_tajweed: string | null;
};

const toWord = (r: WordRow): Word => ({
  id: r.id,
  surah: r.surah,
  ayah: r.ayah,
  position: r.position,
  text: r.text,
  tajweed: r.text_tajweed,
});

export async function getPage(file: string, page: number): Promise<Page> {
  const db = await openPack(file);
  const lines = await db.getAllAsync<LineRow>(
    'SELECT line, type, centered, first_word, last_word, surah FROM lines WHERE page = ? ORDER BY line',
    page,
  );
  const ids = lines.filter((l) => l.first_word != null && l.last_word != null);
  const words =
    ids.length === 0
      ? []
      : await db.getAllAsync<WordRow>(
          'SELECT id, surah, ayah, position, text, text_tajweed FROM words WHERE id BETWEEN ? AND ? ORDER BY id',
          Math.min(...ids.map((l) => l.first_word!)),
          Math.max(...ids.map((l) => l.last_word!)),
        );

  const out: Line[] = lines.map((l) => ({
    line: l.line,
    type: l.type,
    centered: l.centered === 1,
    surah: l.surah,
    words:
      l.first_word == null || l.last_word == null
        ? []
        : words.filter((w) => w.id >= l.first_word! && w.id <= l.last_word!).map(toWord),
  }));
  return { page, lines: out };
}

export async function getSurahs(file: string): Promise<Surah[]> {
  const db = await openPack(file);
  const rows = await db.getAllAsync<{ number: number; name_ar: string; name_en: string; start_page: number }>(
    'SELECT number, name_ar, name_en, start_page FROM surahs ORDER BY number',
  );
  return rows.map((r) => ({ number: r.number, nameAr: r.name_ar, nameEn: r.name_en, startPage: r.start_page }));
}

export async function getJuzStarts(file: string): Promise<{ juz: number; startPage: number }[]> {
  const db = await openPack(file);
  const rows = await db.getAllAsync<{ juz: number; start_page: number }>(
    'SELECT juz, start_page FROM juz ORDER BY juz',
  );
  return rows.map((r) => ({ juz: r.juz, startPage: r.start_page }));
}

/** The Bismillah text, taken from the source script itself (never typed by hand). */
export async function getMeta(file: string, key: string): Promise<string | null> {
  const db = await openPack(file);
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

/** Page that holds a given ayah, used for auto page turning during playback. */
export async function pageOfAyah(file: string, surah: number, ayah: number): Promise<number | null> {
  const db = await openPack(file);
  const row = await db.getFirstAsync<{ page: number }>(
    `SELECT l.page AS page FROM words w
       JOIN lines l ON w.id BETWEEN l.first_word AND l.last_word
      WHERE w.surah = ? AND w.ayah = ? ORDER BY w.id LIMIT 1`,
    surah,
    ayah,
  );
  return row?.page ?? null;
}

// ---------- recitation pack ----------

export type AyahTiming = { surah: number; ayah: number; fromMs: number; toMs: number };
export type WordTiming = { ayah: number; position: number; startMs: number; endMs: number };

export async function getSurahAudio(
  file: string,
  surah: number,
): Promise<{ url: string; ayahs: AyahTiming[]; words: WordTiming[] } | null> {
  const db = await openPack(file);
  const audio = await db.getFirstAsync<{ url: string }>('SELECT url FROM audio WHERE surah = ?', surah);
  if (!audio) return null;
  const ayahs = await db.getAllAsync<{ ayah: number; from_ms: number; to_ms: number }>(
    'SELECT ayah, from_ms, to_ms FROM ayahs WHERE surah = ? ORDER BY ayah',
    surah,
  );
  const words = await db.getAllAsync<{ ayah: number; position: number; start_ms: number; end_ms: number }>(
    'SELECT ayah, position, start_ms, end_ms FROM segments WHERE surah = ? ORDER BY start_ms',
    surah,
  );
  return {
    url: audio.url,
    ayahs: ayahs.map((a) => ({ surah, ayah: a.ayah, fromMs: a.from_ms, toMs: a.to_ms })),
    words: words.map((w) => ({ ayah: w.ayah, position: w.position, startMs: w.start_ms, endMs: w.end_ms })),
  };
}

// ---------- translation pack ----------

export type AyahTranslation = { text: string; footnotes: string | null; tafseer: string | null };

export async function getTranslation(
  file: string,
  surah: number,
  ayah: number,
): Promise<AyahTranslation | null> {
  const db = await openPack(file);
  return db.getFirstAsync<AyahTranslation>(
    'SELECT text, footnotes, tafseer FROM ayahs WHERE surah = ? AND ayah = ?',
    surah,
    ayah,
  );
}

// ---------- tafsir pack ----------

export type AyahTafsir = { text: string; surah: number; fromAyah: number; toAyah: number };

/** The tafsir text that covers an ayah, with the range of ayahs it explains together. */
export async function getTafsir(file: string, surah: number, ayah: number): Promise<AyahTafsir | null> {
  const db = await openPack(file);
  const row = await db.getFirstAsync<{ text: string; surah: number; from_ayah: number; to_ayah: number }>(
    `SELECT g.text AS text, g.surah AS surah, g.from_ayah AS from_ayah, g.to_ayah AS to_ayah
       FROM ayahs a JOIN groups g ON g.id = a.group_id
      WHERE a.surah = ? AND a.ayah = ?`,
    surah,
    ayah,
  );
  return row ? { text: row.text, surah: row.surah, fromAyah: row.from_ayah, toAyah: row.to_ayah } : null;
}

// ---------- mutashabihat pack ----------

export type PhrasePlace = { surah: number; ayah: number; from: number; to: number };
export type SimilarPhrase = {
  id: number;
  count: number;
  surahs: number;
  /** Where the phrase sits in the ayah the reader opened. */
  here: PhrasePlace;
  /** Every other place it appears, in mushaf order. */
  others: PhrasePlace[];
};

/** Phrases of this ayah that also appear elsewhere in the Quran. */
export async function getSimilarPhrases(file: string, surah: number, ayah: number): Promise<SimilarPhrase[]> {
  const db = await openPack(file);
  const here = await db.getAllAsync<{ phrase_id: number; from_pos: number; to_pos: number; count: number; surahs: number }>(
    `SELECT o.phrase_id, o.from_pos, o.to_pos, p.count, p.surahs
       FROM occurrences o JOIN phrases p ON p.id = o.phrase_id
      WHERE o.surah = ? AND o.ayah = ?
      ORDER BY o.from_pos, o.to_pos DESC`,
    surah,
    ayah,
  );
  const out: SimilarPhrase[] = [];
  for (const h of here) {
    const rows = await db.getAllAsync<{ surah: number; ayah: number; from_pos: number; to_pos: number }>(
      'SELECT surah, ayah, from_pos, to_pos FROM occurrences WHERE phrase_id = ? ORDER BY surah, ayah, from_pos',
      h.phrase_id,
    );
    out.push({
      id: h.phrase_id,
      count: h.count,
      surahs: h.surahs,
      here: { surah, ayah, from: h.from_pos, to: h.to_pos },
      others: rows
        .filter((r) => !(r.surah === surah && r.ayah === ayah && r.from_pos === h.from_pos))
        .map((r) => ({ surah: r.surah, ayah: r.ayah, from: r.from_pos, to: r.to_pos })),
    });
  }
  return out;
}

/** The words of an ayah, from the reader's own mushaf pack, so phrases show in the chosen script. */
export async function getAyahWords(mushafFile: string, surah: number, ayah: number): Promise<{ position: number; text: string }[]> {
  const db = await openPack(mushafFile);
  return db.getAllAsync<{ position: number; text: string }>(
    'SELECT position, text FROM words WHERE surah = ? AND ayah = ? ORDER BY position',
    surah,
    ayah,
  );
}

// ---------- surah info pack ----------

export type SurahInfo = { surah: number; short: string | null; text: string };

export async function getSurahInfo(file: string, surah: number): Promise<SurahInfo | null> {
  const db = await openPack(file);
  const row = await db.getFirstAsync<{ surah: number; short_text: string | null; text: string }>(
    'SELECT surah, short_text, text FROM surahs WHERE surah = ?',
    surah,
  );
  return row ? { surah: row.surah, short: row.short_text, text: row.text } : null;
}

// ---------- transliteration pack ----------

export async function getTransliteration(file: string, surah: number, ayah: number): Promise<string | null> {
  const db = await openPack(file);
  const row = await db.getFirstAsync<{ text: string }>('SELECT text FROM ayahs WHERE surah = ? AND ayah = ?', surah, ayah);
  return row?.text ?? null;
}

// ---------- word data pack ----------

export type WordInfo = {
  position: number;
  meaningUr: string | null;
  meaningEn: string | null;
  translit: string | null;
  root: string | null;
  lemma: string | null;
  stem: string | null;
};

/** Meaning, transliteration and morphology for every word of an ayah, in order. */
export async function getAyahWordInfo(file: string, surah: number, ayah: number): Promise<WordInfo[]> {
  const db = await openPack(file);
  const rows = await db.getAllAsync<{
    position: number;
    meaning_ur: string | null;
    meaning_en: string | null;
    translit: string | null;
    root: string | null;
    lemma: string | null;
    stem: string | null;
  }>('SELECT position, meaning_ur, meaning_en, translit, root, lemma, stem FROM words WHERE surah = ? AND ayah = ? ORDER BY position', surah, ayah);
  return rows.map((r) => ({
    position: r.position,
    meaningUr: r.meaning_ur,
    meaningEn: r.meaning_en,
    translit: r.translit,
    root: r.root,
    lemma: r.lemma,
    stem: r.stem,
  }));
}

/** How many times a root occurs in the Quran (from the same pack). */
export async function getRootCount(file: string, root: string): Promise<number> {
  const db = await openPack(file);
  const row = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM words WHERE root = ?', root);
  return row?.c ?? 0;
}
