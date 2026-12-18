import type { AyahTiming } from './ayahTimingRepository';

/**
 * Lecture continue d'un MP3 sourate, comme le moteur de
 * com.dhibi.mushaf.qaloon.tunisian (advance + correction + exact seek).
 *
 * Le verset affiché est celui qui contient la position. On n'incrémente
 * pas d'un cran à chaque tick : un saut de position aberrant est ignoré,
 * sinon le lecteur enchaîne les versets et change de sourate trop tôt.
 */

const POSITION_SLACK_MS = 800;
const BACKWARD_GLITCH_MS = 400;
const SEEK_LAND_MS = 900;

export type PlaybackWindow = {
  start: number;
  end: number;
};

function switchAt(timing: AyahTiming, next?: AyahTiming): number {
  // `end` est la fin du verset courant, pas le début du suivant :
  // les fichiers MP3Quran peuvent laisser un silence entre les deux.
  return next ? Math.min(timing.advanceAt ?? next.start, next.start) : timing.end;
}

/** Rend les segments monotones. `advance` ne dépasse jamais le verset suivant. */
export function correctTimings(timings: AyahTiming[]): AyahTiming[] {
  const sorted = timings
    .filter(
      (t) =>
        Number.isInteger(t.ayah) && t.ayah >= 1 &&
        Number.isFinite(t.start) &&
        t.start >= 0 &&
        Number.isFinite(t.end) &&
        t.end > t.start
    )
    .slice()
    .sort((a, b) => a.ayah - b.ayah || a.start - b.start);

  const out: AyahTiming[] = [];
  for (const t of sorted) {
    if (out.length > 0 && out[out.length - 1].ayah === t.ayah) continue;
    let advance = t.advanceAt;
    if (
      advance == null ||
      !Number.isFinite(advance) ||
      advance <= t.start ||
      advance > t.end
    ) {
      advance = undefined;
    }
    out.push({
      ayah: t.ayah,
      start: Math.trunc(t.start),
      end: Math.trunc(t.end),
      advanceAt: advance == null ? undefined : Math.trunc(advance),
    });
  }

  for (let i = 0; i < out.length; i++) {
    const timing = out[i];
    const next = out[i + 1];
    if (next && next.start <= timing.start) return [];
  }
  return out;
}

export function windowForAyah(
  timings: AyahTiming[],
  ayah: number,
  durationMs: number
): PlaybackWindow | null {
  const index = timings.findIndex((t) => t.ayah === ayah);
  if (index < 0) return null;
  const timing = timings[index];
  const next = timings[index + 1];
  const end = next
    ? Math.min(timing.end, next.start)
    : durationMs > timing.start ? Math.trunc(durationMs) : timing.end;
  return { start: timing.start, end };
}

/** Verset qui correspond à `pos`. `null` s'il n'y a aucun minutage. */
export function ayahForPosition(
  timings: AyahTiming[],
  pos: number
): number | null {
  if (timings.length === 0) return null;
  for (let i = 0; i + 1 < timings.length; i++) {
    if (pos < switchAt(timings[i], timings[i + 1])) return timings[i].ayah;
  }
  return timings[timings.length - 1].ayah;
}

export type FollowInput = {
  pos: number;
  now: number;
  lastPos: number;
  lastAt: number;
  speed: number;
  timings: AyahTiming[];
  ayah: number;
  ayahCount: number;
  /** Durée MP3 connue (0 si encore inconnue en streaming). */
  durationMs?: number;
  repeat: boolean;
  /** Borne inclusive d'un passage, même si un tick a sauté son début. */
  stopAtAyah?: number;
  pendingSeek: number | null;
};

export type FollowResult = {
  kind: 'none' | 'ignore' | 'repeat' | 'move' | 'complete';
  ayah: number;
  seekTo: number | null;
  lastPos: number;
  lastAt: number;
  pendingSeek: number | null;
};

export function followPlayback(input: FollowInput): FollowResult {
  const keep: FollowResult = {
    kind: 'ignore',
    ayah: input.ayah,
    seekTo: null,
    lastPos: input.lastPos,
    lastAt: input.lastAt,
    pendingSeek: input.pendingSeek,
  };

  if (input.lastAt <= 0) {
    return { ...keep, kind: 'none', lastPos: input.pos, lastAt: input.now };
  }

  if (input.pendingSeek != null) {
    if (Math.abs(input.pos - input.pendingSeek) <= SEEK_LAND_MS) {
      return {
        ...keep,
        kind: 'none',
        lastPos: input.pos,
        lastAt: input.now,
        pendingSeek: null,
      };
    }
    return keep;
  }

  const elapsed = Math.max(0, input.now - input.lastAt);
  const backward = input.lastPos - input.pos;
  const forward = input.pos - input.lastPos;
  const maxForward = elapsed * Math.max(input.speed, 0.75) + POSITION_SLACK_MS;
  if (backward > BACKWARD_GLITCH_MS || forward > maxForward) {
    return keep;
  }

  const accepted: FollowResult = {
    ...keep,
    kind: 'none',
    lastPos: input.pos,
    lastAt: input.now,
    pendingSeek: null,
  };

  if (input.timings.length === 0) return accepted;

  const window = windowForAyah(input.timings, input.ayah, input.durationMs ?? 0);
  if (window) {
    if (input.pos >= window.end && input.repeat) {
      return { ...accepted, kind: 'repeat', seekTo: window.start, pendingSeek: window.start };
    }
  }

  const stop = input.stopAtAyah;
  if (stop != null) {
    const stopWindow = windowForAyah(input.timings, stop, input.durationMs ?? 0);
    if (stopWindow && input.pos >= stopWindow.end) {
      return { ...accepted, kind: 'complete', ayah: stop };
    }
  }
  if (input.ayah === input.ayahCount && input.durationMs && input.pos >= input.durationMs) {
    return { ...accepted, kind: 'complete' };
  }
  const resolved = ayahForPosition(input.timings, input.pos);
  // En lecture continue, le MP3 défile déjà à sa position réelle : aucun seek.
  return resolved != null && resolved > input.ayah
    ? { ...accepted, kind: 'move', ayah: resolved }
    : accepted;
}
