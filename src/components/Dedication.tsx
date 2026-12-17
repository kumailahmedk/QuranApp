import { useEffect, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '../i18n/strings';
import { usePalette } from '../theme/usePalette';

/** How long the dedication stays on screen when the app opens. A tap closes it sooner. */
const SHOW_MS = 2800;

/** The dedication text, used on the opening screen and in Settings. */
export function DedicationText({ light }: { light?: boolean }) {
  const t = useT();
  const p = usePalette();
  const main = light ? '#FFFFFF' : p.text;
  const gold = light ? '#E3C27A' : p.gold;
  const soft = light ? 'rgba(255,255,255,0.82)' : p.quietText;
  return (
    <View style={styles.textBox}>
      <Text style={[styles.lead, { color: gold }]}>{t.dedicationLead}</Text>
      <Text style={[styles.relation, { color: soft }]}>{t.dedicationRelation}</Text>
      <Text style={[styles.name, { color: main }]}>{t.dedicationName}</Text>
      <View style={[styles.rule, { backgroundColor: gold }]} />
      <Text style={[styles.dua, { color: soft }]}>{t.dedicationDua}</Text>
    </View>
  );
}

/** Shown over the app for a moment each time it opens, then fades away. */
export function DedicationSplash() {
  const [visible, setVisible] = useState(true);
  const [opacity] = useState(() => new Animated.Value(1));

  const close = () =>
    Animated.timing(opacity, { toValue: 0, duration: 450, useNativeDriver: true }).start(() => setVisible(false));

  useEffect(() => {
    const timer = setTimeout(close, SHOW_MS);
    return () => clearTimeout(timer);
    // Runs once when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.splash, { opacity }]}>
      <Pressable style={styles.fill} onPress={close} accessibilityRole="button">
        <Image source={require('../../assets/splash-icon.png')} style={styles.emblem} resizeMode="contain" />
        <DedicationText light />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splash: { backgroundColor: '#0D5A48', zIndex: 100 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  emblem: { width: 170, height: 170, marginBottom: 28 },
  textBox: { alignItems: 'center' },
  lead: { fontSize: 22, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  relation: { fontSize: 16, textAlign: 'center' },
  name: { fontSize: 26, fontWeight: '700', textAlign: 'center', marginTop: 4, lineHeight: 40 },
  rule: { width: 90, height: 2, borderRadius: 1, marginVertical: 14 },
  dua: { fontSize: 15, lineHeight: 26, textAlign: 'center', maxWidth: 320 },
});
