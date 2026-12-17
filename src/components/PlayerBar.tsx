import { useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { RecitationEntry } from '../content/types';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

const REPEAT_STEPS = [1, 3, 5, 10];
const SPEED_STEPS = [0.75, 1, 1.25, 1.5];

export function PlayerBar({
  qariName,
  nowLabel,
  active,
  playing,
  loading,
  recitations,
  onPlay,
  onToggle,
  onStop,
  onQariChange,
}: {
  qariName: string;
  /** "Surah · ayah" being recited, or null when nothing plays. */
  nowLabel: string | null;
  active: boolean;
  playing: boolean;
  loading: boolean;
  recitations: RecitationEntry[];
  onPlay: () => void;
  onToggle: () => void;
  onStop: () => void;
  onQariChange: () => void;
}) {
  const t = useT();
  const p = usePalette();
  const s = useSettings();
  const [picking, setPicking] = useState(false);

  const nextRepeat = () => {
    const i = REPEAT_STEPS.indexOf(s.repeatAyah);
    s.set({ repeatAyah: REPEAT_STEPS[(i + 1) % REPEAT_STEPS.length] });
  };
  const nextSpeed = () => {
    const i = SPEED_STEPS.indexOf(s.playbackRate);
    s.set({ playbackRate: SPEED_STEPS[(i + 1) % SPEED_STEPS.length] });
  };

  return (
    <View style={[styles.bar, { backgroundColor: p.card, borderColor: p.gold }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? t.pause : t.play}
        onPress={active ? onToggle : onPlay}
        style={[styles.play, { backgroundColor: p.accent }]}
      >
        {loading ? (
          <ActivityIndicator color={p.accentText} />
        ) : (
          <Text style={[styles.playIcon, { color: p.accentText }]}>{playing ? '❚❚' : '▶'}</Text>
        )}
      </Pressable>

      <Pressable accessibilityRole="button" onPress={() => setPicking(true)} style={styles.middle}>
        <Text numberOfLines={1} style={[styles.name, { color: p.text }]}>
          {qariName} ▾
        </Text>
        <Text numberOfLines={1} style={{ color: nowLabel ? p.accent : p.quietText, fontSize: 12, fontWeight: nowLabel ? '700' : '400' }}>
          {nowLabel ?? t.tapToPlay}
        </Text>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={t.speed} onPress={nextSpeed} style={[styles.chip, { borderColor: p.cardBorder }]}>
        <Text style={{ color: p.accent, fontWeight: '700', fontSize: 13 }}>{s.playbackRate}×</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t.repeat} onPress={nextRepeat} style={[styles.chip, { borderColor: p.cardBorder }]}>
        <Text style={{ color: p.accent, fontWeight: '700', fontSize: 13 }}>↻{s.repeatAyah}</Text>
      </Pressable>
      {active ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t.stop} onPress={onStop} style={styles.small} hitSlop={6}>
          <Text style={{ color: p.quietText, fontSize: 18 }}>■</Text>
        </Pressable>
      ) : null}

      {picking ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setPicking(false)}>
          <Pressable style={styles.backdrop} onPress={() => setPicking(false)} />
          <View style={[styles.sheet, { backgroundColor: p.background, direction: s.language === 'ur' ? 'rtl' : 'ltr' }]}>
            <View style={[styles.handle, { backgroundColor: p.cardBorder }]} />
            <Text style={[styles.sheetTitle, { color: p.text }]}>{t.chooseQariTitle}</Text>
            <FlatList
              data={recitations}
              keyExtractor={(r) => r.id}
              renderItem={({ item: r }) => {
                const on = r.id === s.reciterId;
                return (
                  <Pressable
                    onPress={() => {
                      setPicking(false);
                      if (!on) {
                        onStop();
                        s.set({ reciterId: r.id });
                        onQariChange();
                      }
                    }}
                    style={[styles.row, { borderColor: on ? p.accent : p.cardBorder, backgroundColor: on ? p.ayahHighlight : p.card }]}
                  >
                    <Text style={{ color: p.text, fontWeight: '700', fontSize: 16 }}>{r.name[s.language]}</Text>
                    <Text style={{ color: p.quietText, fontSize: 13 }}>
                      {r.style === 'murattal' ? t.murattal : t.mujawwad} · {r.wordTimings ? t.wordHighlight : t.ayahHighlight}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1.5,
  },
  play: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  playIcon: { fontSize: 17, fontWeight: '700' },
  middle: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5 },
  small: { paddingHorizontal: 6, paddingVertical: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '70%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 10 },
  sheetTitle: { fontSize: 18, fontWeight: '700', marginBottom: 10 },
  row: { borderWidth: 1.5, borderRadius: 12, padding: 14, marginBottom: 8 },
});
