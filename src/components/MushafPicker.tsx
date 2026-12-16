import { Fragment } from 'react';
import { Text } from 'react-native';

import { mushafGroups } from '../content/store';
import type { Manifest } from '../content/types';
import { useT } from '../i18n/strings';
import { useSettings } from '../store/settings';
import { usePalette } from '../theme/usePalette';
import { OptionCard } from './ui';

/** Every layout in the manifest, grouped by script, as built from the QUL mushaf layouts. */
export function MushafPicker({ manifest }: { manifest: Manifest | null }) {
  const t = useT();
  const p = usePalette();
  const language = useSettings((s) => s.language);
  const mushafId = useSettings((s) => s.mushafId);
  const set = useSettings((s) => s.set);

  return (
    <>
      {mushafGroups(manifest).map((group) => (
        <Fragment key={group.script}>
          <Text style={{ color: p.quietText, fontWeight: '700', marginTop: 8, marginBottom: 8 }}>
            {group.script === 'indopak' ? t.indopakGroup : t.madaniGroup}
          </Text>
          {group.items.map((m) => {
            const extras = [
              m.colourFont ? t.tajweedFont : m.hasTajweed ? t.tajweedText : null,
              m.rendering === 'page-fonts' ? t.pageFontsNote : null,
            ].filter(Boolean);
            return (
              <OptionCard
                key={m.id}
                title={m.name[language]}
                subtitle={[t.linesLabel(m.lines), t.pagesLabel(m.pages), ...extras].join(' · ')}
                selected={mushafId === m.id}
                onPress={() => set({ mushafId: m.id })}
              />
            );
          })}
        </Fragment>
      ))}
    </>
  );
}
