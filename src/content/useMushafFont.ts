import * as Font from 'expo-font';
import { useCallback, useEffect, useState } from 'react';

import { installPack, packFile } from './packs';
import type { MushafEntry } from './types';

function familyFor(mushaf: MushafEntry, page: number): string {
  return mushaf.rendering === 'page-fonts' ? `mushaf-${mushaf.id}-p${page}` : `mushaf-${mushaf.id}`;
}

/**
 * Loads the fonts a mushaf needs and returns the font family for any page.
 *
 * - One-font layouts: the font installed with the mushaf is loaded once.
 * - Page-font layouts (KFGQPC V1/V2/V4): each page has its own font. The fonts for
 *   the pages in `wanted` are downloaded, checked against their SHA-256 from the
 *   signed manifest, and loaded. A font that fails the check is never used.
 */
export function useMushafFonts(mushaf: MushafEntry, wanted: number[]): (page: number) => string | null {
  const [, setLoadedCount] = useState(0);
  const key = wanted.join(',');

  useEffect(() => {
    let cancelled = false;
    const pages = mushaf.rendering === 'page-fonts' ? [...new Set(wanted)] : [1];
    for (const page of pages) {
      const name = familyFor(mushaf, page);
      if (Font.isLoaded(name)) continue;
      const pack = mushaf.rendering === 'page-fonts' ? mushaf.pageFonts?.[page - 1] : mushaf.font;
      if (!pack) continue;
      installPack(pack)
        .then(() => Font.loadAsync({ [name]: packFile(pack.file).uri }))
        .then(() => !cancelled && setLoadedCount((n) => n + 1))
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
    // `key` stands for `wanted`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mushaf, key]);

  return useCallback(
    (page: number) => {
      const name = familyFor(mushaf, page);
      return Font.isLoaded(name) ? name : null;
    },
    [mushaf],
  );
}
