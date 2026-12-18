import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getSurahInfo, type SurahInfo } from '../content/db';
import { installPack } from '../content/packs';
import type { Surah } from '../content/types';
import { useActiveContent } from '../content/useActiveContent';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

/** Introduction to a surah: where it was revealed, its themes and background. */
export function SurahInfoSheet({
  surah,
  onClose,
  onOpen,
}: {
  surah: Surah | null;
  onClose: () => void;
  /** Go to the surah's first page. */
  onOpen?: (page: number) => void;
}) {
  const t = useT();
  const p = usePalette();
  const language = useSettings((s) => s.language);
  const { surahInfo, surahInfoReady } = useActiveContent();
  const [loaded, setLoaded] = useState<{ key: string; value: SurahInfo | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const key = surah && surahInfo ? `${surahInfo.id}/${surah.number}` : null;
  const info = loaded && loaded.key === key ? loaded.value : null;

  // The pack is small; fetch it here if the background download has not finished yet.
  useEffect(() => {
    if (surah && surahInfo && !surahInfoReady) installPack(surahInfo.db).catch(() => setFailed(true));
  }, [surah, surahInfo, surahInfoReady]);

  useEffect(() => {
    if (!key || !surah || !surahInfo || !surahInfoReady) return;
    let cancelled = false;
    getSurahInfo(surahInfo.db.file, surah.number)
      .then((value) => !cancelled && setLoaded({ key, value }))
      .catch(() => !cancelled && setLoaded({ key, value: null }));
    return () => {
      cancelled = true;
    };
  }, [key, surah, surahInfo, surahInfoReady]);

  if (!surah) return null;
  const rtl = surahInfo?.lang === 'ur';
  const prose = { color: p.text, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' } as const;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: p.card, direction: language === 'ur' ? 'rtl' : 'ltr' }]}>
        <View style={[styles.handle, { backgroundColor: p.cardBorder }]} />
        <View style={[styles.head, { borderColor: p.gold }]}>
          <View style={styles.headText}>
            <Text style={[styles.arabic, { color: p.accent }]}>{surah.nameAr}</Text>
            <Text style={{ color: p.quietText }}>
              {surah.number}. {surah.nameEn} · {t.page} {surah.startPage}
            </Text>
          </View>
          <Pressable accessibilityLabel={t.close} onPress={onClose} hitSlop={10}>
            <Text style={{ color: p.quietText, fontSize: 22 }}>✕</Text>
          </Pressable>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 12 }}>
          {!surahInfo ? (
            <Text style={[styles.body, { color: p.quietText }]}>{t.surahInfoMissing}</Text>
          ) : failed && !surahInfoReady ? (
            <Text style={[styles.body, { color: p.danger }]}>{t.noInternet}</Text>
          ) : !info ? (
            <ActivityIndicator color={p.accent} style={{ marginTop: 24 }} />
          ) : (
            <>
              {info.short ? <Text style={[styles.short, prose, { borderColor: p.cardBorder }]}>{info.short}</Text> : null}
              <Text style={[styles.body, prose]}>{info.text}</Text>
              <Text style={[styles.source, { color: p.quietText }]}>
                {t.source}: {surahInfo.source}
              </Text>
            </>
          )}
        </ScrollView>
        {onOpen ? (
          <Pressable onPress={() => onOpen(surah.startPage)} style={[styles.open, { backgroundColor: p.accent }]}>
            <Text style={{ color: p.accentText, fontWeight: '700', fontSize: 16 }}>{t.readSurah}</Text>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 16 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.5, paddingBottom: 10, marginBottom: 10 },
  headText: { flex: 1 },
  arabic: { fontSize: 26, fontWeight: '700' },
  scroll: { flexGrow: 0, minHeight: 140 },
  short: { fontSize: 16, lineHeight: 28, fontWeight: '600', paddingBottom: 10, marginBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { fontSize: 17, lineHeight: 32 },
  source: { fontSize: 12, marginTop: 14 },
  open: { marginTop: 10, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
});
