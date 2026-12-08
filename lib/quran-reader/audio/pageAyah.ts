import type { MushafWordLayout } from '../word-data/types';

export type PageAyahRef = { surah: number; ayah: number };

/** Versets uniques de la page, dans l'ordre du layout. */
export function ayahsOnPage(
  layout: MushafWordLayout | null
): PageAyahRef[] {
  if (!layout) return [];
  const out: PageAyahRef[] = [];
  const seen = new Set<string>();
  for (const word of layout.words) {
    const s = word.surah;
    const a = word.ayah;
    if (s == null || a == null) continue;
    const key = `${s}:${a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ surah: s, ayah: a });
  }
  return out;
}

/** Premier couple (sourate, ayah) présent sur la page. */
export function firstAyahOnPage(
  layout: MushafWordLayout | null
): PageAyahRef | null {
  const list = ayahsOnPage(layout);
  return list[0] ?? null;
}

export function ayahOnPage(
  layout: MushafWordLayout | null,
  surah: number,
  ayah: number
): boolean {
  if (!layout) return false;
  return layout.words.some((w) => w.surah === surah && w.ayah === ayah);
}
