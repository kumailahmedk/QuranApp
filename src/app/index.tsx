import { Redirect } from 'expo-router';

import { Loading, Screen } from '../components/ui';
import { useActiveContent } from '../content/useActiveContent';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { useHydrated } from '../store/useHydrated';

export default function Index() {
  const hydrated = useHydrated();
  const onboarded = useSettings((s) => s.onboarded);
  const { mushafReady } = useActiveContent();
  const t = useT();

  if (!hydrated) {
    return (
      <Screen>
        <Loading label={t.loadingContent} />
      </Screen>
    );
  }
  if (!onboarded) return <Redirect href="/onboarding" />;
  if (!mushafReady) return <Redirect href="/download" />;
  return <Redirect href="/reader" />;
}
