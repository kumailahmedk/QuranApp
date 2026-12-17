export type Palette = {
  background: string;
  page: string;
  pageBorder: string;
  text: string;
  quietText: string;
  accent: string;
  accentText: string;
  card: string;
  cardBorder: string;
  ayahHighlight: string;
  wordHighlight: string;
  danger: string;
  /** Gold used for the page frame, surah bands and ornaments. */
  gold: string;
  /** Faint ruled line under each mushaf line. */
  ruleLine: string;
  /** Top bar of the reader. */
  bar: string;
  barText: string;
};

// Contrast: text on page is above 15:1 in both themes, accent on white and accentText on accent above 7:1.
export const light: Palette = {
  background: '#F2EEE4',
  page: '#FFFCF3',
  pageBorder: '#C9A961',
  text: '#141414',
  quietText: '#5A5446',
  accent: '#0D5A48',
  accentText: '#FFFFFF',
  card: '#FFFFFF',
  cardBorder: '#E2D8C2',
  ayahHighlight: 'rgba(13,90,72,0.12)',
  wordHighlight: 'rgba(201,160,70,0.55)',
  danger: '#B3261E',
  gold: '#A9842E',
  ruleLine: 'rgba(169,132,46,0.32)',
  bar: '#0D5A48',
  barText: '#FFFFFF',
};

export const dark: Palette = {
  background: '#0A0E0D',
  page: '#111715',
  pageBorder: '#8C7440',
  text: '#F3EFE4',
  quietText: '#B7B0A1',
  accent: '#6FD3B5',
  accentText: '#04110D',
  card: '#18201E',
  cardBorder: '#2B3532',
  ayahHighlight: 'rgba(111,211,181,0.18)',
  wordHighlight: 'rgba(214,176,90,0.50)',
  danger: '#F2B8B5',
  gold: '#D6B05A',
  ruleLine: 'rgba(214,176,90,0.26)',
  bar: '#0E2621',
  barText: '#F3EFE4',
};

/**
 * Tajweed rule colours, keyed by the rule class names used in the
 * KFGQPC / QUL tajweed scripts. Unknown classes render in the normal text colour.
 * Have a qari confirm these against the printed colour-coded mushaf you follow.
 */
export const tajweedColors: Record<string, string> = {
  ham_wasl: '#AAAAAA',
  laam_shamsiyah: '#AAAAAA',
  slnt: '#AAAAAA',
  madda_normal: '#537FFF',
  madda_permissible: '#4050FF',
  madda_necessary: '#000EBC',
  madda_obligatory: '#2144C1',
  madda_obligatory_mottasel: '#2144C1',
  madda_obligatory_monfasel: '#2144C1',
  qalaqah: '#DD0008',
  ikhafa_shafawi: '#D500B7',
  ikhafa: '#9400A8',
  idgham_shafawi: '#58B800',
  iqlab: '#26BFFD',
  idgham_ghunnah: '#169777',
  idgham_wo_ghunnah: '#169200',
  idgham_mutajanisayn: '#A1A1A1',
  idgham_mutaqaribayn: '#A1A1A1',
  ghunnah: '#FF7E1E',
};
