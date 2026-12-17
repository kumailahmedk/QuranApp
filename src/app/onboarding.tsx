import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ManifestGate } from '../components/ManifestGate';
import { MushafPicker } from '../components/MushafPicker';
import { Button, Hint, OptionCard, Screen, Title } from '../components/ui';
import { findMushaf, useContent } from '../content/store';
import { useManifest } from '../content/useManifest';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

const STEPS = 4;

export default function Onboarding() {
  const t = useT();
  const p = usePalette();
  const { state, reload } = useManifest();
  const manifest = useContent((s) => s.manifest);
  const s = useSettings();
  const [step, setStep] = useState(0);

  const recitations = manifest?.recitations ?? [];
  const canNext =
    (step === 1 && !!findMushaf(manifest, s.mushafId)) ||
    (step === 3 && (!!s.reciterId || recitations.length === 0)) ||
    step === 0 ||
    step === 2;

  const next = () => {
    if (step < STEPS - 1) setStep(step + 1);
    else {
      s.set({ onboarded: true });
      router.replace('/download');
    }
  };

  const body = () => {
    switch (step) {
      case 0:
        return (
          <>
            <Title>{t.chooseLanguage}</Title>
            <Hint>{t.chooseLanguageHint}</Hint>
            <OptionCard title="اردو" selected={s.language === 'ur'} onPress={() => s.set({ language: 'ur' })} />
            <OptionCard title="English" selected={s.language === 'en'} onPress={() => s.set({ language: 'en' })} />
          </>
        );
      case 1:
        return (
          <>
            <Title>{t.chooseLines}</Title>
            <Hint>{t.chooseLinesHint}</Hint>
            <MushafPicker manifest={manifest} />
          </>
        );
      case 2: {
        const chosen = findMushaf(manifest, s.mushafId);
        const fontColours = !!chosen?.colourFont;
        const hasTajweed = !!chosen && (chosen.hasTajweed || fontColours);
        return (
          <>
            <Title>{t.choosePageStyle}</Title>
            {fontColours ? <Hint>{t.tajweedFont}</Hint> : null}
            <OptionCard
              title={t.colour}
              disabled={!hasTajweed}
              selected={fontColours || (s.pageStyle === 'colour' && hasTajweed)}
              onPress={() => s.set({ pageStyle: 'colour' })}
            />
            <OptionCard
              title={t.blackWhite}
              disabled={fontColours}
              selected={!fontColours && (s.pageStyle === 'bw' || !hasTajweed)}
              onPress={() => s.set({ pageStyle: 'bw' })}
            />
          </>
        );
      }
      default:
        return (
          <>
            <Title>{t.chooseQari}</Title>
            {recitations.map((r) => (
              <OptionCard
                key={r.id}
                title={r.name[s.language]}
                subtitle={`${r.style === 'murattal' ? t.murattal : t.mujawwad} · ${
                  r.wordTimings ? t.wordHighlight : t.ayahHighlight
                }`}
                selected={s.reciterId === r.id}
                onPress={() => s.set({ reciterId: r.id })}
              />
            ))}
          </>
        );
    }
  };

  return (
    <Screen>
      <ManifestGate state={state} reload={reload}>
        <ScrollView contentContainerStyle={local.content}>
          <Text style={[local.step, { color: p.quietText }]}>
            {step + 1} / {STEPS}
          </Text>
          {body()}
        </ScrollView>
        <View style={local.footer}>
          <Button label={step === STEPS - 1 ? t.download : t.next} onPress={next} disabled={!canNext} />
          {step > 0 ? <Button kind="secondary" label={t.back} onPress={() => setStep(step - 1)} /> : null}
        </View>
      </ManifestGate>
    </Screen>
  );
}

const local = StyleSheet.create({
  content: { padding: 20 },
  step: { fontSize: 13, marginBottom: 12 },
  footer: { padding: 20, paddingTop: 0 },
});
