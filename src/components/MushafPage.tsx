import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { parseTajweed } from '../content/tajweed';
import type { Line, Page, Word } from '../content/types';
import type { NowPlaying } from '../audio/useRecitation';
import { tajweedColors, type Palette } from '../theme/colors';

type Props = {
  page: Page;
  width: number;
  height: number;
  fontFamily: string | null;
  /** Glyph-font layouts show nonsense in any other font, so they wait for theirs. */
  fontRequired: boolean;
  basmallahFontFamily: string | null;
  linesPerPage: number;
  colour: boolean;
  fontScale: number;
  palette: Palette;
  playing: NowPlaying | null;
  selected: { surah: number; ayah: number } | null;
  hideText: boolean;
  revealed: Set<number>;
  surahName: (n: number) => string;
  basmallah: string | null;
  headerLeft: string;
  headerRight: string;
  onWordLongPress: (w: Word) => void;
  onLinePress: (line: number) => void;
  /** Faint ruled line under each line, like a printed mushaf. */
  lineMarks: boolean;
  /** Line numbers in the margin, for hifz. */
  lineNumbers: boolean;
};

const H_PAD = 10;
/** Room for line numbers in the margin. */
const NUM_W = 18;
const HEADER = 26;
const FOOTER = 24;

function WordText({
  word,
  colour,
  palette,
  fontFamily,
  fontSize,
  state,
  hidden,
}: {
  word: Word;
  colour: boolean;
  palette: Palette;
  fontFamily: string | null;
  fontSize: number;
  state: 'word' | 'ayah' | 'none';
  hidden: boolean;
}) {
  const runs = colour && word.tajweed ? parseTajweed(word.tajweed) : null;
  const bg = state === 'word' ? palette.wordHighlight : state === 'ayah' ? palette.ayahHighlight : undefined;
  return (
    <Text
      allowFontScaling={false}
      style={[
        styles.word,
        {
          fontFamily: fontFamily ?? undefined,
          fontSize,
          lineHeight: fontSize * 1.9,
          color: hidden ? 'transparent' : palette.text,
          backgroundColor: hidden ? palette.pageBorder : bg,
        },
      ]}
    >
      {runs && !hidden
        ? runs.map((r, i) => (
            <Text key={i} style={r.rule ? { color: tajweedColors[r.rule] ?? palette.text } : undefined}>
              {r.text}
            </Text>
          ))
        : word.text}
    </Text>
  );
}

