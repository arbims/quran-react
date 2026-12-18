import {
  ayatTimingUrl,
  EMBEDDED_TIMING_RECITER_IDS,
  type Reciter,
} from '../reciters';
import abdulbasitMujawwadTimings from './abdulbasit-mujawwad-timings.json';
import husaryMujawwadTimings from './husary-mujawwad-timings.json';
import { correctTimings } from './ayahPlayback';

export type AyahTiming = {
  ayah: number;
  /** ms — début du verset */
  start: number;
  /** ms — fin du verset (inclut pause éventuelle) */
  end: number;
  /**
   * ms — point d'enchaînement (wasl) avant la pause.
   * Si absent, on utilise `end`.
   */
  advanceAt?: number;
};

const cache = new Map<string, AyahTiming[]>();

type EmbeddedSurahTimings = [number, number][];

const EMBEDDED_SURAH_TIMINGS: Record<string, EmbeddedSurahTimings[]> = {
  'abdulbasit-mujawwad': abdulbasitMujawwadTimings as EmbeddedSurahTimings[],
  'husary-mujawwad': husaryMujawwadTimings as EmbeddedSurahTimings[],
};

function embeddedAyahRows(reciter: Reciter, surah: number): AyahTiming[] {
  const surahs = EMBEDDED_SURAH_TIMINGS[reciter.id];
  if (!surahs) return [];
  return (surahs[surah - 1] ?? []).map(([start, end], index) => ({
    ayah: index + 1,
    start,
    end,
  }));
}

function cacheKey(reciter: Reciter, surah: number): string {
  if (reciter.timingsUrl) return `qalun:${reciter.id}:${surah}`;
  return `mp3:${reciter.moshafId}:${reciter.server}:${surah}`;
}

function parseMp3QuranTimings(decoded: unknown): AyahTiming[] {
  if (!Array.isArray(decoded)) return [];
  const timings: AyahTiming[] = [];
  for (const item of decoded) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const ayah = row.ayah;
    const start = row.start_time;
    const end = row.end_time;
    if (
      typeof ayah !== 'number' || !Number.isInteger(ayah) ||
      typeof start !== 'number' ||
      typeof end !== 'number'
    ) {
      continue;
    }
    timings.push({
      ayah,
      start: Math.trunc(start),
      end: Math.trunc(end),
    });
  }
  timings.sort((a, b) => a.ayah - b.ayah);
  return timings;
}

/** Format qalun : `{ surahs: { "1": [[start,end,advance?], ...] } }` */
function parseQalunSurahTimings(
  decoded: unknown,
  surah: number
): AyahTiming[] {
  if (!decoded || typeof decoded !== 'object') return [];
  const root = decoded as { surahs?: Record<string, unknown> };
  const rows = root.surahs?.[String(surah)];
  if (!Array.isArray(rows)) return [];

  const timings: AyahTiming[] = [];
  rows.forEach((row, index) => {
    if (!Array.isArray(row) || row.length < 2) return;
    const start = Number(row[0]);
    const end = Number(row[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    const advanceRaw = row.length >= 3 ? Number(row[2]) : undefined;
    const advanceAt =
      advanceRaw != null &&
      Number.isFinite(advanceRaw) &&
      advanceRaw > start &&
      advanceRaw <= end
        ? Math.trunc(advanceRaw)
        : undefined;
    timings.push({
      ayah: index + 1,
      start: Math.trunc(start),
      end: Math.trunc(end),
      advanceAt,
    });
  });
  return timings;
}

/** Minutages du MP3 sélectionné — embarqués ou fournis par son édition. */
export async function loadAyahTimings(
  reciter: Reciter,
  surah: number,
  ayahCount: number
): Promise<AyahTiming[]> {
  const key = `${cacheKey(reciter, surah)}:${ayahCount}`;
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    let rows: AyahTiming[];
    if (!reciter.timingsUrl && EMBEDDED_TIMING_RECITER_IDS.has(reciter.id)) {
      rows = embeddedAyahRows(reciter, surah);
    } else {
      if (!reciter.timingsUrl && !reciter.moshafId) return [];
      const res = await fetch(reciter.timingsUrl ?? ayatTimingUrl(reciter.moshafId, surah));
      if (!res.ok) return [];
      const decoded: unknown = await res.json();
      rows = reciter.timingsUrl
        ? parseQalunSurahTimings(decoded, surah)
        : parseMp3QuranTimings(decoded);
    }
    // L'entrée 0 est une introduction, jamais le verset 1. Un tableau
    // incomplet ou d'une autre lecture ne doit pas décaler les numéros Hafs.
    const timings = correctTimings(rows);
    if (
      timings.length !== ayahCount ||
      timings.some((timing, index) => timing.ayah !== index + 1)
    ) return [];
    cache.set(key, timings);
    return timings;
  } catch {
    return [];
  }
}

export function clearAyahTimingCache() {
  cache.clear();
}
