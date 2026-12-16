import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isRtl } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

/** Screen wrapper: background colour, safe areas and right-to-left layout for Urdu. */
export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const p = usePalette();
  const language = useSettings((s) => s.language);
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: p.background }]}>
      <View style={[styles.flex, { direction: isRtl(language) ? 'rtl' : 'ltr' }, style]}>{children}</View>
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  const p = usePalette();
  return <Text style={[styles.title, { color: p.text }]}>{children}</Text>;
}

export function Hint({ children }: { children: ReactNode }) {
  const p = usePalette();
  return <Text style={[styles.hint, { color: p.quietText }]}>{children}</Text>;
}

export function OptionCard({
  title,
  subtitle,
  selected,
  disabled,
  onPress,
  children,
}: {
  title: string;
  subtitle?: string;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: p.card,
          borderColor: selected ? p.accent : p.cardBorder,
          borderWidth: selected ? 2 : 1,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Text style={[styles.cardTitle, { color: p.text }]}>{title}</Text>
      {subtitle ? <Text style={[styles.cardSub, { color: p.quietText }]}>{subtitle}</Text> : null}
      {children}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  kind = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'secondary';
}) {
  const p = usePalette();
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: primary ? p.accent : 'transparent',
          borderColor: p.accent,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonText, { color: primary ? p.accentText : p.accent }]}>{label}</Text>
    </Pressable>
  );
}

export function Loading({ label }: { label: string }) {
  const p = usePalette();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={p.accent} />
      <Text style={[styles.hint, { color: p.quietText, marginTop: 12 }]}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8, textAlign: 'auto' },
  hint: { fontSize: 15, lineHeight: 22, marginBottom: 16, textAlign: 'auto' },
  card: { borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 17, fontWeight: '600', textAlign: 'auto' },
  cardSub: { fontSize: 14, marginTop: 4, textAlign: 'auto' },
  button: { borderRadius: 12, borderWidth: 1.5, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  buttonText: { fontSize: 17, fontWeight: '600' },
});
