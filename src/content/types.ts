/**
 * Content manifest published next to the content packs on the CDN.
 * It is signed (manifest.sig) by scripts/build-content.mjs, and every pack
 * is listed with its SHA-256 so the app can prove nothing was changed.
 */
export type PackFile = { file: string; sha256: string; size: number };

export type Provenance = {
  /** Where the content came from, e.g. "KFGQPC Indo-Pak Nastaleeq + QUL layout 23". */
  source: string;
  /** Name of the hafiz or scholar who checked it. Empty only in draft builds. */
  reviewedBy: string;
  reviewedOn: string;
  licenseRef?: string;
};

/**
 * How a mushaf's words are drawn:
 * - "font": Unicode text with one font for the whole mushaf (Indo-Pak, Nastaleeq, Digital Khatt, Qatar).
 * - "page-fonts": glyph codes with one font per page (KFGQPC V1, V2, V4 tajweed).
 */
export type MushafRendering = 'font' | 'page-fonts';

export type MushafEntry = Provenance & {
  id: string;
  /** QUL layout this pack was built from, e.g. "Indopak 13 lines layout (Taj company)". */
  layoutName: string;
  script: 'indopak' | 'madani';
  lines: number;
  name: { en: string; ur: string };
  /** The script and font (khat). Layouts offered in several khats share their name. */
  khat?: { en: string; ur: string };
  pages: number;
  rendering: MushafRendering;
  /** Tajweed colours come from tagged text (colour/B&W switch applies). */
  hasTajweed: boolean;
  /** Tajweed colours are built into the font itself (KFGQPC V4); no B&W option. */
  colourFont: boolean;
  db: PackFile;
  /** Present when rendering is "font". */
  font?: PackFile;
  /** Present when rendering is "page-fonts": pageFonts[page - 1]. */
  pageFonts?: PackFile[];
};

export type RecitationEntry = Provenance & {
  id: string;
  name: { en: string; ur: string };
  style: 'murattal' | 'mujawwad';
  wordTimings: boolean;
  db: PackFile;
};

export type TranslationEntry = Provenance & {
  id: string;
  lang: 'ur' | 'en';
  name: { en: string; ur: string };
  hasTafseer: boolean;
  db: PackFile;
};

/** A tafsir, chosen separately from the tarjuma. One text covers a group of ayahs. */
export type TafsirEntry = Provenance & {
  id: string;
  lang: 'ur' | 'en';
  name: { en: string; ur: string };
  db: PackFile;
};

/** Phrases that repeat across the Quran, stored as word positions only. */
export type MutashabihatEntry = Provenance & {
  id: string;
  name: { en: string; ur: string };
  db: PackFile;
};

/** Introduction to each surah (when and where it was revealed, its themes). */
export type SurahInfoEntry = Provenance & {
  id: string;
  lang: 'ur' | 'en';
  name: { en: string; ur: string };
  db: PackFile;
};

/** Ayah-by-ayah transliteration in Latin letters. */
export type TransliterationEntry = Provenance & {
  id: string;
  name: { en: string; ur: string };
  db: PackFile;
};

/** Per word: Urdu and English meaning, transliteration, root, lemma and stem. */
export type WordDataEntry = Provenance & {
  id: string;
  name: { en: string; ur: string };
  db: PackFile;
};

/** A Quran script (rasm) for the tarjuma view and ayah sheet, with the font that draws it (none = system font). */
export type ScriptEntry = Provenance & {
  id: string;
  name: { en: string; ur: string };
  db: PackFile;
  font?: PackFile;
};

export type Manifest = {
  version: string;
  generatedAt: string;
  draft: boolean;
  mushafs: MushafEntry[];
  recitations: RecitationEntry[];
  translations: TranslationEntry[];
  /** Missing in manifests built before tafsirs were added. */
  tafsirs?: TafsirEntry[];
  mutashabihat?: MutashabihatEntry | null;
  surahInfo?: SurahInfoEntry[];
  transliteration?: TransliterationEntry | null;
  wordData?: WordDataEntry | null;
  scripts?: ScriptEntry[];
};

export type LineType = 'ayah' | 'surah_name' | 'basmallah';

export type Word = {
  id: number;
  surah: number;
  ayah: number;
  position: number;
  text: string;
  /** Tajweed-tagged text, e.g. "<rule class=ghunnah>نّ</rule>". Null if the pack has none. */
  tajweed: string | null;
};

export type Line = {
  line: number;
  type: LineType;
  centered: boolean;
  surah: number | null;
  words: Word[];
};

export type Page = { page: number; lines: Line[] };

export type Surah = { number: number; nameAr: string; nameEn: string; startPage: number };
