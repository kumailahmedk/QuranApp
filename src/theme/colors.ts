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
};

export const light: Palette = {
  background: '#F4F1EA',
  page: '#FFFDF7',
  pageBorder: '#D9CFB8',
  text: '#1B1B1B',
  quietText: '#6B6457',
  accent: '#1F6F5C',
  accentText: '#FFFFFF',
  card: '#FFFFFF',
  cardBorder: '#E2DBCB',
  ayahHighlight: 'rgba(31,111,92,0.10)',
  wordHighlight: 'rgba(214,160,40,0.45)',
  danger: '#B3261E',
};

export const dark: Palette = {
  background: '#101312',
  page: '#171B1A',
  pageBorder: '#2B3331',
  text: '#ECE7DC',
  quietText: '#A49D8F',
  accent: '#5FBFA4',
  accentText: '#0E1514',
  card: '#1C2120',
  cardBorder: '#2E3634',
  ayahHighlight: 'rgba(95,191,164,0.16)',
  wordHighlight: 'rgba(214,160,40,0.45)',
  danger: '#F2B8B5',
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
