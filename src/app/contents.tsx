import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { SurahInfoSheet } from '../components/SurahInfoSheet';
import { Screen } from '../components/ui';
import { getJuzStarts, getSurahs } from '../content/db';
import type { Surah } from '../content/types';
import { useActiveContent } from '../content/useActiveContent';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

type Tab = 'surah' | 'para' | 'bookmark';

const NO_BOOKMARKS: { page: number; createdAt: number }[] = [];

export default function Contents() {
  const t = useT();
  const p = usePalette();
  const { mushaf } = useActiveContent();
  const language = useSettings((s) => s.language);
  const lastPage = useSettings((s) => (mushaf ? s.lastPage[mushaf.id] : undefined));
  // Select the stored list itself; a new [] made inside the selector would re-render forever.
  const allBookmarks = useSettings((s) => s.bookmarks);
  const bookmarks = useMemo(() => (mushaf ? allBookmarks[mushaf.id] ?? NO_BOOKMARKS : NO_BOOKMARKS), [allBookmarks, mushaf]);
  const [tab, setTab] = useState<Tab>('surah');
  const [surahs, setSurahs] = useState<Surah[]>([]);
  const [juz, setJuz] = useState<{ juz: number; startPage: number }[]>([]);
  const [query, setQuery] = useState('');
  const [pageInput, setPageInput] = useState('');
  const [infoSurah, setInfoSurah] = useState<Surah | null>(null);

  useEffect(() => {
    if (!mushaf) return;
    getSurahs(mushaf.db.file).then(setSurahs).catch(() => undefined);
    getJuzStarts(mushaf.db.file).then(setJuz).catch(() => undefined);
  }, [mushaf]);

  const open = (page: number) => router.dismissTo({ pathname: '/reader', params: { page: String(page) } });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter((s) => String(s.number) === q || s.nameEn.toLowerCase().includes(q) || s.nameAr.includes(query.trim()));
  }, [query, surahs]);

  const currentSurah = lastPage ? [...surahs].reverse().find((s) => s.startPage <= lastPage)?.number : undefined;
  const currentPara = lastPage ? [...juz].reverse().find((j) => j.startPage <= lastPage)?.juz : undefined;
  const pageNo = Number(pageInput);
  const pageOk = !!mushaf && Number.isInteger(pageNo) && pageNo >= 1 && pageNo <= mushaf.pages;

  return (
    <Screen>
      <View style={[styles.header, { borderColor: p.cardBorder }]}>
        <Text style={[styles.title, { color: p.text }]}>{t.contents}</Text>
        <Pressable accessibilityLabel={t.close} onPress={() => router.back()} hitSlop={10}>
          <Text style={{ color: p.quietText, fontSize: 22 }}>✕</Text>
        </Pressable>
      </View>

      <View style={[styles.tabs, { backgroundColor: p.card }]}>
        {(
          [
            ['surah', t.surah],
            ['para', t.para],
            ['bookmark', t.bookmark],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[styles.tab, { backgroundColor: tab === k ? p.accent : 'transparent' }]}>
            <Text style={{ color: tab === k ? p.accentText : p.quietText, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.searchRow}>
        {tab === 'surah' ? (
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t.searchSurah}
            placeholderTextColor={p.quietText}
            style={[styles.input, { flex: 1, color: p.text, borderColor: p.cardBorder, backgroundColor: p.card }]}
          />
        ) : null}
        <TextInput
          value={pageInput}
          onChangeText={setPageInput}
          keyboardType="number-pad"
          placeholder={t.goToPage}
          placeholderTextColor={p.quietText}
          onSubmitEditing={() => pageOk && open(pageNo)}
          style={[styles.input, tab === 'surah' ? styles.pageInputSmall : { flex: 1 }, { color: p.text, borderColor: p.cardBorder, backgroundColor: p.card }]}
        />
        {pageOk ? (
          <Pressable onPress={() => open(pageNo)} style={[styles.goBtn, { backgroundColor: p.accent }]}>
            <Text style={{ color: p.accentText, fontWeight: '700' }}>›</Text>
          </Pressable>
        ) : null}
      </View>

      {tab === 'surah' ? (
        <FlatList
          data={filtered}
          keyExtractor={(s) => String(s.number)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: s }) => {
            const active = s.number === currentSurah;
            return (
              <Pressable
                onPress={() => open(s.startPage)}
                style={[styles.row, { borderColor: p.cardBorder, backgroundColor: active ? p.ayahHighlight : 'transparent' }]}
              >
                <View style={[styles.num, { borderColor: p.accent }]}>
                  <Text style={{ color: p.accent, fontWeight: '700' }}>{s.number}</Text>
                </View>
                <View style={styles.rowMid}>
                  <Text style={[styles.rowTitle, { color: p.text }]}>{language === 'ur' ? s.nameAr : s.nameEn}</Text>
                  <Text style={{ color: p.quietText, fontSize: 13 }}>
                    {language === 'ur' ? s.nameEn : ''} {t.page} {s.startPage}
                  </Text>
                </View>
                <Text style={[styles.arabic, { color: p.text }]}>{s.nameAr}</Text>
                <Pressable accessibilityLabel={t.surahInfo} onPress={() => setInfoSurah(s)} hitSlop={10} style={styles.info}>
                  <Text style={{ color: p.accent, fontSize: 20 }}>ⓘ</Text>
                </Pressable>
              </Pressable>
            );
          }}
        />
      ) : null}

      {tab === 'para' ? (
        <FlatList
          data={juz}
          numColumns={5}
          keyExtractor={(j) => String(j.juz)}
          contentContainerStyle={styles.grid}
          renderItem={({ item: j }) => {
            const active = j.juz === currentPara;
            return (
              <Pressable
                onPress={() => open(j.startPage)}
                style={[styles.cell, { borderColor: active ? p.accent : p.cardBorder, backgroundColor: active ? p.accent : p.card }]}
              >
                <Text style={{ color: active ? p.accentText : p.text, fontSize: 20, fontWeight: '700' }}>{j.juz}</Text>
                <Text style={{ color: active ? p.accentText : p.quietText, fontSize: 11 }}>
                  {t.page} {j.startPage}
                </Text>
              </Pressable>
            );
          }}
        />
      ) : null}

      {tab === 'bookmark' ? (
        <FlatList
          data={[...bookmarks].sort((a, b) => b.createdAt - a.createdAt)}
          keyExtractor={(b) => String(b.page)}
          ListEmptyComponent={<Text style={[styles.empty, { color: p.quietText }]}>☆ {t.noBookmarks}</Text>}
          renderItem={({ item: b }) => {
            const s = [...surahs].reverse().find((x) => x.startPage <= b.page);
            return (
              <Pressable onPress={() => open(b.page)} style={[styles.row, { borderColor: p.cardBorder }]}>
                <Text style={{ color: p.accent, fontSize: 20 }}>★</Text>
                <View style={styles.rowMid}>
                  <Text style={[styles.rowTitle, { color: p.text }]}>
                    {t.page} {b.page}
                    {s ? ` · ${language === 'ur' ? s.nameAr : s.nameEn}` : ''}
                  </Text>
                  <Text style={{ color: p.quietText, fontSize: 13 }}>{new Date(b.createdAt).toLocaleDateString()}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      ) : null}
      <SurahInfoSheet
        surah={infoSurah}
        onClose={() => setInfoSurah(null)}
        onOpen={(page) => {
          setInfoSurah(null);
          open(page);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 20, fontWeight: '700' },
  tabs: { flexDirection: 'row', margin: 16, marginBottom: 8, borderRadius: 12, padding: 4 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 9 },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8, alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  pageInputSmall: { width: 96, textAlign: 'center' },
  goBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  num: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rowMid: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  arabic: { fontSize: 20 },
  info: { paddingHorizontal: 4 },
  grid: { paddingHorizontal: 12, paddingBottom: 24 },
  cell: { flex: 1, margin: 4, aspectRatio: 1, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 16 },
});
