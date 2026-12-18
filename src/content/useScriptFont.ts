import * as Font from 'expo-font';
import { useEffect, useState } from 'react';

import { installPack, packFile } from './packs';
import type { ScriptEntry } from './types';

/**
 * Font family for a chosen Quran script, loaded from its verified pack.
 * Undefined while loading, or when the script is drawn with the system font.
 */
export function useScriptFont(script: ScriptEntry | undefined): string | undefined {
  const name = script?.font ? `script-${script.id}` : undefined;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!script?.font || !name || Font.isLoaded(name)) return;
    let cancelled = false;
    const pack = script.font;
    installPack(pack)
      .then(() => Font.loadAsync({ [name]: packFile(pack.file).uri }))
      .then(() => !cancelled && setTick((n) => n + 1))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [script, name]);

  return name && Font.isLoaded(name) ? name : undefined;
}
