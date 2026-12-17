import { memo, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { NowPlaying } from '../audio/useRecitation';
import { getTranslation, type AyahTranslation } from '../content/db';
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
  pageNo: { textAlign: 'center', fontSize: 12, marginTop: 4 },
});
