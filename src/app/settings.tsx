import Constants from 'expo-constants';
import { useState } from 'react';
import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { DedicationText } from '../components/Dedication';
import { MushafPicker } from '../components/MushafPicker';
import { Hint, OptionCard, Screen } from '../components/ui';
import { installPacks } from '../content/packs';
import { isInstalled, useContent } from '../content/store';
import { useActiveContent } from '../content/useActiveContent';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

const reportEmail = (Constants.expoConfig?.extra as { reportEmail?: string } | undefined)?.reportEmail;

function Section({ title }: { title: string }) {
  const p = usePalette();
  return (
    <View style={[styles.sectionRow, { borderColor: p.gold }]}>
      <Text style={[styles.section, { color: p.accent }]}>{title}</Text>
    </View>
  );
}

export default function Settings() {
  const t = useT();
  const p = usePalette();
  const s = useSettings();
  const { manifest, missing, mushaf } = useActiveContent();
  const installed = useContent((c) => c.installed);
  const [saving, setSaving] = useState<string | null>(null);

  // Page-font layouts fetch each page's font when it is opened; this saves them all at once.
  const pageFontsLeft = (mushaf?.pageFonts ?? []).filter((f) => !isInstalled(installed, f));
  const saveAllPages = () => {
    installPacks(pageFontsLeft, (done, all) => setSaving(`${t.downloading} ${done}/${all}`))
      .then(() => setSaving(null))
      .catch(() => setSaving(t.noInternet));
  };

  const close = () => {
    // A new mushaf, qari or tarjuma may need downloading first.
    if (missing.length > 0) router.replace('/download');
    else router.back();
  };

  return (
    <Screen>
      <View style={[styles.header, { backgroundColor: p.bar }]}>
        <Text style={[styles.headerTitle, { color: p.barText }]}>⚙ {t.settings}</Text>
        <Pressable accessibilityLabel={t.close} onPress={close} hitSlop={10}>
          <Text style={{ color: p.barText, fontSize: 22 }}>✕</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Section title={t.language} />
        <View style={styles.rowOptions}>
          <OptionCard title="اردو" selected={s.language === 'ur'} onPress={() => s.set({ language: 'ur' })} />
          <OptionCard title="English" selected={s.language === 'en'} onPress={() => s.set({ language: 'en' })} />
        </View>

        <Section title={t.mushaf} />
        <Hint>{t.changeMushafWarning}</Hint>
        <MushafPicker manifest={manifest} />
        {mushaf?.rendering === 'page-fonts' ? (
          pageFontsLeft.length === 0 ? (
            <Hint>{t.savedAllPages}</Hint>
          ) : (
            <OptionCard
              title={saving ?? t.saveAllPages(`${(pageFontsLeft.reduce((n, f) => n + f.size, 0) / 1_000_000).toFixed(0)} MB`)}
              disabled={!!saving && saving.startsWith(t.downloading)}
              onPress={saveAllPages}
            />
          )
        ) : null}

        <Section title={t.choosePageStyle} />
        <View style={styles.rowOptions}>
          <OptionCard title={t.colour} selected={s.pageStyle === 'colour'} onPress={() => s.set({ pageStyle: 'colour' })} />
          <OptionCard title={t.blackWhite} selected={s.pageStyle === 'bw'} onPress={() => s.set({ pageStyle: 'bw' })} />
        </View>

        <View style={[styles.switchRow, { borderColor: p.cardBorder }]}>
          <Text style={{ color: p.text, fontSize: 16 }}>{t.lineMarks}</Text>
          <Switch
            value={s.lineMarks}
            onValueChange={(lineMarks) => s.set({ lineMarks })}
            trackColor={{ true: p.accent, false: p.cardBorder }}
          />
        </View>
        <View style={[styles.switchRow, { borderColor: p.cardBorder }]}>
          <Text style={{ color: p.text, fontSize: 16 }}>{t.lineNumbers}</Text>
          <Switch
            value={s.lineNumbers}
            onValueChange={(lineNumbers) => s.set({ lineNumbers })}
            trackColor={{ true: p.accent, false: p.cardBorder }}
          />
        </View>

        <View style={[styles.switchRow, { borderColor: p.cardBorder }]}>
          <Text style={{ color: p.text, fontSize: 16 }}>{t.nightMode}</Text>
          <Switch value={s.night} onValueChange={(night) => s.set({ night })} trackColor={{ true: p.accent, false: p.cardBorder }} />
        </View>

        <View style={[styles.switchRow, { borderColor: p.cardBorder }]}>
          <Text style={{ color: p.text, fontSize: 16 }}>{t.fontSize}</Text>
          <View style={styles.stepper}>
            <Pressable onPress={() => s.set({ fontScale: Math.max(0.8, +(s.fontScale - 0.05).toFixed(2)) })}>
              <Text style={[styles.stepBtn, { color: p.accent }]}>−</Text>
            </Pressable>
            <Text style={{ color: p.text }}>{Math.round(s.fontScale * 100)}%</Text>
            <Pressable onPress={() => s.set({ fontScale: Math.min(1.3, +(s.fontScale + 0.05).toFixed(2)) })}>
              <Text style={[styles.stepBtn, { color: p.accent }]}>+</Text>
            </Pressable>
          </View>
        </View>

        <Section title={t.qari} />
        {(manifest?.recitations ?? []).map((r) => (
          <OptionCard
            key={r.id}
            title={r.name[s.language]}
            subtitle={r.wordTimings ? t.wordHighlight : t.ayahHighlight}
            selected={s.reciterId === r.id}
            onPress={() => s.set({ reciterId: r.id })}
          />
        ))}

        <Section title={t.tarjumaLanguage} />
        <View style={styles.chips}>
          {(
            [
              ['ur', 'اردو'],
              ['en', 'English'],
            ] as const
          ).map(([code, label]) => (
            <Pressable
              key={code}
              onPress={() => s.set({ textLang: code })}
              style={[styles.chip, { borderColor: p.accent, backgroundColor: s.textLang === code ? p.accent : 'transparent' }]}
            >
              <Text style={{ color: s.textLang === code ? p.accentText : p.accent, fontWeight: '700' }}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <Section title={t.tarjuma} />
        {(manifest?.translations.filter((x) => x.lang === s.textLang) ?? []).length === 0 ? (
          <Hint>{t.tarjumaNotInstalled}</Hint>
        ) : (
          manifest!.translations
            .filter((x) => x.lang === s.textLang)
            .map((tr) => (
              <OptionCard
                key={tr.id}
                title={tr.name[s.language]}
                subtitle={`${(tr.db.size / 1_000_000).toFixed(1)} MB · ${isInstalled(installed, tr.db) ? '✓' : t.download}`}
                selected={(s.translationByLang[s.textLang] ?? manifest!.translations.find((x) => x.lang === s.textLang)?.id) === tr.id}
                onPress={() => s.set({ translationByLang: { ...s.translationByLang, [s.textLang]: tr.id } })}
              />
            ))
        )}

        <View style={[styles.switchRow, { borderColor: p.cardBorder }]}>
          <Text style={{ color: p.text, fontSize: 16, flex: 1 }}>{t.showTranslit}</Text>
          <Switch
            value={s.showTranslit}
            onValueChange={(showTranslit) => s.set({ showTranslit })}
            trackColor={{ true: p.accent, false: p.cardBorder }}
          />
        </View>

        <Section title={t.textScript} />
        <View style={styles.chipsWrap}>
          {[{ id: null as string | null, label: t.mushafOwnScript }, ...(manifest?.scripts ?? []).map((x) => ({ id: x.id as string | null, label: x.name[s.language] }))].map(
            (o) => {
              const on = s.textScriptId === o.id;
              return (
                <Pressable
                  key={o.id ?? 'mushaf'}
                  onPress={() => s.set({ textScriptId: o.id })}
                  style={[styles.chip, { borderColor: p.accent, backgroundColor: on ? p.accent : 'transparent' }]}
                >
                  <Text style={{ color: on ? p.accentText : p.accent, fontWeight: '700' }}>{o.label}</Text>
                </Pressable>
              );
            },
          )}
        </View>

        <Section title={t.tafsirSection} />
        <OptionCard
          title={t.tafsirNone}
          selected={!s.tafsirByLang[s.textLang]}
          onPress={() => s.set({ tafsirByLang: { ...s.tafsirByLang, [s.textLang]: undefined } })}
        />
        {(manifest?.tafsirs ?? [])
          .filter((x) => x.lang === s.textLang)
          .map((tf) => (
            <OptionCard
              key={tf.id}
              title={tf.name[s.language]}
              subtitle={`${(tf.db.size / 1_000_000).toFixed(0)} MB · ${isInstalled(installed, tf.db) ? '✓' : t.download}`}
              selected={s.tafsirByLang[s.textLang] === tf.id}
              onPress={() => s.set({ tafsirByLang: { ...s.tafsirByLang, [s.textLang]: tf.id } })}
            />
          ))}

        <Section title={t.dedicationSection} />
        <View style={[styles.dedication, { backgroundColor: p.card, borderColor: p.gold }]}>
          <DedicationText />
        </View>

        <Section title={t.about} />
        {manifest
          ? [
              ...manifest.mushafs,
              ...manifest.recitations,
              ...manifest.translations,
              ...(manifest.tafsirs ?? []),
              ...(manifest.mutashabihat ? [manifest.mutashabihat] : []),
            ].map((e) => (
              <View key={e.id} style={[styles.about, { borderColor: p.cardBorder }]}>
                <Text style={{ color: p.text, fontWeight: '600' }}>{e.name[s.language]}</Text>
                <Text style={{ color: p.quietText, fontSize: 13 }}>
                  {t.source}: {e.source}
                </Text>
                <Text style={{ color: p.quietText, fontSize: 13 }}>
                  {t.reviewedBy}: {e.reviewedBy || '—'} {e.reviewedOn}
                </Text>
              </View>
            ))
          : null}
        <Text style={{ color: manifest?.draft ? p.danger : p.quietText, fontSize: 12, marginTop: 8 }}>
          Content version {manifest?.version ?? '—'}
          {manifest?.draft ? ` · ${t.draftContent}` : ''}
        </Text>

        {reportEmail ? (
          <OptionCard
            title={t.reportMistake}
            subtitle={t.reportMistakeHint}
            onPress={() => Linking.openURL(`mailto:${reportEmail}?subject=Quran%20app%20mistake%20report`)}
          />
        ) : null}

        <Pressable onPress={close} style={[styles.done, { backgroundColor: p.accent }]}>
          <Text style={{ color: p.accentText, fontWeight: '700', fontSize: 16 }}>{t.done}</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14 },
  headerTitle: { fontSize: 19, fontWeight: '700' },
  sectionRow: { borderStartWidth: 3, paddingStart: 8, marginTop: 24, marginBottom: 10 },
  section: { fontSize: 15, fontWeight: '700' },
  rowOptions: { gap: 0 },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip: { borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 8 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stepBtn: { fontSize: 24, fontWeight: '700', paddingHorizontal: 6 },
  dedication: { borderWidth: 1.5, borderRadius: 14, paddingVertical: 20, paddingHorizontal: 16 },
  about: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  done: { marginTop: 24, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
});
