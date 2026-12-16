import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

const REPEAT_STEPS = [1, 3, 5, 10];

export function PlayerBar({
  qariName,
  active,
  playing,
  loading,
  onPlay,
  onToggle,
  onStop,
}: {
  qariName: string;
  active: boolean;
  playing: boolean;
  loading: boolean;
  onPlay: () => void;
  onToggle: () => void;
  onStop: () => void;
}) {
  const t = useT();
  const p = usePalette();
  const repeatAyah = useSettings((s) => s.repeatAyah);
  const set = useSettings((s) => s.set);

  const nextRepeat = () => {
    const i = REPEAT_STEPS.indexOf(repeatAyah);
    set({ repeatAyah: REPEAT_STEPS[(i + 1) % REPEAT_STEPS.length] });
  };

  return (
    <View style={[styles.bar, { backgroundColor: p.card, borderColor: p.cardBorder }]}>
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
      <Text numberOfLines={1} style={[styles.name, { color: p.text }]}>
        {qariName}
      </Text>
      <Pressable accessibilityRole="button" onPress={nextRepeat} style={styles.small}>
        <Text style={{ color: p.accent, fontWeight: '600' }}>
          {t.repeat} ×{repeatAyah}
        </Text>
      </Pressable>
      {active ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t.stop} onPress={onStop} style={styles.small}>
          <Text style={{ color: p.quietText, fontSize: 18 }}>■</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  playIcon: { fontSize: 16, fontWeight: '700' },
  name: { flex: 1, fontSize: 15 },
  small: { paddingHorizontal: 8, paddingVertical: 6 },
});
