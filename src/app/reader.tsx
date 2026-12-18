import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListViewToken,
} from 'react-native';

import { useRecitation } from '../audio/useRecitation';
import { AyahSheet } from '../components/AyahSheet';
import { JumpBar } from '../components/JumpBar';
import { MushafPage } from '../components/MushafPage';
import { PlayerBar } from '../components/PlayerBar';
import { TranslationPage } from '../components/TranslationPage';
import { Loading, Screen } from '../components/ui';
import { getJuzStarts, getMeta, getPage, getSurahs, pageOfAyah } from '../content/db';
import type { MushafEntry, Page, Surah, Word } from '../content/types';
import { useActiveContent } from '../content/useActiveContent';
import { useBackgroundSync } from '../content/useBackgroundSync';
import { useScriptFont } from '../content/useScriptFont';
import { useMushafFonts } from '../content/useMushafFont';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

export default function Reader() {
  const { mushaf, mushafReady } = useActiveContent();
  if (!mushaf || !mushafReady) return <Redirect href="/download" />;
  // A new key gives each layout its own fresh page state (page numbers differ between layouts).
  return <ReaderBody key={mushaf.id} mushaf={mushaf} />;
}

function ReaderBody({ mushaf }: { mushaf: MushafEntry }) {
  const t = useT();
  const palette = usePalette();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ page?: string }>();
  const {
    manifest,
    recitation,
    recitationReady,
    translation,
    translationReady,
    tafsir,
    tafsirReady,
    mutashabihat,
    mutashabihatReady,
    transliteration,
    transliterationReady,
    wordData,
    wordDataReady,
    textScript,
    textScriptReady,
  } = useActiveContent();
  const scriptFont = useScriptFont(textScriptReady ? textScript : undefined);
  const settings = useSettings();
  const { sync, retry } = useBackgroundSync();
  const total = mushaf.pages;
  const tarjumaView = settings.viewMode === 'tarjuma';

  const [listHeight, setListHeight] = useState(0);
  const [pages, setPages] = useState<Map<number, Page>>(new Map());
  const [surahs, setSurahs] = useState<Surah[]>([]);
  const [juz, setJuz] = useState<{ juz: number; startPage: number }[]>([]);
  const [basmallah, setBasmallah] = useState<string | null>(null);
  const [basmallahPage, setBasmallahPage] = useState(1);
  const [selected, setSelected] = useState<{ surah: number; ayah: number; position?: number } | null>(null);
  const [hideText, setHideText] = useState(false);
  const [revealedOn, setRevealedOn] = useState<{ page: number; lines: Set<number> }>({ page: 0, lines: new Set() });
  const [currentPage, setCurrentPage] = useState(() =>
    Math.min(Math.max(useSettings.getState().lastPage[mushaf.id] ?? 1, 1), total),
  );
  const listRef = useRef<FlatList<number>>(null);
  const requested = useRef(new Set<number>());

  // Pages run right to left: the list holds N..1 so page 1 sits at the right-hand end.
  const data = useMemo(() => Array.from({ length: total }, (_, i) => total - i), [total]);
  const indexOf = useCallback((page: number) => total - page, [total]);
  const revealed = revealedOn.page === currentPage ? revealedOn.lines : EMPTY;

  const fontFor = useMushafFonts(mushaf, [currentPage - 1, currentPage, currentPage + 1, basmallahPage].filter((n) => n >= 1 && n <= total));

  const audio = useRecitation(
    recitationReady && recitation ? recitation.db.file : null,
    settings.repeatAyah,
    settings.playbackRate,
  );

  useEffect(() => {
    getSurahs(mushaf.db.file).then(setSurahs).catch(() => undefined);
    getJuzStarts(mushaf.db.file).then(setJuz).catch(() => undefined);
    getMeta(mushaf.db.file, 'basmallah').then(setBasmallah).catch(() => undefined);
    getMeta(mushaf.db.file, 'basmallahPage')
      .then((v) => v && setBasmallahPage(Number(v)))
      .catch(() => undefined);
  }, [mushaf]);

  // Keep the current page and its neighbours loaded.
  useEffect(() => {
    for (const n of [currentPage, currentPage - 1, currentPage + 1]) {
      if (n < 1 || n > total || requested.current.has(n)) continue;
      requested.current.add(n);
      getPage(mushaf.db.file, n)
        .then((p) => setPages((m) => new Map(m).set(n, p)))
        .catch(() => requested.current.delete(n));
    }
  }, [currentPage, total, mushaf]);

  const goTo = useCallback(
    (page: number, animated = false) => {
      if (page < 1 || page > total) return;
      listRef.current?.scrollToIndex({ index: indexOf(page), animated });
    },
    [indexOf, total],
  );

  // Jump requested from Contents.
  useEffect(() => {
    const p = Number(params.page);
    if (p) goTo(p);
  }, [params.page, goTo]);

  // Follow the recitation onto the next page.
  const nowSurah = audio.now?.surah;
  const nowAyah = audio.now?.ayah;
  useEffect(() => {
    if (nowSurah == null || nowAyah == null) return;
    pageOfAyah(mushaf.db.file, nowSurah, nowAyah)
      .then((p) => p && goTo(p, true))
      .catch(() => undefined);
  }, [nowSurah, nowAyah, mushaf, goTo]);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const page = viewableItems[0]?.item;
    if (typeof page === 'number') setCurrentPage(page);
  }, []);

  // Remember the last page read (stored outside React state).
  const setLastPage = settings.setLastPage;
  useEffect(() => {
    setLastPage(mushaf.id, currentPage);
  }, [currentPage, mushaf.id, setLastPage]);

  const surahName = useCallback(
    (n: number) => {
      const s = surahs.find((x) => x.number === n);
      if (!s) return '';
      return settings.language === 'ur' ? `${t.surah} ${s.nameAr}` : `${t.surah} ${s.nameEn}`;
    },
    [surahs, settings.language, t.surah],
  );

  // Stable handlers, so memoised pages do not all re-render on every state change.
  const currentPageRef = useRef(currentPage);
  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);
  const onWordLongPress = useCallback((w: Word) => setSelected({ surah: w.surah, ayah: w.ayah, position: w.position }), []);
  const onAyahPress = useCallback((a: { surah: number; ayah: number }) => setSelected(a), []);
  const onLinePress = useCallback(
    (line: number) =>
      setRevealedOn((r) => {
        const page = currentPageRef.current;
        return { page, lines: new Set(r.page === page ? r.lines : []).add(line) };
      }),
    [],
  );

  const firstAyahOn = (page: number): { surah: number; ayah: number } | null => {
    const w = pages.get(page)?.lines.flatMap((l) => l.words)[0];
    return w ? { surah: w.surah, ayah: w.ayah } : null;
  };

  const headerFor = (page: number) => {
    const p = pages.get(page);
    const firstSurah = p?.lines.flatMap((l) => l.words)[0]?.surah ?? p?.lines.find((l) => l.surah)?.surah;
    const para = [...juz].reverse().find((j) => j.startPage <= page)?.juz;
    return { right: firstSurah ? surahName(firstSurah) : '', left: para ? `${t.para} ${para}` : '' };
  };

  const bookmarked = (settings.bookmarks[mushaf.id] ?? []).some((b) => b.page === currentPage);

  // The selected ayah's words on the current page, for the top of the ayah sheet.
  const selectedArabic = useMemo(() => {
    if (!selected) return null;
    const words = (pages.get(currentPage)?.lines.flatMap((l) => l.words) ?? []).filter(
      (w) => w.surah === selected.surah && w.ayah === selected.ayah,
    );
    return { words: words.map((w) => ({ id: w.id, position: w.position, text: w.text })), fontFamily: fontFor(currentPage) };
  }, [selected, pages, currentPage, fontFor]);

  // Surah and para shown in the jump bar: taken from the page itself once it is loaded,
  // otherwise from the surah start pages.
  const currentPlace = useMemo(() => {
    const words = pages.get(currentPage)?.lines.flatMap((l) => l.words) ?? [];
    const firstWord = words[0];
    const fromStarts = [...surahs].reverse().find((x) => x.startPage <= currentPage)?.number ?? null;
    const surah = firstWord?.surah ?? fromStarts;
    const para = [...juz].reverse().find((j) => j.startPage <= currentPage)?.juz ?? null;
    return { surah, para };
  }, [pages, currentPage, surahs, juz]);

  return (
    <Screen>
      <View style={[styles.topBar, { backgroundColor: palette.bar, borderColor: palette.bar }]}>
        <TopButton icon="☰" label={t.contents} color={palette.barText} onPress={() => router.push('/contents')} />
        <TopButton
          icon={tarjumaView ? '▤' : '☷'}
          label={tarjumaView ? t.mushafView : t.tarjumaView}
          color={palette.barText}
          onPress={() => settings.set({ viewMode: tarjumaView ? 'mushaf' : 'tarjuma' })}
        />
        <TopButton
          icon={hideText ? '◉' : '◎'}
          label={hideText ? t.showText : t.hifzTest}
          color={palette.barText}
          onPress={() => {
            setHideText(!hideText);
            setRevealedOn({ page: currentPage, lines: new Set() });
          }}
        />
        <TopButton
          icon={bookmarked ? '★' : '☆'}
          label={bookmarked ? t.bookmarked : t.bookmark}
          color={palette.barText}
          onPress={() => settings.toggleBookmark(mushaf.id, currentPage)}
        />
        <TopButton icon="⚙" label={t.settings} color={palette.barText} onPress={() => router.push('/settings')} />
      </View>
      <JumpBar
        surahs={surahs}
        juz={juz}
        currentSurah={currentPlace.surah}
        currentPara={currentPlace.para}
        currentPage={currentPage}
        totalPages={total}
        onGoToPage={(n) => goTo(n)}
      />
      {!settings.tipSeen && !tarjumaView ? (
        <View style={[styles.tip, { backgroundColor: palette.ayahHighlight, borderColor: palette.accent }]}>
          <Text style={[styles.tipText, { color: palette.text }]}>💡 {t.longPressTip}</Text>
          <Pressable onPress={() => settings.set({ tipSeen: true })} style={[styles.tipBtn, { backgroundColor: palette.accent }]}>
            <Text style={{ color: palette.accentText, fontWeight: '700' }}>{t.gotIt}</Text>
          </Pressable>
        </View>
      ) : null}
      {manifest?.draft ? (
        <Text style={[styles.syncBar, { color: palette.danger }]}>{t.draftContent}</Text>
      ) : null}
      {sync.status === 'downloading' ? (
        <Text style={[styles.syncBar, { color: palette.quietText, backgroundColor: palette.card }]}>
          ⬇ {t.syncing} {sync.done}/{sync.total}
        </Text>
      ) : null}
      {sync.status === 'error' ? (
        <Pressable onPress={retry}>
          <Text style={[styles.syncBar, { color: palette.danger, backgroundColor: palette.card }]}>
            {t.syncFailed} · {t.retry}
          </Text>
        </Pressable>
      ) : null}
      {hideText ? <Text style={[styles.revealHint, { color: palette.quietText }]}>{t.tapToReveal}</Text> : null}

      <View style={styles.listBox} onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}>
        {listHeight > 0 ? (
          <FlatList
            ref={listRef}
            data={data}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(p) => String(p)}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            initialScrollIndex={indexOf(currentPage)}
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={VIEWABILITY}
            extraData={[transliterationReady, textScriptReady, scriptFont, settings.lineMarks, settings.lineNumbers, tarjumaView, translation, translationReady, pages, audio.now, selected, hideText, revealed, fontFor(currentPage), fontFor(basmallahPage), settings.pageStyle, settings.fontScale, palette, juz, surahs]}
            renderItem={({ item: pageNo }) => {
              const page = pages.get(pageNo);
              const nowHere = page && audio.now && pageHolds(page, audio.now) ? audio.now : null;
              const selectedHere = page && selected && pageHolds(page, selected) ? selected : null;
              if (!page) {
                return (
                  <View style={{ width, height: listHeight }}>
                    <Loading label={`${t.page} ${pageNo}`} />
                  </View>
                );
              }
              const header = headerFor(pageNo);
              if (tarjumaView) {
                return (
                  <TranslationPage
                    page={page}
                    width={width}
                    height={listHeight}
                    fontFamily={fontFor(pageNo)}
                    fontRequired={mushaf.rendering === 'page-fonts'}
                    colour={settings.pageStyle === 'colour' && !mushaf.colourFont}
                    fontScale={settings.fontScale}
                    palette={palette}
                    playing={nowHere}
                    translation={translation}
                    translationInstalled={translationReady}
                    notInstalledText={t.tarjumaNotInstalled}
                    surahName={surahName}
                    ayahLabel={t.ayah}
                    headerRight={header.right}
                    headerLeft={header.left}
                    onAyahPress={onAyahPress}
                    translitFile={transliterationReady && transliteration ? transliteration.db.file : null}
                    scriptFile={textScriptReady && textScript ? textScript.db.file : null}
                    scriptFont={scriptFont}
                  />
                );
              }
              return (
                <MushafPage
                  page={page}
                  width={width}
                  height={listHeight}
                  fontFamily={fontFor(pageNo)}
                  fontRequired={mushaf.rendering === 'page-fonts'}
                  basmallahFontFamily={fontFor(basmallahPage)}
                  linesPerPage={mushaf.lines}
                  colour={settings.pageStyle === 'colour' && !mushaf.colourFont}
                  fontScale={settings.fontScale}
                  palette={palette}
                  playing={nowHere}
                  selected={selectedHere}
                  hideText={hideText && pageNo === currentPage}
                  revealed={pageNo === currentPage ? revealed : EMPTY}
                  surahName={surahName}
                  basmallah={basmallah}
                  headerRight={header.right}
                  headerLeft={header.left}
                  onWordLongPress={onWordLongPress}
                  lineMarks={settings.lineMarks}
                  lineNumbers={settings.lineNumbers}
                  onLinePress={onLinePress}
                />
              );
            }}
          />
        ) : null}
      </View>

      {(manifest?.recitations.length ?? 0) > 0 ? (
        <PlayerBar
          qariName={recitation ? recitation.name[settings.language] : t.chooseQariTitle}
          nowLabel={audio.now ? `${surahName(audio.now.surah)} · ${t.ayah} ${audio.now.ayah}` : null}
          active={audio.active}
          playing={audio.playing}
          loading={audio.loading}
          recitations={manifest?.recitations ?? []}
          onPlay={() => {
            const a = firstAyahOn(currentPage);
            if (a) audio.start(a.surah, a.ayah).catch(() => undefined);
          }}
          onToggle={audio.toggle}
          onStop={audio.stop}
          onQariChange={() => undefined}
        />
      ) : null}

      <AyahSheet
        ayah={selected}
        mushaf={mushaf}
        mushafFontFamily={mushaf.rendering === 'font' ? fontFor(currentPage) ?? undefined : undefined}
        translation={translation}
        translationInstalled={translationReady}
        tafsir={tafsir}
        tafsirInstalled={tafsirReady}
        tafsirChoices={(manifest?.tafsirs ?? []).filter((x) => x.lang === settings.textLang)}
        arabic={selectedArabic}
        transliteration={transliteration}
        transliterationInstalled={transliterationReady}
        wordData={wordData}
        wordDataInstalled={wordDataReady}
        scriptFile={textScriptReady && textScript ? textScript.db.file : undefined}
        scriptFont={scriptFont}
        mutashabihat={mutashabihat}
        mutashabihatInstalled={mutashabihatReady}
        surahName={surahName}
        bookmarked={bookmarked}
        onToggleBookmark={() => settings.toggleBookmark(mushaf.id, currentPage)}
        onClose={() => setSelected(null)}
        onPlayFromHere={() => {
          if (selected) audio.start(selected.surah, selected.ayah).catch(() => undefined);
          setSelected(null);
        }}
        onGoToAyah={(a) => {
          setSelected(null);
          pageOfAyah(mushaf.db.file, a.surah, a.ayah)
            .then((pg) => pg && goTo(pg))
            .catch(() => undefined);
        }}
      />
    </Screen>
  );
}