function MushafPageInner(p: Props) {
  if (p.fontRequired && (!p.fontFamily || !p.basmallahFontFamily)) {
    return (
      <View style={[styles.waiting, { width: p.width, height: p.height, backgroundColor: p.palette.page }]}>
        <ActivityIndicator color={p.palette.accent} />
        <Text style={[styles.headerText, { color: p.palette.quietText, marginTop: 8 }]}>{p.page.page}</Text>
      </View>
    );
  }
  // Size lines by the layout's line count so short last pages keep the same type size.
  const lineCount = Math.max(p.linesPerPage, p.page.lines.length, 1);
  // The frame takes 2 × (border + padding) of height.
  const lineHeight = (p.height - HEADER - FOOTER - 16 - FRAME * 2) / lineCount;
  // Start from the line height, then let the reader scale it in Settings.
  const fontSize = Math.max(12, lineHeight * 0.5 * p.fontScale);

  const stateOf = (w: Word): 'word' | 'ayah' | 'none' => {
    if (p.playing && w.surah === p.playing.surah && w.ayah === p.playing.ayah) {
      return p.playing.position === w.position ? 'word' : 'ayah';
    }
    if (p.selected && w.surah === p.selected.surah && w.ayah === p.selected.ayah) return 'ayah';
    return 'none';
  };

  const renderLine = (line: Line) => {
    if (line.type === 'surah_name' && line.surah != null) {
      return (
        <View style={[styles.surahBox, { borderColor: p.palette.gold, backgroundColor: p.palette.ayahHighlight }]}>
          <Text style={[styles.ornament, { color: p.palette.gold }]}>۞</Text>
          <Text allowFontScaling={false} style={[styles.surahText, { color: p.palette.accent, fontSize: fontSize * 0.75 }]}>
            {p.surahName(line.surah)}
          </Text>
          <Text style={[styles.ornament, { color: p.palette.gold }]}>۞</Text>
        </View>
      );
    }
    if (line.type === 'basmallah') {
      return (
        <Text
          allowFontScaling={false}
          style={{ fontFamily: p.basmallahFontFamily ?? undefined, fontSize, color: p.palette.text, textAlign: 'center' }}
        >
          {p.basmallah ?? ''}
        </Text>
      );
    }
    const hidden = p.hideText && !p.revealed.has(line.line);
    return (
      <View
        style={[
          styles.lineRow,
          { justifyContent: line.centered ? 'center' : 'space-between', gap: line.centered ? fontSize * 0.3 : 0 },
        ]}
      >
        {line.words.map((w) => (
          <Pressable key={w.id} onLongPress={() => p.onWordLongPress(w)} delayLongPress={350}>
            <WordText
              word={w}
              colour={p.colour}
              palette={p.palette}
              fontFamily={p.fontFamily}
              fontSize={fontSize}
              state={stateOf(w)}
              hidden={hidden}
            />
          </Pressable>
        ))}
      </View>
    );
  };

  return (
    <View style={{ width: p.width, height: p.height, paddingHorizontal: H_PAD, backgroundColor: p.palette.background }}>
      <View style={[styles.header, { height: HEADER }]}>
        <Text style={[styles.headerText, { color: p.palette.accent }]}>{p.headerRight}</Text>
        <Text style={[styles.headerText, { color: p.palette.accent }]}>{p.headerLeft}</Text>
      </View>
      {/* Gold double frame, as in a printed mushaf. */}
      <View style={[styles.frameOuter, { borderColor: p.palette.gold, backgroundColor: p.palette.page }]}>
        <View style={[styles.frameInner, { borderColor: p.palette.pageBorder }]}>
          <View style={styles.body}>
            {p.page.lines.map((line, i) => {
              const ruled = p.lineMarks && i < p.page.lines.length - 1;
              return (
                <Pressable
                  key={line.line}
                  style={[
                    styles.line,
                    {
                      height: lineHeight,
                      paddingLeft: p.lineNumbers ? NUM_W : 0,
                      borderBottomWidth: ruled ? StyleSheet.hairlineWidth * 2 : 0,
                      borderColor: p.palette.ruleLine,
                    },
                  ]}
                  onPress={() => p.onLinePress(line.line)}
                  disabled={!p.hideText}
                >
                  {p.lineNumbers ? (
                    <Text allowFontScaling={false} style={[styles.lineNo, { color: p.palette.gold }]}>
                      {line.line}
                    </Text>
                  ) : null}
                  {renderLine(line)}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <View style={[styles.footer, { height: FOOTER }]}>
        <View style={[styles.pageBadge, { borderColor: p.palette.gold }]}>
          <Text style={[styles.headerText, { color: p.palette.text, fontWeight: '700' }]}>{p.page.page}</Text>
        </View>
      </View>
    </View>
  );
}

export const MushafPage = memo(MushafPageInner);

/** Border + padding of the page frame, on each side. */
const FRAME = 7;

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    direction: 'ltr',
  },
  headerText: { fontSize: 12, fontWeight: '600' },
  frameOuter: { flex: 1, borderWidth: 2, borderRadius: 6, padding: 3 },
  frameInner: { flex: 1, borderWidth: 1, borderRadius: 3, paddingHorizontal: 6 },
  body: { flex: 1, paddingVertical: 8, justifyContent: 'center' },
  lineNo: { position: 'absolute', left: 0, width: NUM_W - 4, textAlign: 'center', fontSize: 10, fontWeight: '700' },
  ornament: { fontSize: 14, marginHorizontal: 8 },
  pageBadge: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 1 },
  // Arabic runs right to left whatever the app language is.
  line: { justifyContent: 'center', direction: 'ltr' },
  lineRow: { flexDirection: 'row-reverse', alignItems: 'center' },
  word: { includeFontPadding: false, textAlignVertical: 'center', borderRadius: 4 },
  surahBox: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  surahText: { fontWeight: '600' },
  footer: { alignItems: 'center', justifyContent: 'center' },
  waiting: { alignItems: 'center', justifyContent: 'center' },
});
