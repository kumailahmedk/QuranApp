import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Manifest, MushafEntry, RecitationEntry, TafsirEntry, TranslationEntry } from './types';

/** A pack that has been downloaded and passed its SHA-256 check. */
export type InstalledPack = { file: string; sha256: string };

type ContentState = {
  manifest: Manifest | null;
  installed: Record<string, InstalledPack>;
  setManifest: (m: Manifest) => void;
  markInstalled: (file: string, sha256: string) => void;
  forget: (file: string) => void;
};

export const useContent = create<ContentState>()(
  persist(
    (set) => ({
      manifest: null,
      installed: {},
      setManifest: (manifest) => set({ manifest }),
      markInstalled: (file, sha256) =>
        set((s) => ({ installed: { ...s.installed, [file]: { file, sha256 } } })),
      forget: (file) =>
        set((s) => {
          const { [file]: _gone, ...rest } = s.installed;
          return { installed: rest };
        }),
    }),
    {
      name: 'content-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ manifest, installed }) => ({ manifest, installed }),
    },
  ),
);

export function isInstalled(
  installed: Record<string, InstalledPack>,
  pack: { file: string; sha256: string },
): boolean {
  return installed[pack.file]?.sha256 === pack.sha256;
}

export function findMushaf(m: Manifest | null, id: string | null): MushafEntry | undefined {
  return id ? m?.mushafs.find((x) => x.id === id) : undefined;
}

/** Layouts grouped for the picker: Indo-Pak first, then Madani; fewer lines first. */
export function mushafGroups(m: Manifest | null): { script: MushafEntry['script']; items: MushafEntry[] }[] {
  const list = [...(m?.mushafs ?? [])].sort((a, b) => a.lines - b.lines || a.pages - b.pages);
  return (['indopak', 'madani'] as const)
    .map((script) => ({ script, items: list.filter((x) => x.script === script) }))
    .filter((g) => g.items.length > 0);
}

export function findRecitation(m: Manifest | null, id: string | null): RecitationEntry | undefined {
  return id ? m?.recitations.find((x) => x.id === id) : undefined;
}

/** Tafsirs are large, so none is chosen until the reader picks one. */
export function findTafsir(m: Manifest | null, lang: 'ur' | 'en', id?: string): TafsirEntry | undefined {
  return id ? m?.tafsirs?.find((t) => t.id === id && t.lang === lang) : undefined;
}

export function findTranslation(
  m: Manifest | null,
  lang: 'ur' | 'en',
  preferredId?: string,
): TranslationEntry | undefined {
  const list = m?.translations.filter((t) => t.lang === lang) ?? [];
  return list.find((t) => t.id === preferredId) ?? list[0];
}
