import { useEffect, useState } from 'react';

import { useContent } from '../content/store';
import { useSettings } from './settings';

/** True once both persisted stores have been read back from device storage. */
export function useHydrated(): boolean {
  const check = () => useSettings.persist.hasHydrated() && useContent.persist.hasHydrated();
  const [ready, setReady] = useState(check);

  useEffect(() => {
    if (ready) return;
    const update = () => setReady(check());
    const a = useSettings.persist.onFinishHydration(update);
    const b = useContent.persist.onFinishHydration(update);
    update();
    return () => {
      a();
      b();
    };
  }, [ready]);

  return ready;
}
