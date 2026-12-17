import { ayatTimingUrl, type Reciter } from '../reciters';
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

function cacheKey(reciter: Reciter, surah: number): string {
  if (reciter.timingsUrl) return `qalun:${reciter.id}:${surah}`;
  return `mp3:${reciter.moshafId}:${surah}`;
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
      typeof ayah !== 'number' ||
      typeof start !== 'number' ||
      typeof end !== 'number'
    ) {
      continue;
    }
    timings.push({
      ayah: Math.trunc(ayah),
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

/** Timings verset — mp3quran ou JSON qalun.app. */
export async function loadAyahTimings(
  reciter: Reciter,
  surah: number
): Promise<AyahTiming[]> {
  const key = cacheKey(reciter, surah);
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    if (reciter.timingsUrl) {
      const res = await fetch(reciter.timingsUrl);
      if (!res.ok) {
        cache.set(key, []);
        return [];
      }
      const decoded: unknown = await res.json();
      const timings = correctTimings(parseQalunSurahTimings(decoded, surah));
      cache.set(key, timings);
      return timings;
    }

    if (!reciter.moshafId) {
      cache.set(key, []);
      return [];
    }

    const res = await fetch(ayatTimingUrl(reciter.moshafId, surah));
    if (!res.ok) {
      cache.set(key, []);
      return [];
    }
    const decoded: unknown = await res.json();
    const timings = correctTimings(parseMp3QuranTimings(decoded));
    cache.set(key, timings);
    return timings;
  } catch {
    cache.set(key, []);
    return [];
  }
}

export function clearAyahTimingCache() {
  cache.clear();
}

export function advanceMsFor(timing: AyahTiming | undefined, fallbackEnd: number): number {
  if (!timing) return fallbackEnd;
  return timing.advanceAt ?? timing.end;
}
