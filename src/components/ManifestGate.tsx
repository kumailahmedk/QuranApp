import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { ManifestState } from '../content/useManifest';
import { useT } from '../i18n/strings';
import { Button, Hint, Loading, styles } from './ui';

/** Shows loading or a clear error until a verified manifest is available. */
export function ManifestGate({
  state,
  reload,
  children,
}: {
  state: ManifestState;
  reload: () => void;
  children: ReactNode;
}) {
  const t = useT();
  if (state.status === 'loading') return <Loading label={t.loadingContent} />;
  if (state.status === 'error') {
    const msg =
      state.kind === 'not-configured' ? t.contentNotConfigured : state.kind === 'network' ? t.noInternet : t.contentInvalid;
    return (
      <View style={styles.center}>
        <Hint>{msg}</Hint>
        {state.kind !== 'not-configured' ? <Button label={t.retry} onPress={reload} /> : null}
      </View>
    );
  }
  return <>{children}</>;
}
