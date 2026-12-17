import { useSettings } from '../store/settings';
import { findMushaf, findRecitation, findTafsir, findTranslation, isInstalled, useContent } from './store';
import type { PackFile } from './types';

/** The mushaf, qari and translation the reader has chosen, and whether each is installed. */
export function useActiveContent() {
  const manifest = useContent((s) => s.manifest);
  const installed = useContent((s) => s.installed);
  const mushafId = useSettings((s) => s.mushafId);
  const reciterId = useSettings((s) => s.reciterId);
  // Tarjuma and tafseer follow their own language, not the app language.
  const textLang = useSettings((s) => s.textLang);
  const translationByLang = useSettings((s) => s.translationByLang);
  const tafsirByLang = useSettings((s) => s.tafsirByLang);

  const mushaf = findMushaf(manifest, mushafId);
  const recitation = findRecitation(manifest, reciterId);
  const translation = findTranslation(manifest, textLang, translationByLang[textLang]);
  const tafsir = findTafsir(manifest, textLang, tafsirByLang[textLang]);
  const mutashabihat = manifest?.mutashabihat ?? undefined;

  // Page fonts (KFGQPC V1/V2/V4) are fetched page by page as the reader opens them,
  // so only the layout and a whole-mushaf font must be installed up front.
  const mushafReady =
    !!mushaf && isInstalled(installed, mushaf.db) && (!mushaf.font || isInstalled(installed, mushaf.font));
  const recitationReady = !!recitation && isInstalled(installed, recitation.db);
  const translationReady = !!translation && isInstalled(installed, translation.db);
  const tafsirReady = !!tafsir && isInstalled(installed, tafsir.db);
  const mutashabihatReady = !!mutashabihat && isInstalled(installed, mutashabihat.db);

  const missing: PackFile[] = [];
  if (mushaf) {
    if (!isInstalled(installed, mushaf.db)) missing.push(mushaf.db);
    if (mushaf.font && !isInstalled(installed, mushaf.font)) missing.push(mushaf.font);
  }
  if (recitation && !recitationReady) missing.push(recitation.db);
  if (translation && !translationReady) missing.push(translation.db);
  if (tafsir && !tafsirReady) missing.push(tafsir.db);
  if (mutashabihat && !mutashabihatReady) missing.push(mutashabihat.db);

  return {
    manifest,
    mushaf,
    recitation,
    translation,
    tafsir,
    mutashabihat,
    mushafReady,
    recitationReady,
    translationReady,
    tafsirReady,
    mutashabihatReady,
    missing,
  };
}
