import type { AyahTiming } from './ayahTimingRepository';

/**
 * Lecture continue d'un MP3 sourate, comme le moteur de
 * com.dhibi.mushaf.qaloon.tunisian (advance + correction + exact seek).
 *
 * Le verset affiché est celui qui contient la position. On n'incrémente
 * pas d'un cran à chaque tick : un saut de position aberrant est ignoré,
 * sinon le lecteur enchaîne les versets et change de sourate trop tôt.
 */

export const BASMALA_GAP_MS = 500;
const POSITION_SLACK_MS = 800;
const BACKWARD_GLITCH_MS = 400;
const SEEK_LAND_MS = 900;
const OVERSHOOT_MIN_MS = 280;
const OVERSHOOT_MAX_MS = 1500;
const COMPLETE_EPS_MS = 40;

export type PlaybackWindow = {
  start: number;
  end: number;
  advanceAt: number;
};

/** Sourate 1 : la basmala EST le verset 1. Sourate 9 : pas de basmala. */
export function surahHasLeadingBasmala(surah: number): boolean {
  return surah !== 1 && surah !== 9;
}

function switchAt(timing: AyahTiming): number {
  return timing.advanceAt ?? timing.end;
}

/** Rend les segments monotones. `advance` ne dépasse jamais le verset suivant. */
export function correctTimings(timings: AyahTiming[]): AyahTiming[] {
  const sorted = timings
    .filter(
      (t) =>
        t.ayah >= 1 &&
        Number.isFinite(t.start) &&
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
      advance = t.end;
    }
    out.push({
      ayah: t.ayah,
      start: Math.trunc(t.start),
      end: Math.trunc(t.end),
      advanceAt: Math.trunc(advance),
    });
  }

  for (let i = 0; i < out.length; i++) {
    const timing = out[i];
    const next = out[i + 1];
    if (next && timing.advanceAt! > next.start) {
      timing.advanceAt = next.start;
    }
    if (timing.advanceAt! <= timing.start) {
      const cap = next ? Math.min(timing.end, next.start) : timing.end;
      timing.advanceAt = cap > timing.start ? cap : timing.end;
    }
  }
  return out;
}

/**
 * TimingFix (com.dhibi.mushaf.qaloon.tunisian) : le `end` du dernier verset
 * est souvent avant la fin réelle du MP3 (0,4–2,5 s). On l'aligne sur la
 * durée du fichier pour ne pas couper la dernière ayah — bug intermittent
 * selon les sourates / récitateurs.
 */
export function applyTimingFix(
  timings: AyahTiming[],
  durationMs: number
): AyahTiming[] {
  if (timings.length === 0 || !(durationMs > 0)) return timings;
  const last = timings[timings.length - 1];
  if (durationMs <= last.end + 20) return timings;
  const fixedEnd = Math.trunc(durationMs);
  return timings.map((t, i) =>
    i === timings.length - 1
      ? { ...t, end: fixedEnd, advanceAt: fixedEnd }
      : t
  );
}

export function windowForAyah(
  timings: AyahTiming[],
  surah: number,
  ayah: number,
  durationMs: number
): PlaybackWindow {
  const exact = timings.find((t) => t.ayah === ayah);
  if (exact) {
    const includeBasmala =
      ayah === 1 &&
      surahHasLeadingBasmala(surah) &&
      exact.start > BASMALA_GAP_MS;
    const isLast =
      timings.length > 0 && timings[timings.length - 1].ayah === ayah;
    // Dernier verset : étendre jusqu'à la durée MP3 si TimingFix pas encore appliqué.
    const end =
      isLast && durationMs > exact.end ? Math.trunc(durationMs) : exact.end;
    return {
      start: includeBasmala ? 0 : exact.start,
      end,
      advanceAt: isLast ? end : switchAt(exact),
    };
  }

  const next = timings.find((t) => t.ayah > ayah);
  const prev = [...timings].reverse().find((t) => t.ayah < ayah);
  const start = prev
    ? prev.end
    : ayah === 1 && surahHasLeadingBasmala(surah)
      ? 0
      : 0;
  const end = next
    ? next.start
    : durationMs > start
      ? durationMs
      : start;
  return {
    start,
    end,
    advanceAt: end > start ? end : start,
  };
}

/** Verset qui correspond à `pos`. `null` s'il n'y a aucun minutage. */
export function ayahForPosition(
  timings: AyahTiming[],
  pos: number
): number | null {
  if (timings.length === 0) return null;
  const first = timings[0];
  if (pos < switchAt(first)) {
    if (pos < first.start && first.ayah > 1) return 1;
    return first.ayah;
  }

  let current = first.ayah;
  for (let i = 0; i < timings.length; i++) {
    if (pos >= switchAt(timings[i])) {
      const nxt = timings[i + 1];
      current = nxt ? nxt.ayah : timings[i].ayah;
    } else {
      break;
    }
  }
  return current;
}

/**
 * Recale seulement si on a un peu dépassé le début du verset suivant.
 * Un wasl (position encore avant ce début) ne provoque pas de seek.
 * Un saut de plusieurs versets non plus : l'audio est déjà là.
 */
export function seekTargetForAdvance(
  timings: AyahTiming[],
  fromAyah: number,
  toAyah: number,
  pos: number
): number | null {
  if (toAyah !== fromAyah + 1) return null;
  const target = timings.find((t) => t.ayah === toAyah);
  if (!target) return null;
  const overshoot = pos - target.start;
  if (overshoot > OVERSHOOT_MIN_MS && overshoot < OVERSHOOT_MAX_MS) {
    return target.start;
  }
  return null;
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

  const resolved = ayahForPosition(input.timings, input.pos);
  if (resolved == null || resolved === input.ayah) {
    const current = input.timings.find((t) => t.ayah === input.ayah);
    const last = input.timings[input.timings.length - 1];
    if (
      current &&
      last &&
      current.ayah === last.ayah &&
      input.pos >= current.end - COMPLETE_EPS_MS
    ) {
      // Timings incomplets : avancer vers le verset manquant.
      if (input.ayah < input.ayahCount) {
        return { ...accepted, kind: 'move', ayah: input.ayah + 1 };
      }
      // Dernier verset : si la durée MP3 est connue et que TimingFix n'a pas
      // encore étendu `end`, ne pas couper — attendre TimingFix / didJustFinish.
      const duration = input.durationMs ?? 0;
      if (duration > 0 && current.end < duration - 100) {
        return accepted;
      }
      return { ...accepted, kind: 'complete' };
    }
    return accepted;
  }

  if (resolved < input.ayah) return accepted;

  if (input.repeat) {
    const current = input.timings.find((t) => t.ayah === input.ayah);
    const seekTo = current?.start ?? 0;
    return { ...accepted, kind: 'repeat', seekTo, pendingSeek: seekTo };
  }

  const seekTo = seekTargetForAdvance(
    input.timings,
    input.ayah,
    resolved,
    input.pos
  );
  return {
    ...accepted,
    kind: 'move',
    ayah: resolved,
    seekTo,
    pendingSeek: seekTo,
  };
}
