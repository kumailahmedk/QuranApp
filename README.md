# Quran Majeed app (React Native, Expo)

Phase 1 MVP from the product plan:

- Onboarding: language (Urdu / English), any of the 11 QUL mushaf layouts (Indo-Pak 9, 13, 15, 16 lines and Madani 15 lines), colour or black-and-white pages, qari
- Mushaf reader: right-to-left page swiping, surah and para headers, contents, go to page, bookmarks, last page remembered per mushaf
- Qari audio with ayah and word highlighting, auto page turn, repeat an ayah 1/3/5/10 times, background playback
- Long-press any word: tarjuma, tafseer, play from here, bookmark, share
- Hifz self-test: hide the page and tap each line to reveal it
- Settings: language, mushaf, page style, night mode, text size, qari, tarjuma, and an "About and sources" list showing who reviewed each item
- No AI and no microphone. The app asks for no recording permission.

## Authentic content, by design

The app contains **no Quran text, tarjuma or tafseer**. All of it comes in content packs that you build from the authentic source files with `scripts/build-content.mjs`, and upload to your own server.

- The build copies text exactly from the source files. Nothing is typed by hand or generated.
- The build stops if a word is missing from the layout or appears twice, if the tajweed text differs from the plain text, if surahs or ayahs are missing, or if a pack has no named reviewer (and, for a translation, no licence reference).
- Every pack gets a SHA-256 fingerprint, and the list of packs (`manifest.json`) is signed with your private key.
- The app checks the signature and every fingerprint before it opens anything. If a file has been changed, it is deleted and not shown.
- Draft (unreviewed) content works only in development builds. Release builds refuse it.

## 1. Run the app

Needs **Node 22.13 or newer** (Expo SDK 58 and React Native 0.88 require it). With nvm:

```bash
nvm install 22
nvm use              # reads .nvmrc
npm install
npx expo run:android      # development build on a phone or emulator
```

Nothing in this project compiles native code during `npm install`. The content scripts use Node's built-in SQLite.

The app uses native modules (SQLite, audio, file system), so use a development build (`npx expo run:android`, or `npx eas-cli@latest build --profile development`), not Expo Go.

## 2. Create your signing key (once)

```bash
npm run content:keys
```

Copy the printed public key into `app.json` → `expo.extra.contentPublicKey`. Keep `content-keys/secret.key` private and backed up. Anyone holding it can publish content your app will trust.

## Supported mushaf layouts