function TopButton({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.topBtn} hitSlop={6}>
      <Text style={[styles.topIcon, { color }]}>{icon}</Text>
      <Text numberOfLines={1} style={[styles.topText, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const EMPTY = new Set<number>();

/** Whether an ayah falls on this page (pages hold ayahs in order). */
function pageHolds(page: Page, a: { surah: number; ayah: number }): boolean {
  const words = page.lines.flatMap((l) => l.words);
  const first = words[0];
  const last = words[words.length - 1];
  if (!first || !last) return false;
  const key = (s: number, y: number) => s * 1000 + y;
  const k = key(a.surah, a.ayah);
  return k >= key(first.surah, first.ayah) && k <= key(last.surah, last.ayah);
}
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topBtn: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  topIcon: { fontSize: 22, lineHeight: 26 },
  topText: { fontSize: 12, fontWeight: '600' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 8, padding: 10, borderRadius: 12, borderWidth: 1 },
  tipText: { flex: 1, fontSize: 13, lineHeight: 20 },
  tipBtn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  syncBar: { textAlign: 'center', fontSize: 12, paddingVertical: 4 },
  revealHint: { textAlign: 'center', fontSize: 12, paddingVertical: 4 },
  // Keep page order fixed whatever the app language is.
  listBox: { flex: 1, direction: 'ltr' },
});
