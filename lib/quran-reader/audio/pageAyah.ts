import type { MushafWordLayout } from '../word-data/types';

/** Premier couple (sourate, ayah) présent sur la page. */
export function firstAyahOnPage(
  layout: MushafWordLayout | null
): { surah: number; ayah: number } | null {
  if (!layout) return null;
  for (const word of layout.words) {
    const s = word.surah;
    const a = word.ayah;
    if (s != null && a != null) return { surah: s, ayah: a };
  }
  return null;
}

export function ayahOnPage(
  layout: MushafWordLayout | null,
  surah: number,
  ayah: number
): boolean {
  if (!layout) return false;
  return layout.words.some((w) => w.surah === surah && w.ayah === ayah);
}
