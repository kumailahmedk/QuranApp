import { useSettings } from '../store/settings';
import { dark, light, type Palette } from './colors';

export function usePalette(): Palette {
  const night = useSettings((s) => s.night);
  return night ? dark : light;
}
