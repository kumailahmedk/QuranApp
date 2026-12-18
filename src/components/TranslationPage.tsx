import { memo, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { NowPlaying } from '../audio/useRecitation';
import { getAyahWords, getTranslation, getTransliteration, type AyahTranslation } from '../content/db';
import { parseTajweed } from '../content/tajweed';
import type { Page, TranslationEntry, Word } from '../content/types';
import { tajweedColors, type Palette } from '../theme/colors';

type Props = {
  page: Page;
  width: number;
  height: number;
  fontFamily: string | null;
  /** Glyph-font layouts show nonsense in any other font, so they wait for theirs. */
  fontRequired: boolean;
  colour: boolean;
  fontScale: number;
  palette: Palette;
  playing: NowPlaying | null;
  translation: TranslationEntry | undefined;
  translationInstalled: boolean;
  notInstalledText: string;
  surahName: (n: number) => string;
  ayahLabel: string;
  headerLeft: string;
  headerRight: string;
  onAyahPress: (a: { surah: number; ayah: number }) => void;
  /** Transliteration pack file, when shown. */
  translitFile: string | null;
  /** Chosen Quran script pack and its font; null = the mushaf's own words. */
  scriptFile: string | null;
  scriptFont: string | undefined;
};

type AyahBlock = { surah: number; ayah: number; words: Word[] };

/** The ayahs of one mushaf page, each in Arabic with its tarjuma underneath. */
function TranslationPageInner(p: Props) {
  // Ayahs in page order; an ayah that starts on the previous page shows the part on this page.
  const blocks = useMemo(() => {
    const out: AyahBlock[] = [];
    for (const w of p.page.lines.flatMap((l) => l.words)) {
      const last = out[out.length - 1];
      if (last && last.surah === w.surah && last.ayah === w.ayah) last.words.push(w);
      else out.push({ surah: w.surah, ayah: w.ayah, words: [w] });
    }
    return out;
  }, [p.page]);

  const file = p.translation && p.translationInstalled ? p.translation.db.file : null;
  const key = file ? `${file}/${p.page.page}` : null;
  const [loaded, setLoaded] = useState<{ key: string; map: Map<string, AyahTranslation | null> } | null>(null);
  const texts = loaded && loaded.key === key ? loaded.map : null;

  // Transliteration and the chosen script, per ayah on this page.
  const extraKey = `${p.translitFile ?? ''}|${p.scriptFile ?? ''}|${p.page.page}`;
  const [extra, setExtra] = useState<{
    key: string;
    translit: Map<string, string | null>;
    script: Map<string, string>;
  } | null>(null);
  const extras = extra && extra.key === extraKey ? extra : null;
  useEffect(() => {
    if (!p.translitFile && !p.scriptFile) return;
    let cancelled = false;
    (async () => {
      const translit = new Map<string, string | null>();
      const script = new Map<string, string>();
      for (const b of blocks) {
        const k = `${b.surah}:${b.ayah}`;
        if (p.translitFile) translit.set(k, await getTransliteration(p.translitFile, b.surah, b.ayah).catch(() => null));
        if (p.scriptFile) {
          // Only the words that sit on this page, by position.
          const positions = new Set(b.words.map((w) => w.position));
          const words = await getAyahWords(p.scriptFile, b.surah, b.ayah).catch(() => []);
          script.set(k, words.filter((w) => positions.has(w.position)).map((w) => w.text).join(' '));
        }
      }
      if (!cancelled) setExtra({ key: extraKey, translit, script });
    })();
    return () => {
      cancelled = true;
    };
  }, [extraKey, blocks, p.translitFile, p.scriptFile]);

  useEffect(() => {
    if (!file || !key) return;
    let cancelled = false;
    Promise.all(
      blocks.map(async (b) => [`${b.surah}:${b.ayah}`, await getTranslation(file, b.surah, b.ayah).catch(() => null)] as const),
    ).then((pairs) => !cancelled && setLoaded({ key, map: new Map(pairs) }));
    return () => {
      cancelled = true;
    };
  }, [file, key, blocks]);

  const fontSize = Math.round(24 * p.fontScale);
  const rtl = p.translation?.lang === 'ur';
  const waitingForFont = p.fontRequired && !p.fontFamily;

  return (
    <View style={{ width: p.width, height: p.height, backgroundColor: p.palette.page }}>
      <View style={styles.header}>
        <Text style={[styles.headerText, { color: p.palette.quietText }]}>{p.headerRight}</Text>
        <Text style={[styles.headerText, { color: p.palette.quietText }]}>{p.headerLeft}</Text>
      </View>
      {waitingForFont ? (
        <ActivityIndicator color={p.palette.accent} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {blocks.map((b) => {
            const k = `${b.surah}:${b.ayah}`;
            const playing = p.playing?.surah === b.surah && p.playing?.ayah === b.ayah;
            const tr = texts?.get(k);
            return (
              <Pressable
                key={k}
                onPress={() => p.onAyahPress({ surah: b.surah, ayah: b.ayah })}
                style={[
                  styles.block,
                  { borderColor: p.palette.cardBorder, backgroundColor: playing ? p.palette.ayahHighlight : p.palette.card },
                ]}
              >
                <Text style={[styles.ref, { color: p.palette.accent }]}>
                  {p.surahName(b.surah)} · {p.ayahLabel} {b.ayah}
                </Text>
                {p.scriptFile ? (
                  <Text
                    allowFontScaling={false}
                    style={[styles.arabic, { fontFamily: p.scriptFont, fontSize, lineHeight: fontSize * 1.9, color: p.palette.text }]}
                  >
                    {extras?.script.get(k) ?? ''}
                  </Text>
                ) : (
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.arabic,
                    { fontFamily: p.fontFamily ?? undefined, fontSize, lineHeight: fontSize * 1.9, color: p.palette.text },
                  ]}
                >
                  {b.words.map((w, i) => {
                    const runs = p.colour && w.tajweed ? parseTajweed(w.tajweed) : null;
                    const wordPlaying = playing && p.playing?.position === w.position;
                    return (
                      <Text key={w.id} style={wordPlaying ? { backgroundColor: p.palette.wordHighlight } : undefined}>
                        {i > 0 ? ' ' : ''}
                        {runs
                          ? runs.map((r, j) => (
                              <Text key={j} style={r.rule ? { color: tajweedColors[r.rule] ?? p.palette.text } : undefined}>
                                {r.text}
                              </Text>
                            ))
                          : w.text}
                      </Text>
                    );
                  })}
                </Text>
                )}
                {extras?.translit.get(k) ? (
                  <Text style={[styles.translit, { color: p.palette.accent }]}>{extras.translit.get(k)}</Text>
                ) : null}
                <View style={[styles.divider, { backgroundColor: p.palette.cardBorder }]} />
                {!file ? (
                  <Text style={[styles.tr, { color: p.palette.quietText }]}>{p.notInstalledText}</Text>
                ) : !texts ? (
                  <ActivityIndicator color={p.palette.accent} />
                ) : (
                  <Text
                    style={[
                      styles.tr,
                      { color: p.palette.text, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' },
                    ]}
                  >
                    {tr?.text ?? ''}
                  </Text>
                )}
              </Pressable>
            );
          })}
          <Text style={[styles.pageNo, { color: p.palette.quietText }]}>{p.page.page}</Text>
        </ScrollView>
      )}
    </View>
  );
}

export const TranslationPage = memo(TranslationPageInner);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, height: 26, alignItems: 'center' },
  headerText: { fontSize: 12 },
  content: { paddingHorizontal: 12, paddingBottom: 24 },
  block: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, marginBottom: 10 },
  ref: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  arabic: { textAlign: 'right', writingDirection: 'rtl' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 10 },
  tr: { fontSize: 17, lineHeight: 30 },
  translit: { fontSize: 14, fontStyle: 'italic', lineHeight: 22, marginTop: 4 },
  pageNo: { textAlign: 'center', fontSize: 12, marginTop: 4 },
});
