import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Surah } from '../content/types';
import { SurahInfoSheet } from './SurahInfoSheet';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

type Juz = { juz: number; startPage: number };
type Tab = 'surah' | 'para' | 'page';

/**
 * A strip under the reader's top bar: the current surah and para, each with
 * previous / next arrows, and a tap on either name opens a quick picker.
 */
export function JumpBar({
  surahs,
  juz,
  currentSurah,
  currentPara,
  currentPage,
  totalPages,
  onGoToPage,
}: {
  surahs: Surah[];
  juz: Juz[];
  currentSurah: number | null;
  currentPara: number | null;
  currentPage: number;
  totalPages: number;
  onGoToPage: (page: number) => void;
}) {
  const t = useT();
  const p = usePalette();
  const language = useSettings((s) => s.language);
  const [open, setOpen] = useState<Tab | null>(null);
  const [infoSurah, setInfoSurah] = useState<Surah | null>(null);

  const surah = surahs.find((s) => s.number === currentSurah);
  const surahLabel = surah ? (language === 'ur' ? surah.nameAr : surah.nameEn) : '—';

  const goSurah = (n: number) => {
    const s = surahs.find((x) => x.number === n);
    if (s) onGoToPage(s.startPage);
  };
  const goPara = (n: number) => {
    const j = juz.find((x) => x.juz === n);
    if (j) onGoToPage(j.startPage);
  };

  // Arrows point the way the pages turn: in a right-to-left mushaf "next" is on the left.
  const arrow = (label: string, onPress: () => void, disabled: boolean, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.arrow, { opacity: disabled ? 0.3 : 1 }]}
    >
      <Text style={[styles.arrowText, { color: p.accent }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.bar, { borderColor: p.cardBorder, backgroundColor: p.card }]}>
      <View style={styles.group}>
        {arrow('‹', () => currentSurah && goSurah(currentSurah + 1), !currentSurah || currentSurah >= 114, t.nextSurah)}
        <Pressable accessibilityRole="button" onPress={() => setOpen('surah')} style={styles.chip}>
          <Text numberOfLines={1} style={[styles.chipTitle, { color: p.text }]}>
            {surahLabel} ▾
          </Text>
          <Text style={[styles.chipSub, { color: p.quietText }]}>{t.surah} {currentSurah ?? ''}</Text>
        </Pressable>
        {arrow('›', () => currentSurah && goSurah(currentSurah - 1), !currentSurah || currentSurah <= 1, t.prevSurah)}
      </View>

      <Pressable accessibilityRole="button" onPress={() => setOpen('page')} style={styles.pageChip}>
        <Text style={[styles.chipSub, { color: p.quietText }]}>{t.page}</Text>
        <Text style={[styles.pageNo, { color: p.text }]}>{currentPage}</Text>
      </Pressable>

      <View style={styles.group}>
        {arrow('‹', () => currentPara && goPara(currentPara + 1), !currentPara || currentPara >= 30, t.nextPara)}
        <Pressable accessibilityRole="button" onPress={() => setOpen('para')} style={styles.chip}>
          <Text style={[styles.chipTitle, { color: p.text }]}>
            {t.para} {currentPara ?? '—'} ▾
          </Text>
          <Text style={[styles.chipSub, { color: p.quietText }]}>{t.juzOf30}</Text>
        </Pressable>
        {arrow('›', () => currentPara && goPara(currentPara - 1), !currentPara || currentPara <= 1, t.prevPara)}
      </View>

      {open ? (
        <JumpSheet
          initialTab={open}
          surahs={surahs}
          juz={juz}
          currentSurah={currentSurah}
          currentPara={currentPara}
          totalPages={totalPages}
          onClose={() => setOpen(null)}
          onPick={(page) => {
            setOpen(null);
            onGoToPage(page);
          }}
          onInfo={(s) => {
            // Close the picker first: two sheets at once do not stack well on iOS.
            setOpen(null);
            setInfoSurah(s);
          }}
        />
      ) : null}
      <SurahInfoSheet
        surah={infoSurah}
        onClose={() => setInfoSurah(null)}
        onOpen={(page) => {
          setInfoSurah(null);
          onGoToPage(page);
        }}
      />
    </View>
  );
}

