import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Language = 'ur' | 'en';
export type PageStyle = 'colour' | 'bw';
export type ViewMode = 'mushaf' | 'tarjuma';

export type Bookmark = { page: number; createdAt: number };

type SettingsState = {
  language: Language;
  /** Language of the tarjuma and tafseer, chosen apart from the app language. Urdu by default. */
  textLang: Language;
  /** Mushaf pages, or each ayah with its tarjuma underneath. */
  viewMode: ViewMode;
  /** Faint ruled line under each mushaf line, like a printed copy. */
  lineMarks: boolean;
  /** Line numbers in the page margin, for hifz. */
  lineNumbers: boolean;
  /** The long-press tip has been closed. */
  tipSeen: boolean;
  /** Chosen QUL layout (pack id). Several layouts can share a line count, so the id is stored. */
  mushafId: string | null;
  pageStyle: PageStyle;
  night: boolean;
  /** Font scale applied on top of the auto-fitted mushaf font size. */
  fontScale: number;
  reciterId: string | null;
  /** Translation pack chosen for each language. */
  translationByLang: Partial<Record<Language, string>>;
  /** Tafsir pack chosen for each language; none until the reader picks one. */
  tafsirByLang: Partial<Record<Language, string>>;
  onboarded: boolean;
  /** Last page read, per mushaf id, because page numbers differ between layouts. */
  lastPage: Record<string, number>;
  bookmarks: Record<string, Bookmark[]>;
  repeatAyah: number;
  /** Recitation speed, 0.75 to 1.5. */
  playbackRate: number;
  /** Script used for Arabic in the tarjuma view and ayah sheet; null = the mushaf's own text. */
  textScriptId: string | null;
  /** Show the Latin transliteration with the tarjuma. */
  showTranslit: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'toggleBookmark' | 'setLastPage'>>) => void;
  setLastPage: (mushafId: string, page: number) => void;
  toggleBookmark: (mushafId: string, page: number) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      language: 'ur',
      textLang: 'ur',
      viewMode: 'mushaf',
      lineMarks: true,
      lineNumbers: false,
      tipSeen: false,
      mushafId: null,
      pageStyle: 'colour',
      night: false,
      fontScale: 1,
      reciterId: null,
      translationByLang: {},
      tafsirByLang: {},
      onboarded: false,
      lastPage: {},
      bookmarks: {},
      repeatAyah: 1,
      playbackRate: 1,
      textScriptId: null,
      showTranslit: true,
      set: (patch) => set(patch),
      setLastPage: (mushafId, page) =>
        set((s) => ({ lastPage: { ...s.lastPage, [mushafId]: page } })),
      toggleBookmark: (mushafId, page) =>
        set((s) => {
          const list = s.bookmarks[mushafId] ?? [];
          const exists = list.some((b) => b.page === page);
          const next = exists
            ? list.filter((b) => b.page !== page)
            : [...list, { page, createdAt: Date.now() }];
          return { bookmarks: { ...s.bookmarks, [mushafId]: next } };
        }),
    }),
    {
      name: 'settings-v1',
      version: 7,
      // v1 stored a line count (13/15/16); v2 stores the chosen layout's id.
      migrate: (persisted, version) => {
        const s = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) {
          delete s.lines;
          s.mushafId = null;
          s.onboarded = false;
        }
        if (version < 3) s.tafsirByLang = {};
        if (version < 7) {
          s.textScriptId = null;
          s.showTranslit = true;
        }
        if (version < 6) s.playbackRate = 1;
        if (version < 5) {
          s.lineMarks = true;
          s.lineNumbers = false;
        }
        if (version < 4) {
          s.textLang = 'ur';
          s.viewMode = 'mushaf';
        }
        return s as unknown as SettingsState;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ set: _s, setLastPage: _l, toggleBookmark: _b, ...rest }) => rest,
    },
  ),
);

/** True once the persisted settings have been read from storage. */
export function useSettingsHydrated(): boolean {
  return useSettings.persist.hasHydrated();
}
