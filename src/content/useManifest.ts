import { useCallback, useEffect, useState } from 'react';

import { ContentError, fetchVerifiedManifest } from './manifest';
import { useContent } from './store';

export type ManifestState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; kind: ContentError['kind'] };

/**
 * Fetches and verifies the latest manifest. If the device is offline but a
 * verified manifest was saved earlier, that one is used.
 */
export function useManifest(): { state: ManifestState; reload: () => void } {
  const setManifest = useContent((s) => s.setManifest);
  const [state, setState] = useState<ManifestState>({ status: 'loading' });

  const fetchIt = useCallback(() => {
    fetchVerifiedManifest()
      .then((m) => {
        setManifest(m);
        setState({ status: 'ready' });
      })
      .catch((e: unknown) => {
        const kind = e instanceof ContentError ? e.kind : 'invalid';
        const hasSaved = useContent.getState().manifest != null;
        if (kind === 'network' && hasSaved) setState({ status: 'ready' });
        else setState({ status: 'error', kind });
      });
  }, [setManifest]);

  useEffect(fetchIt, [fetchIt]);
  const reload = useCallback(() => {
    setState({ status: 'loading' });
    fetchIt();
  }, [fetchIt]);
  return { state, reload };
}