function JumpSheet({
  initialTab,
  surahs,
  juz,
  currentSurah,
  currentPara,
  totalPages,
  onClose,
  onPick,
  onInfo,
}: {
  initialTab: Tab;
  surahs: Surah[];
  juz: Juz[];
  currentSurah: number | null;
  currentPara: number | null;
  totalPages: number;
  onClose: () => void;
  onPick: (page: number) => void;
  onInfo: (surah: Surah) => void;
}) {
  const t = useT();
  const p = usePalette();
  const language = useSettings((s) => s.language);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState('');
  const [pageInput, setPageInput] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter(
      (s) => String(s.number) === q || s.nameEn.toLowerCase().includes(q) || s.nameAr.includes(query.trim()),
    );
  }, [query, surahs]);

  const pageNo = Number(pageInput);
  const pageOk = Number.isInteger(pageNo) && pageNo >= 1 && pageNo <= totalPages;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: p.background, direction: language === 'ur' ? 'rtl' : 'ltr' }]}>
        <View style={[styles.handle, { backgroundColor: p.cardBorder }]} />
        <View style={styles.tabs}>
          {(
            [
              ['surah', t.surah],
              ['para', t.para],
              ['page', t.page],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <Pressable
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tab, { backgroundColor: tab === k ? p.accent : p.card, borderColor: p.cardBorder }]}
            >
              <Text style={{ color: tab === k ? p.accentText : p.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'surah' ? (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.searchSurah}
              placeholderTextColor={p.quietText}
              style={[styles.input, { color: p.text, borderColor: p.cardBorder, backgroundColor: p.card }]}
            />
            <FlatList
              data={filtered}
              keyExtractor={(s) => String(s.number)}
              initialScrollIndex={
                !query && currentSurah && filtered.length >= currentSurah ? Math.max(0, currentSurah - 3) : undefined
              }
              getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: s }) => {
                const active = s.number === currentSurah;
                return (
                  <Pressable
                    onPress={() => onPick(s.startPage)}
                    style={[styles.row, { borderColor: p.cardBorder, backgroundColor: active ? p.ayahHighlight : 'transparent' }]}
                  >
                    <View style={[styles.num, { borderColor: p.accent }]}>
                      <Text style={{ color: p.accent, fontWeight: '700' }}>{s.number}</Text>
                    </View>
                    <View style={styles.rowMid}>
                      <Text style={[styles.rowTitle, { color: p.text }]}>{s.nameEn}</Text>
                      <Text style={{ color: p.quietText, fontSize: 13 }}>
                        {t.page} {s.startPage}
                      </Text>
                    </View>
                    <Text style={[styles.arabic, { color: p.text }]}>{s.nameAr}</Text>
                    <Pressable accessibilityLabel={t.surahInfo} onPress={() => onInfo(s)} hitSlop={10}>
                      <Text style={{ color: p.accent, fontSize: 20 }}>ⓘ</Text>
                    </Pressable>
                  </Pressable>
                );
              }}
            />
          </>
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
                  onPress={() => onPick(j.startPage)}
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

        {tab === 'page' ? (
          <View style={styles.pageBox}>
            <Text style={{ color: p.quietText, marginBottom: 8 }}>{t.pageRange(totalPages)}</Text>
            <TextInput
              autoFocus
              value={pageInput}
              onChangeText={setPageInput}
              keyboardType="number-pad"
              placeholder={t.goToPage}
              placeholderTextColor={p.quietText}
              onSubmitEditing={() => pageOk && onPick(pageNo)}
              style={[styles.input, styles.pageInput, { color: p.text, borderColor: p.cardBorder, backgroundColor: p.card }]}
            />
            <Pressable
              disabled={!pageOk}
              onPress={() => onPick(pageNo)}
              style={[styles.go, { backgroundColor: p.accent, opacity: pageOk ? 1 : 0.4 }]}
            >
              <Text style={{ color: p.accentText, fontWeight: '700', fontSize: 16 }}>{t.goToPage}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const ROW = 64;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    // Arrows follow the page direction, whatever the app language is.
    direction: 'ltr',
  },
  group: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  arrow: { paddingHorizontal: 8, paddingVertical: 4 },
  arrowText: { fontSize: 26, fontWeight: '600' },
  chip: { alignItems: 'center', paddingHorizontal: 2, maxWidth: 120 },
  chipTitle: { fontSize: 15, fontWeight: '700' },
  chipSub: { fontSize: 11 },
  pageChip: { alignItems: 'center', paddingHorizontal: 6 },
  pageNo: { fontSize: 15, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { height: '75%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 10 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  input: { marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  num: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rowMid: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  arabic: { fontSize: 20 },
  grid: { paddingHorizontal: 12, paddingBottom: 24 },
  cell: { flex: 1, margin: 4, aspectRatio: 1, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pageBox: { padding: 16 },
  pageInput: { marginHorizontal: 0, fontSize: 22, textAlign: 'center' },
  go: { marginTop: 8, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
});