Every layout that QUL offers as an SQLite download (https://qul.tarteel.ai/resources/mushaf-layout) is set up in `content-sources/content.config.example.json`:

| Pack id | QUL layout | Lines / pages | How it is drawn |
| --- | --- | --- | --- |
| indopak-9-gaba | Indopak 9 lines (Gaba) | 9 / 1890 | one font |
| indopak-13-qudratullah | Indopak 13 lines layout (Qudratullah) | 13 / 849 | one font |
| indopak-13-taj | Indopak 13 lines layout (Taj company) | 13 / 847 | one font |
| indopak-15-qudratullah | Indopak 15 lines layout (Qudratullah) | 15 / 610 | one font |
| kfgqpc-nastaleeq-15 | KFGQPC Nastaleeq 15 lines layout | 15 / 610 | one font |
| indopak-16-taj | Indopak 16 lines layout (Taj company) | 16 / 548 | one font |
| madani-qatar | Mushaf Qatar | 15 / 604 | one font |
| madani-digital-khatt-v2 | Digital Khatt (KFGQPC V2 1421H print) | 15 / 604 | one font |
| madani-qpc-v1 | KFGQPC V1 layout (1405H print) | 15 / 604 | a font for each page |
| madani-qpc-v2 | KFGQPC V2 layout (1421H print) | 15 / 604 | a font for each page |
| madani-qpc-v4-tajweed | KFGQPC V4 layout (1441H print) | 15 / 604 | a font for each page, tajweed colours built in |

Not included: the "Ligature Basd SVG Mushaf" (it is a ZIP of SVG images, not SQLite). The 14-line (Pak Company) and 17-line (Taj Company) layouts appear in QUL's layout editor but are not offered for download yet. When QUL publishes them, add an entry to the config; no app change is needed.

Notes:
- The builder reads lines per page, page count and name from the `info` table inside each QUL SQLite file, and stops if your config disagrees.
- **Page-font layouts** (V1, V2, V4): download the TTF set (p1.ttf … p604.ttf) and point `pageFontDir` at it. The app downloads each page's font when that page is opened, checks it against the signed manifest, and offers "Save every page for offline reading" in Settings. Phones need .ttf or .otf; WOFF files are refused.
- QUL lists the licence of the QPC page fonts as "not yet confirmed", so the builder requires a `licenseRef` for these three layouts. Get written permission from the King Fahd Complex (or confirm the licence) before release.
- Some layouts list no font on QUL (9-line Gaba, 13-line Qudratullah). The example config pairs them with the Indopak Nastaleeq font: have your hafiz confirm the pages match the printed copy.
- The KFGQPC V4 font draws its own tajweed colours (a colour font). Check it on both Android and iOS.

## 3. Collect the source files

Put them in `content-sources/` (this folder is git-ignored). Start by copying `content-sources/content.config.example.json` to `content-sources/content.config.json`.

| What | Where to get it |
| --- | --- |
| Mushaf layouts (SQLite) | https://qul.tarteel.ai/resources/mushaf-layout (free account needed) |
| Word-by-word scripts (SQLite) that each layout pairs with | QUL Quran scripts: IndoPak, QPC Nastaleeq, QPC Hafs, Digital Khatt, QPC V1/V2/V4 glyphs |
| Fonts | QUL fonts: Indopak Nastaleeq, KFGQPC Nastaleeq, QPC Hafs, Digital Khatt, QPC V1/V2/V4 page fonts (TTF) |
| Surah names, juz start ayahs (JSON) | QUL Quran metadata |
| Qari timings with segments (JSON) | QUL recitations marked "with segments", or the Quran Foundation API |
| Mufti Taqi Usmani tarjuma and tafseer (JSON) | Only from the publisher, with written permission |

Translation JSON can be `{"1:1": "text"}` or `{"1:1": {"t": "text", "f": {"1": "footnote"}}}`. A tafseer key may cover a range, such as `"2:1-5"`.

## 4. Build, review, publish

```bash
npm run content:build -- --config content-sources/content.config.json --out dist-content
```

1. Build with `--draft` first, and give the draft to your hafiz reviewers in a development build.
2. Once every page is checked against the printed mushaf, fill in `reviewedBy` and `reviewedOn` and build again without `--draft`.
3. Upload everything in `dist-content/` to your CDN, at the address you put in `app.json` → `expo.extra.contentBaseUrl`.
4. Set `expo.extra.reportEmail` to the reviewer's address, so the "Report a mistake" button works.

To test the pipeline without real data, run `npm run content:test`. It builds a **synthetic** dataset (placeholder words, not Quran text) and checks signing, fingerprints, and that bad input is refused.

## Project layout

```
src/app/            screens (Expo Router): onboarding, download, reader, contents, settings
src/components/     MushafPage, AyahSheet, PlayerBar, shared UI
src/content/        manifest verification, pack download and checks, SQLite queries
src/audio/          qari playback and word timing
src/i18n/           Urdu and English text
scripts/            content builder, key generator, pipeline test
```

## Checks

```bash
npm run typecheck
npx expo lint
npm run content:test
```

## Known limits of this first version

- **Page rendering** uses one text element per word in a justified row. Test it on real pages with the real font. If letters or marks shift on some phones, move the line renderer to React Native Skia, as the plan suggests.
- **Word highlighting** matches timing positions to word positions in the script. Check one surah per qari, because some timing files count the ayah-number marker as a word and some don't.
- **Tajweed colours** in `src/theme/colors.ts` must be confirmed by a qari against the printed colour mushaf you follow.
- **Mutashabihat** shows "coming in the next update". It is planned for phase 2.
- Not yet run on a phone. Typecheck, lint, the Android bundle build and the content tests all pass.
