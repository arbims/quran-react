import { catalogSurahs } from '@/data/catalog';

/** Multiplicateur du temps d'écoute → silence pour répéter. */
export const TALQIN_GAP_OPTIONS = [
  { id: '0.5x', label: 'نصف المدة', multiplier: 0.5 },
  { id: '1x', label: 'نفس المدة', multiplier: 1 },
  { id: '1.5x', label: 'مرة ونصف', multiplier: 1.5 },
  { id: '2x', label: 'ضعف المدة', multiplier: 2 },
] as const;
export type TalqinGapId = (typeof TALQIN_GAP_OPTIONS)[number]['id'];

/**
 * Nombre d'écoutes du passage. `0` = boucle sans fin (مستمر).
 * Chaque écoute est suivie du silence de répétition.
 */
export const TALQIN_REPEAT_OPTIONS = [
  { count: 1, label: '1' },
  { count: 2, label: '2' },
  { count: 3, label: '3' },
  { count: 5, label: '5' },
  { count: 7, label: '7' },
  { count: 10, label: '10' },
  { count: 0, label: 'مستمر' },
] as const;
export type TalqinRepeatCount = (typeof TALQIN_REPEAT_OPTIONS)[number]['count'];

export type TalqinPhase = 'playing' | 'gap';

export type TalqinConfig = {
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  gapId: TalqinGapId;
  repeatCount: TalqinRepeatCount;
};

export type TalqinRuntime = TalqinConfig & {
  passageLen: number;
  phase: TalqinPhase;
  cycleStartedAt: number;
  gapEndsAt: number;
  gapTotalMs: number;
};

function surahMeta(id: number) {
  return catalogSurahs.find((s) => s.id === id) ?? catalogSurahs[0];
}

export function gapMultiplier(gapId: TalqinGapId): number {
  return TALQIN_GAP_OPTIONS.find((g) => g.id === gapId)?.multiplier ?? 1;
}

/**
 * Silence après l'écoute. « نصف المدة » reste proche de la moitié entendue
 * (plancher court) ; les autres gardent un minimum d'environ 2 s.
 */
export function gapDurationMs(heardMs: number, gapId: TalqinGapId): number {
  const scaled = Math.round(Math.max(0, heardMs) * gapMultiplier(gapId));
  const floor = gapId === '0.5x' ? 500 : 2000;
  return Math.max(floor, scaled);
}

/** Avance de `steps` versets (peut changer de sourate). */
export function advanceAyahs(
  surah: number,
  ayah: number,
  steps: number
): { surah: number; ayah: number } | null {
  let s = surah;
  let a = ayah;
  for (let i = 0; i < steps; i++) {
    const meta = surahMeta(s);
    if (a < meta.ayahCount) {
      a += 1;
      continue;
    }
    if (s >= 114) return null;
    s += 1;
    a = 1;
  }
  return { surah: s, ayah: a };
}

/** Nombre de versets inclus entre début et fin. */
export function passageLenBetween(
  startSurah: number,
  startAyah: number,
  endSurah: number,
  endAyah: number
): number {
  if (
    endSurah < startSurah ||
    (endSurah === startSurah && endAyah < startAyah)
  ) {
    return 1;
  }
  let n = 1;
  let s = startSurah;
  let a = startAyah;
  while (!(s === endSurah && a === endAyah)) {
    const next = advanceAyahs(s, a, 1);
    if (!next) break;
    s = next.surah;
    a = next.ayah;
    n += 1;
    if (n > 300) break;
  }
  return n;
}

export function passageEnd(
  startSurah: number,
  startAyah: number,
  passageLen: number
): { surah: number; ayah: number } {
  const end = advanceAyahs(startSurah, startAyah, Math.max(1, passageLen) - 1);
  return end ?? { surah: startSurah, ayah: startAyah };
}

/** Compare (s,a) à la borne de fin du passage (inclus). */
export function isAfterPassageEnd(
  surah: number,
  ayah: number,
  endSurah: number,
  endAyah: number
): boolean {
  if (surah > endSurah) return true;
  if (surah < endSurah) return false;
  return ayah > endAyah;
}

export function isBeforePassageStart(
  surah: number,
  ayah: number,
  startSurah: number,
  startAyah: number
): boolean {
  if (surah < startSurah) return true;
  if (surah > startSurah) return false;
  return ayah < startAyah;
}

export function isSameAyah(
  a: { surah: number; ayah: number },
  b: { surah: number; ayah: number }
): boolean {
  return a.surah === b.surah && a.ayah === b.ayah;
}
