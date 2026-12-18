import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import {
  getAyahWordInfo,
  getAyahWords,
  getRootCount,
  getSimilarPhrases,
  getTafsir,
  getTranslation,
  getTransliteration,
  type WordInfo,
  type AyahTafsir,
  type AyahTranslation,
  type PhrasePlace,
  type SimilarPhrase,
} from '../content/db';
import { installPack } from '../content/packs';
import type {
  MushafEntry,
  MutashabihatEntry,
  TafsirEntry,
  TranslationEntry,
  TransliterationEntry,
  WordDataEntry,
} from '../content/types';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';

type Tab = 'tarjuma' | 'words' | 'tafseer' | 'mutashabihat';
type Ayah = { surah: number; ayah: number; position?: number };

/** Loads a value for a key and forgets it when the key changes. */
function useLoad<T>(key: string | null, load: (() => Promise<T>) | null): { value: T | null; loading: boolean } {
  const [state, setState] = useState<{ key: string; value: T | null } | null>(null);
  useEffect(() => {
    if (!key || !load) return;
    let cancelled = false;
    load()
      .then((value) => !cancelled && setState({ key, value }))
      .catch(() => !cancelled && setState({ key, value: null }));
    return () => {
      cancelled = true;
    };
    // `load` is rebuilt every render; the key says when the data really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = state && state.key === key;
  return { value: fresh ? state.value : null, loading: !!key && !!load && !fresh };
}

export function AyahSheet({
  ayah,
  mushaf,
  mushafFontFamily,
  translation,
  translationInstalled,
  tafsir,
  tafsirInstalled,
  tafsirChoices,
  mutashabihat,
  mutashabihatInstalled,
  surahName,
  onClose,
  onPlayFromHere,
  onToggleBookmark,
  onGoToAyah,
  bookmarked,
  arabic,
  transliteration,
  transliterationInstalled,
  wordData,
  wordDataInstalled,
  scriptFile,
  scriptFont,
}: {
  ayah: Ayah | null;
  mushaf: MushafEntry;
  /** Font of the whole mushaf; undefined for page-font mushafs, which cannot draw words off their page. */
  mushafFontFamily: string | undefined;
  translation: TranslationEntry | undefined;
  translationInstalled: boolean;
  tafsir: TafsirEntry | undefined;
  tafsirInstalled: boolean;
  tafsirChoices: TafsirEntry[];
  mutashabihat: MutashabihatEntry | undefined;
  mutashabihatInstalled: boolean;
  surahName: (n: number) => string;
  onClose: () => void;
  onPlayFromHere: () => void;
  onToggleBookmark: () => void;
  onGoToAyah: (a: Ayah) => void;
  bookmarked: boolean;
  /** The ayah in Arabic, from the page the reader is on, drawn in that page's font. */
  arabic: { words: { id: number; position: number; text: string }[]; fontFamily: string | null } | null;
  transliteration: TransliterationEntry | undefined;
  transliterationInstalled: boolean;
  wordData: WordDataEntry | undefined;
  wordDataInstalled: boolean;
  /** Chosen Quran script pack for the Arabic text; undefined = the mushaf's own words. */
  scriptFile: string | undefined;
  scriptFont: string | undefined;
}) {
  const t = useT();
  const p = usePalette();
  const settings = useSettings();
  const [tab, setTab] = useState<Tab>('tarjuma');
  const [installing, setInstalling] = useState<string | null>(null);
  const [installError, setInstallError] = useState(false);
  // Word picked in the Words tab; starts at the word that was pressed.
  const [picked, setPicked] = useState<{ key: string; position: number } | null>(null);

  const ref = ayah ? `${ayah.surah}:${ayah.ayah}` : null;
  const tr = useLoad<AyahTranslation | null>(
    ref && translation && translationInstalled ? `${translation.id}/${ref}` : null,
    ayah && translation ? () => getTranslation(translation.db.file, ayah.surah, ayah.ayah) : null,
  );
  const tl = useLoad<string | null>(
    ref && tab === 'tarjuma' && transliteration && transliterationInstalled ? `${transliteration.id}/${ref}` : null,
    ayah && transliteration ? () => getTransliteration(transliteration.db.file, ayah.surah, ayah.ayah) : null,
  );
  const wd = useLoad<WordInfo[]>(
    ref && (tab === 'words' || tab === 'tarjuma') && wordData && wordDataInstalled ? `${wordData.id}/${ref}` : null,
    ayah && wordData ? () => getAyahWordInfo(wordData.db.file, ayah.surah, ayah.ayah) : null,
  );
  const sw = useLoad<{ position: number; text: string }[]>(
    ref && scriptFile ? `${scriptFile}/${ref}` : null,
    ayah && scriptFile ? () => getAyahWords(scriptFile, ayah.surah, ayah.ayah) : null,
  );
  const pickedPos = picked && picked.key === ref ? picked.position : ayah?.position ?? 1;
  const pickedInfo = wd.value?.find((w) => w.position === pickedPos) ?? null;
  const rc = useLoad<number>(
    tab === 'words' && wordData && wordDataInstalled && pickedInfo?.root ? `${wordData.id}/root/${pickedInfo.root}` : null,
    wordData && pickedInfo?.root ? () => getRootCount(wordData.db.file, pickedInfo.root!) : null,
  );
  const tf = useLoad<AyahTafsir | null>(
    ref && tab === 'tafseer' && tafsir && tafsirInstalled ? `${tafsir.id}/${ref}` : null,
    ayah && tafsir ? () => getTafsir(tafsir.db.file, ayah.surah, ayah.ayah) : null,
  );
  const mt = useLoad<{ phrases: SimilarPhrase[]; words: Map<string, { position: number; text: string }[]> } | null>(
    ref && tab === 'mutashabihat' && mutashabihat && mutashabihatInstalled ? `${mutashabihat.id}/${mushaf.id}/${ref}` : null,
    ayah && mutashabihat
      ? async () => {
          const phrases = await getSimilarPhrases(mutashabihat.db.file, ayah.surah, ayah.ayah);
          const words = new Map<string, { position: number; text: string }[]>();
          // Page-font mushafs store glyph codes that only their own page's font can draw.
          if (mushaf.rendering === 'font') {
            const keys = new Set<string>([`${ayah.surah}:${ayah.ayah}`]);
            for (const ph of phrases) for (const o of ph.others) keys.add(`${o.surah}:${o.ayah}`);
            for (const k of keys) {
              const [s, a] = k.split(':').map(Number);
              words.set(k, await getAyahWords(mushaf.db.file, s, a));
            }
          }
          return { phrases, words };
        }
      : null,
  );

  if (!ayah) return null;

  // Arabic for the header and the Words tab: the chosen script, else the mushaf's own words.
  const arabicWords: { position: number; text: string }[] = scriptFile ? sw.value ?? [] : arabic?.words ?? [];
  const arabicFont = scriptFile ? scriptFont : arabic?.fontFamily ?? undefined;
  const textLang = settings.textLang;

  const rtl = (lang: string | undefined) => lang === 'ur';
  const prose = (lang: string | undefined) => [
    styles.body,
    { color: p.text, textAlign: rtl(lang) ? 'right' : 'left', writingDirection: rtl(lang) ? 'rtl' : 'ltr' } as const,
  ];
  const quiet = (msg: string) => <Text style={[styles.body, { color: p.quietText }]}>{msg}</Text>;
  const spinner = <ActivityIndicator color={p.accent} style={{ marginTop: 24 }} />;

  const chooseTafsir = (entry: TafsirEntry) => {
    setInstalling(entry.id);
    setInstallError(false);
    installPack(entry.db)
      .then(() => settings.set({ tafsirByLang: { ...settings.tafsirByLang, [settings.textLang]: entry.id } }))
      .catch(() => setInstallError(true))
      .finally(() => setInstalling(null));
  };

  const tafsirPicker = (
    <View>
      <Text style={[styles.body, { color: p.quietText, marginBottom: 8 }]}>{t.chooseTafsir}</Text>
      {tafsirChoices.length === 0 ? quiet(t.tafseerNotAvailable) : null}
      {tafsirChoices.map((c) => (
        <Pressable
          key={c.id}
          disabled={!!installing}
          onPress={() => chooseTafsir(c)}
          style={[styles.choice, { borderColor: p.cardBorder, backgroundColor: p.background }]}
        >
          <Text style={{ color: p.text, fontWeight: '600', fontSize: 16 }}>{c.name[settings.language]}</Text>
          <Text style={{ color: p.quietText, fontSize: 13 }}>
            {installing === c.id ? t.downloading : `${(c.db.size / 1_000_000).toFixed(0)} MB`}
          </Text>
        </Pressable>
      ))}
      {installError ? <Text style={{ color: p.danger, marginTop: 6 }}>{t.noInternet}</Text> : null}
    </View>
  );

  const phraseText = (place: PhrasePlace, highlight: boolean) => {
    const words = mt.value?.words.get(`${place.surah}:${place.ayah}`);
    if (!words || words.length === 0) return null;
    return (
      <Text style={[styles.arabic, { color: p.text, fontFamily: mushafFontFamily }]}>
        {words.map((w, i) => {
          const inPhrase = w.position >= place.from && w.position <= place.to;
          return (
            <Text
              key={w.position}
              style={inPhrase && highlight ? { color: p.accent, backgroundColor: p.wordHighlight } : inPhrase ? { color: p.accent } : undefined}
            >
              {i > 0 ? ' ' : ''}
              {w.text}
            </Text>
          );
        })}
      </Text>
    );
  };

  const langChips =
    tab === 'mutashabihat' ? null : (
      <View style={styles.langRow}>
        {(
          [
            ['ur', 'اردو'],
            ['en', 'English'],
          ] as const
        ).map(([code, label]) => (
          <Pressable
            key={code}
            onPress={() => settings.set({ textLang: code })}
            style={[styles.langChip, { borderColor: p.accent, backgroundColor: settings.textLang === code ? p.accent : 'transparent' }]}
          >
            <Text style={{ color: settings.textLang === code ? p.accentText : p.accent, fontWeight: '700', fontSize: 13 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    );

  const content = () => {
    if (tab === 'tarjuma') {
      if (!translation || !translationInstalled) return quiet(t.tarjumaNotInstalled);
      if (tr.loading) return spinner;
      return (
        <>
          {tl.value ? <Text style={[styles.translit, { color: p.accent }]}>{tl.value}</Text> : null}
          <Text style={prose(translation.lang)}>{tr.value?.text ?? ''}</Text>
          {tr.value?.footnotes ? (
            <View style={[styles.notes, { borderColor: p.cardBorder }]}>
              <Text style={[styles.notesTitle, { color: p.quietText }]}>{t.footnotes}</Text>
              <Text style={[prose(translation.lang), styles.note]}>{tr.value.footnotes}</Text>
            </View>
          ) : null}
          <Text style={[styles.source, { color: p.quietText }]}>
            {translation.name[settings.language]} · {t.source}: {translation.source}
            {translation.reviewedBy ? ` · ${t.reviewedBy}: ${translation.reviewedBy}` : ''}
          </Text>
        </>
      );
    }
    if (tab === 'words') {
      if (!wordData || !wordDataInstalled) return quiet(t.wordDataMissing);
      if (wd.loading) return spinner;
      const words = wd.value ?? [];
      const meaning = (w: WordInfo) => (textLang === 'ur' ? w.meaningUr ?? w.meaningEn : w.meaningEn ?? w.meaningUr);
      const arabicOf = (pos: number) => arabicWords.find((a) => a.position === pos)?.text ?? '';
      return (
        <>
          {pickedInfo ? (
            <View style={[styles.wordCard, { borderColor: p.gold, backgroundColor: p.background }]}>
              <Text allowFontScaling={false} style={[styles.wordBig, { color: p.text, fontFamily: arabicFont }]}>
                {arabicOf(pickedInfo.position)}
              </Text>
              {pickedInfo.translit ? <Text style={[styles.translit, { color: p.accent, textAlign: 'center' }]}>{pickedInfo.translit}</Text> : null}
              <Text style={[styles.wordMeaning, prose(textLang), { textAlign: 'center' }]}>{meaning(pickedInfo) ?? ''}</Text>
              <View style={styles.morphRow}>
                {(
                  [
                    [t.root, pickedInfo.root],
                    [t.lemma, pickedInfo.lemma],
                    [t.stem, pickedInfo.stem],
                  ] as const
                )
                  .filter(([, v]) => !!v)
                  .map(([label, v]) => (
                    <View key={label} style={[styles.morph, { borderColor: p.cardBorder, backgroundColor: p.card }]}>
                      <Text style={{ color: p.quietText, fontSize: 11 }}>{label}</Text>
                      <Text style={{ color: p.text, fontSize: 20 }}>{v}</Text>
                    </View>
                  ))}
              </View>
              {pickedInfo.root && rc.value ? <Text style={[styles.rootCount, { color: p.quietText }]}>{t.rootCount(rc.value)}</Text> : null}
            </View>
          ) : null}
          <Text style={[styles.hint, { color: p.quietText }]}>{t.tapWordHint}</Text>
          <View style={styles.wordGrid}>
            {words.map((w) => {
              const on = w.position === pickedPos;
              return (
                <Pressable
                  key={w.position}
                  onPress={() => setPicked({ key: ref!, position: w.position })}
                  style={[styles.wordCell, { borderColor: on ? p.accent : p.cardBorder, backgroundColor: on ? p.ayahHighlight : p.background }]}
                >
                  <Text allowFontScaling={false} style={[styles.wordArabic, { color: p.text, fontFamily: arabicFont }]}>
                    {arabicOf(w.position)}
                  </Text>
                  <Text numberOfLines={2} style={[styles.wordSmall, { color: p.text }]}>
                    {meaning(w) ?? ''}
                  </Text>
                  {w.translit ? (
                    <Text numberOfLines={1} style={[styles.wordTiny, { color: p.accent }]}>
                      {w.translit}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.source, { color: p.quietText }]}>
            {t.source}: {wordData.source}
          </Text>
        </>
      );
    }
    if (tab === 'tafseer') {
      if (!tafsir || !tafsirInstalled) return tafsirPicker;
      if (tf.loading) return spinner;
      if (!tf.value) return quiet(t.tafseerNotAvailable);
      const range =
        tf.value.fromAyah !== tf.value.toAyah ? t.tafsirCovers(tf.value.surah, tf.value.fromAyah, tf.value.toAyah) : null;
      return (
        <>
          <Pressable onPress={() => settings.set({ tafsirByLang: { ...settings.tafsirByLang, [settings.textLang]: undefined } })}>
            <Text style={[styles.changeLink, { color: p.accent }]}>
              {tafsir.name[settings.language]} · {t.change}
            </Text>
          </Pressable>
          {range ? <Text style={[styles.rangeNote, { color: p.quietText }]}>{range}</Text> : null}
          <Text style={prose(tafsir.lang)}>{tf.value.text}</Text>
          <Text style={[styles.source, { color: p.quietText }]}>
            {t.source}: {tafsir.source}
          </Text>
        </>
      );
    }
    // mutashabihat
    if (!mutashabihat) return quiet(t.mutashabihatNotInstalled);
    if (!mutashabihatInstalled) return quiet(t.mutashabihatNotInstalled);
    if (mt.loading) return spinner;
    const phrases = mt.value?.phrases ?? [];
    if (phrases.length === 0) return quiet(t.noMutashabihat);
    return (
      <>
        <Text style={[styles.body, { color: p.quietText, marginBottom: 6 }]}>{t.mutashabihatHint}</Text>
        {phrases.map((ph) => (
          <View key={`${ph.id}-${ph.here.from}`} style={[styles.phrase, { borderColor: p.cardBorder, backgroundColor: p.background }]}>
            {phraseText(ph.here, true)}
            <Text style={[styles.phraseMeta, { color: p.quietText }]}>{t.repeatsIn(ph.count, ph.surahs)}</Text>
            {ph.others.map((o) => (
              <Pressable
                key={`${o.surah}:${o.ayah}:${o.from}`}
                onPress={() => onGoToAyah({ surah: o.surah, ayah: o.ayah })}
                style={[styles.place, { borderColor: p.cardBorder }]}
              >
                <Text style={[styles.placeRef, { color: p.accent }]}>
                  {surahName(o.surah)} · {o.surah}:{o.ayah} ›
                </Text>
                {phraseText(o, false)}
              </Pressable>
            ))}
          </View>
        ))}
        <Text style={[styles.source, { color: p.quietText }]}>
          {t.source}: {mutashabihat.source}
        </Text>
      </>
    );
  };

  const share = () => {
    const where = `${surahName(ayah.surah)} ${ayah.surah}:${ayah.ayah}`;
    const body = tr.value?.text ? `${tr.value.text}\n\n— ${where}\n${translation?.name.en ?? ''}` : where;
    Share.share({ message: body }).catch(() => undefined);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: p.card, direction: settings.language === 'ur' ? 'rtl' : 'ltr' }]}>
        <View style={[styles.handle, { backgroundColor: p.cardBorder }]} />
        <View style={styles.headRow}>
          <Text style={[styles.heading, { color: p.text }]}>
            {surahName(ayah.surah)} · {t.ayah} {ayah.ayah}
          </Text>
          <Pressable accessibilityLabel={t.close} onPress={onClose} hitSlop={10}>
            <Text style={{ color: p.quietText, fontSize: 22 }}>✕</Text>
          </Pressable>
        </View>
        <View style={[styles.tabs, { backgroundColor: p.background }]}>
          {(['tarjuma', 'words', 'tafseer', 'mutashabihat'] as Tab[]).map((k) => (
            <Pressable
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tab, { backgroundColor: tab === k ? p.accent : 'transparent' }]}
            >
              <Text numberOfLines={1} style={{ color: tab === k ? p.accentText : p.quietText, fontWeight: '700', fontSize: 13 }}>
                {k === 'words' ? t.wordTab : t[k]}
              </Text>
            </Pressable>
          ))}
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 8 }}>
          {arabicWords.length > 0 ? (
            <Text allowFontScaling={false} style={[styles.ayahArabic, { color: p.text, fontFamily: arabicFont, borderColor: p.cardBorder }]}>
              {arabicWords.map((w) => w.text).join(' ')}
            </Text>
          ) : null}
          {langChips}
          {content()}
        </ScrollView>
        <View style={[styles.actions, { borderColor: p.cardBorder }]}>
          <Action icon="▶" label={t.playFromHere} color={p.accent} onPress={onPlayFromHere} />
          <Action icon={bookmarked ? '★' : '☆'} label={bookmarked ? t.bookmarked : t.bookmark} color={p.accent} onPress={onToggleBookmark} />
          <Action icon="⤴" label={t.share} color={p.accent} onPress={share} />
        </View>
      </View>
    </Modal>
  );
}

function Action({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Text style={{ color, fontSize: 20 }}>{icon}</Text>
      <Text style={{ color, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '80%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 18, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 8 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  heading: { fontSize: 17, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderRadius: 12, padding: 4, marginBottom: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  scroll: { flexGrow: 0, minHeight: 160 },
  body: { fontSize: 18, lineHeight: 34 },
  notes: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  notesTitle: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  note: { fontSize: 15, lineHeight: 28 },
  source: { fontSize: 12, marginTop: 14 },
  changeLink: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  rangeNote: { fontSize: 13, marginBottom: 8 },
  choice: { borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 8 },
  phrase: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  phraseMeta: { fontSize: 13, marginTop: 4, marginBottom: 6 },
  place: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  placeRef: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  ayahArabic: { fontSize: 26, lineHeight: 50, textAlign: 'right', writingDirection: 'rtl', paddingBottom: 8, marginBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  langRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  langChip: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 5 },
  translit: { fontSize: 15, fontStyle: 'italic', lineHeight: 24, marginBottom: 8 },
  hint: { fontSize: 13, marginVertical: 8 },
  wordCard: { borderWidth: 1.5, borderRadius: 14, padding: 14, alignItems: 'center', marginBottom: 4 },
  wordBig: { fontSize: 40, lineHeight: 70, textAlign: 'center' },
  wordMeaning: { fontSize: 18, lineHeight: 30, marginTop: 2 },
  morphRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' },
  morph: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', minWidth: 72 },
  rootCount: { fontSize: 12, marginTop: 8 },
  wordGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 },
  wordCell: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center', minWidth: 74, maxWidth: 120 },
  wordArabic: { fontSize: 22, lineHeight: 40, textAlign: 'center' },
  wordSmall: { fontSize: 12, textAlign: 'center' },
  wordTiny: { fontSize: 11, fontStyle: 'italic', textAlign: 'center' },
  arabic: { fontSize: 22, lineHeight: 42, textAlign: 'right', writingDirection: 'rtl' },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  action: { alignItems: 'center', paddingHorizontal: 12, gap: 2 },
});
