import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchVerifiedManifest } from './manifest';
import { installPack } from './packs';
import { useContent } from './store';
import { useActiveContent } from './useActiveContent';

export type SyncState =
  | { status: 'idle' }
  | { status: 'downloading'; done: number; total: number }
  | { status: 'error' };

/**
 * Keeps the reader up to date without sending it back to the download screen:
 * - fetches and verifies the latest manifest once when the reader opens, so new
 *   tarjumas, tafsirs and mutashabihat show up;
 * - downloads (and checks) any pack the reader has chosen but not installed yet.
 * The mushaf itself is installed before the reader opens, so only small packs land here.
 */
export function useBackgroundSync(): { sync: SyncState; retry: () => void } {
  const setManifest = useContent((s) => s.setManifest);
  const { missing } = useActiveContent();
  const [sync, setSync] = useState<SyncState>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  // Bumped after a successful round, so packs that became missing meanwhile are fetched too.
  const [round, setRound] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    fetchVerifiedManifest()
      .then(setManifest)
      .catch(() => undefined); // offline: keep the verified manifest saved earlier
  }, [setManifest, attempt]);

  const key = missing.map((f) => f.file).join('|');

  useEffect(() => {
    if (!key || busy.current) return;
    busy.current = true;
    const list = [...missing];
    let done = 0;
    setSync({ status: 'downloading', done, total: list.length });
    (async () => {
      try {
        for (const pack of list) {
          await installPack(pack);
          done += 1;
          setSync({ status: 'downloading', done, total: list.length });
        }
        setSync({ status: 'idle' });
        setRound((n) => n + 1);
      } catch {
        setSync({ status: 'error' });
      } finally {
        busy.current = false;
      }
    })();
    // `key` lists the missing files; `missing` is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt, round]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { sync, retry };
}
