import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { mushafGroups } from '../content/store';
import type { Manifest, MushafEntry } from '../content/types';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

/**
 * Every layout in the manifest, grouped by script. A layout offered in several khats
 * (scripts and fonts) is one card with a button for each khat.
 */
export function MushafPicker({ manifest }: { manifest: Manifest | null }) {
  const t = useT();
  const p = usePalette();
  const language = useSettings((s) => s.language);
  const mushafId = useSettings((s) => s.mushafId);
  const set = useSettings((s) => s.set);

  return (
    <>
      {mushafGroups(manifest).map((group) => {
        // Same printed layout = same name, line count and page count.
        const layouts = new Map<string, MushafEntry[]>();
        for (const m of group.items) {
          const key = `${m.name.en}|${m.lines}|${m.pages}`;
          layouts.set(key, [...(layouts.get(key) ?? []), m]);
        }
        return (
          <Fragment key={group.script}>
            <Text style={[styles.group, { color: p.accent }]}>
              {group.script === 'indopak' ? t.indopakGroup : t.madaniGroup}
            </Text>
            {[...layouts.values()].map((khats) => {
              const chosen = khats.find((k) => k.id === mushafId);
              const first = khats[0];
              const shown = chosen ?? first;
              const extras = [
                shown.colourFont ? t.tajweedFont : shown.hasTajweed ? t.tajweedText : null,
                shown.rendering === 'page-fonts' ? t.pageFontsNote : null,
              ].filter(Boolean);
              return (
                <Pressable
                  key={first.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: !!chosen }}
                  onPress={() => !chosen && set({ mushafId: first.id })}
                  style={[
                    styles.card,
                    { backgroundColor: p.card, borderColor: chosen ? p.accent : p.cardBorder, borderWidth: chosen ? 2 : 1 },
                  ]}
                >
                  <View style={styles.titleRow}>
                    <View style={[styles.linesBadge, { backgroundColor: chosen ? p.accent : p.background, borderColor: p.gold }]}>
                      <Text style={{ color: chosen ? p.accentText : p.text, fontWeight: '800', fontSize: 16 }}>{first.lines}</Text>
                    </View>
                    <View style={styles.titleText}>
                      <Text style={[styles.title, { color: p.text }]}>{first.name[language]}</Text>
                      <Text style={{ color: p.quietText, fontSize: 13 }}>
                        {[t.linesLabel(first.lines), t.pagesLabel(first.pages), ...extras].join(' · ')}
                      </Text>
                    </View>
                  </View>
                  {khats.length > 1 || first.khat ? (
                    <View style={styles.khatRow}>
                      <Text style={{ color: p.quietText, fontSize: 12, marginEnd: 4 }}>{t.khat}:</Text>
                      {khats.map((k) => {
                        const on = k.id === mushafId;
                        return (
                          <Pressable
                            key={k.id}
                            onPress={() => set({ mushafId: k.id })}
                            style={[styles.chip, { borderColor: p.accent, backgroundColor: on ? p.accent : 'transparent' }]}
                          >
                            <Text style={{ color: on ? p.accentText : p.accent, fontWeight: '700', fontSize: 13 }}>
                              {k.khat?.[language] ?? k.name[language]}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </Fragment>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  group: { fontWeight: '800', fontSize: 15, marginTop: 10, marginBottom: 8 },
  card: { borderRadius: 14, padding: 14, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linesBadge: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  titleText: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  khatRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 },
  chip: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 5 },
});
