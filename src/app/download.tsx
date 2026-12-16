import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ManifestGate } from '../components/ManifestGate';
import { Button, Hint, Loading, Screen, Title } from '../components/ui';
import { ContentError } from '../content/manifest';
import { installPacks } from '../content/packs';
import { useActiveContent } from '../content/useActiveContent';
import { useManifest } from '../content/useManifest';
import { useT } from '../i18n/strings';
import { usePalette } from '../theme/usePalette';

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export default function Download() {
  const t = useT();
  const p = usePalette();
  const { state, reload } = useManifest();
  const { missing, mushaf } = useActiveContent();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const total = missing.reduce((n, f) => n + f.size, 0);

  useEffect(() => {
    if (state.status === 'ready' && mushaf && missing.length === 0 && !progress) router.replace('/reader');
  }, [state.status, mushaf, missing.length, progress]);

  const start = async () => {
    setError(null);
    try {
      await installPacks(missing, (done, all) => setProgress({ done, total: all }));
      router.replace('/reader');
    } catch (e) {
      setProgress(null);
      setError(e instanceof ContentError && e.kind === 'network' ? t.noInternet : t.contentInvalid);
    }
  };

  return (
    <Screen>
      <ManifestGate state={state} reload={reload}>
        <View style={local.content}>
          <Title>{t.downloadTitle}</Title>
          <Hint>{t.downloadHint}</Hint>
          {!mushaf ? <Hint>{t.noMushafForLines}</Hint> : null}
          {progress ? (
            <View style={local.progressBox}>
              <Loading label={`${t.downloading} ${progress.done}/${progress.total}`} />
              <View style={[local.track, { backgroundColor: p.cardBorder }]}>
                <View
                  style={[
                    local.fill,
                    { backgroundColor: p.accent, width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` },
                  ]}
                />
              </View>
            </View>
          ) : (
            <>
              {error ? <Hint>{error}</Hint> : null}
              <Button
                label={`${t.download} (${mb(total)})`}
                onPress={start}
                disabled={!mushaf || missing.length === 0}
              />
            </>
          )}
        </View>
      </ManifestGate>
    </Screen>
  );
}

const local = StyleSheet.create({
  content: { flex: 1, padding: 20, justifyContent: 'center' },
  progressBox: { height: 160 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6 },
});
