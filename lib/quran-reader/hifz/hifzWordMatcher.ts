import { normalizeArabicForSearch } from '../search/arabicNormalize';
import type { MushafWord, MushafWordLayout } from '../word-data/types';
import type { HifzWordStatus } from './hifzTypes';

export type HifzTrackWord = {
  word: MushafWord;
  normalized: string;
  softened: string;
  status: HifzWordStatus;
  isBasmala: boolean;
  isAyahEnd: boolean;
  isTrackable: boolean;
};

type ConsumeOptions = {
  /** Si false (interim), on révèle sans marquer d'erreurs. */
  markMistakes?: boolean;
};

type Snapshot = {
  cursor: number;
  statuses: HifzWordStatus[];
};

/** Aligne le texte ASR sur la séquence de mots mushaf. */
export class HifzWordMatcher {
  static readonly lookAhead = 12;

  words: HifzTrackWord[];
  cursor = 0;
  private snapshot: Snapshot | null = null;

  constructor(words: HifzTrackWord[]) {
    this.words = words.map((w) => ({ ...w }));
  }

  static fromLayout(layout: MushafWordLayout): HifzTrackWord[] {
    const out: HifzTrackWord[] = [];
    for (let i = 0; i < layout.words.length; i++) {
      const w = layout.words[i];
      const text = w.text.trim();
      const normalized = normalizeArabicForSearch(text);
      const softened = softenArabic(normalized);
      const isBasmala = w.ayah == null && normalized.length > 0;
      const next = i + 1 < layout.words.length ? layout.words[i + 1] : null;
      const isAyahEnd =
        (w.marker != null && w.marker.length >= 4) ||
        (w.ayah != null &&
          (next == null ||
            next.ayah !== w.ayah ||
            next.surah !== w.surah));
      out.push({
        word: w,
        normalized,
        softened,
        status: isBasmala ? 'revealed' : 'hidden',
        isBasmala,
        isAyahEnd,
        isTrackable: !isBasmala && normalized.length > 0,
      });
    }
    return out;
  }

  /** Prochaines expressions pour biaiser l'ASR (contextualStrings). */
  upcomingPhrases(limit = 24): string[] {
    const phrases: string[] = [];
    const trackable: string[] = [];
    for (let i = this.cursor; i < this.words.length && trackable.length < limit; i++) {
      const w = this.words[i];
      if (!w.isTrackable || w.status === 'revealed') continue;
      const raw = w.word.text.trim();
      if (!raw) continue;
      trackable.push(raw);
      phrases.push(raw);
    }
    for (let i = 0; i < trackable.length - 1 && phrases.length < limit; i++) {
      phrases.push(`${trackable[i]} ${trackable[i + 1]}`);
    }
    for (let i = 0; i < trackable.length - 2 && phrases.length < limit; i++) {
      phrases.push(`${trackable[i]} ${trackable[i + 1]} ${trackable[i + 2]}`);
    }
    return phrases.slice(0, limit);
  }

  /**
   * Interim : rejoue depuis un snapshot.
   * Marque aussi les fautes pour éviter l'impression de "blocage".
   */
  applyPartial(raw: string) {
    this.ensureSnapshot();
    this.restoreSnapshot();
    this.consumeUtterance(raw, { markMistakes: true });
  }

  /** Final : commit depuis le snapshot avec détection d'erreurs. */
  commitUtterance(raw: string) {
    this.ensureSnapshot();
    this.restoreSnapshot();
    this.consumeUtterance(raw, { markMistakes: true });
    this.snapshot = null;
  }

  consumeUtterance(raw: string, options: ConsumeOptions = {}) {
    const markMistakes = options.markMistakes !== false;
    let remaining = compact(normalizeArabicForSearch(raw));
    if (!remaining) return;

    this.skipNonTrackable();
    let guard = 0;

    while (this.cursor < this.words.length && remaining.length > 0) {
      if (++guard > this.words.length + 8) break;

      const hit = this.bestPrefixHit(remaining, markMistakes);
      if (!hit) {
        // Texte entendu mais pas le mot attendu → faute (évite le "blocage").
        if (!markMistakes) break;
        if (!this.markCurrentAsMistake()) break;
        // Consomme une portion approximative du transcript pour continuer.
        const curLen = Math.max(
          2,
          this.words[this.cursor - 1]?.normalized.length ?? 2
        );
        remaining = remaining.slice(Math.min(remaining.length, curLen));
        this.skipNonTrackable();
        continue;
      }

      const { index, consumed } = hit;
      if (index > this.cursor && markMistakes) {
        for (let i = this.cursor; i < index; i++) {
          const w = this.words[i];
          if (!w.isTrackable) continue;
          if (w.status === 'hidden') w.status = 'mistake';
        }
      }

      // Mot trouvé plus loin sans markMistakes (interim) : on s'arrête
      // pour ne pas sauter silencieusement les mots attendus.
      if (index > this.cursor && !markMistakes) break;

      this.words[index].status =
        this.words[index].status === 'mistake' ? 'mistake' : 'revealed';
      this.cursor = index + 1;
      remaining = remaining.slice(consumed);
      this.skipNonTrackable();
    }
  }

  /**
   * Préfère l'alternative qui matche le mot courant ;
   * évite celles qui "sautent" trop (ça masquait les fautes).
   */
  pickBestTranscript(alternatives: string[]): string {
    if (alternatives.length === 0) return '';
    if (alternatives.length === 1) return alternatives[0];

    this.ensureSnapshot();
    let best = alternatives[0];
    let bestScore = Number.NEGATIVE_INFINITY;
    const baseCursor = this.snapshot?.cursor ?? this.cursor;
    const expected = this.words
      .slice(baseCursor, baseCursor + 4)
      .filter((w) => w.isTrackable)
      .map((w) => w.normalized);

    for (const alt of alternatives) {
      this.restoreSnapshot();
      const beforeMistakes = this.words.filter((w) => w.status === 'mistake').length;
      this.consumeUtterance(alt, { markMistakes: false });
      const advance = this.cursor - baseCursor;
      const afterMistakes = this.words.filter((w) => w.status === 'mistake').length;
      const norm = compact(normalizeArabicForSearch(alt));
      let headBonus = 0;
      if (expected[0] && (norm.startsWith(expected[0]) || softenArabic(norm).startsWith(softenArabic(expected[0])))) {
        headBonus = 8;
      } else if (expected[0] && expected[0].length >= 3 && norm.includes(expected[0].slice(0, 3))) {
        headBonus = 3;
      }
      const score = advance * 4 + headBonus - (afterMistakes - beforeMistakes) * 2;
      if (score > bestScore) {
        bestScore = score;
        best = alt;
      }
    }
    this.restoreSnapshot();
    return best;
  }

  private markCurrentAsMistake(): boolean {
    this.skipNonTrackable();
    if (this.cursor >= this.words.length) return false;
    const w = this.words[this.cursor];
    if (!w.isTrackable) return false;
    w.status = 'mistake';
    this.cursor += 1;
    return true;
  }

  private ensureSnapshot() {
    if (this.snapshot) return;
    this.snapshot = {
      cursor: this.cursor,
      statuses: this.words.map((w) => w.status),
    };
  }

  private restoreSnapshot() {
    if (!this.snapshot) return;
    this.cursor = this.snapshot.cursor;
    for (let i = 0; i < this.words.length; i++) {
      this.words[i].status = this.snapshot.statuses[i];
    }
  }

  private skipNonTrackable() {
    while (
      this.cursor < this.words.length &&
      !this.words[this.cursor].isTrackable
    ) {
      if (this.words[this.cursor].isBasmala) {
        this.words[this.cursor].status = 'revealed';
      }
      this.cursor++;
    }
  }

  private bestPrefixHit(
    remaining: string,
    allowSkip: boolean
  ): { index: number; consumed: number } | null {
    // Exact d'abord sur la fenêtre ; fuzzy seulement sur le mot courant (+1).
    const exactEnd = Math.min(
      this.cursor + (allowSkip ? HifzWordMatcher.lookAhead : 1),
      this.words.length
    );
    for (let i = this.cursor; i < exactEnd; i++) {
      const w = this.words[i];
      if (!w.isTrackable) continue;
      const exact = prefixConsume(remaining, w.normalized);
      if (exact != null) return { index: i, consumed: exact };
    }

    const softEnd = Math.min(this.cursor + 2, this.words.length);
    for (let i = this.cursor; i < softEnd; i++) {
      const w = this.words[i];
      if (!w.isTrackable) continue;
      const fuzzy = fuzzyPrefixConsume(remaining, w.normalized, w.softened);
      if (fuzzy != null) return { index: i, consumed: fuzzy };
    }
    return null;
  }

  get pageComplete(): boolean {
    if (this.cursor >= this.words.length) return true;
    return this.words.every((w) => !w.isTrackable || w.status !== 'hidden');
  }

  get hiddenIds(): Set<string> {
    const ids = new Set<string>();
    for (const w of this.words) {
      if (w.status === 'hidden' && w.isTrackable) ids.add(w.word.id);
    }
    return ids;
  }

  get mistakeIds(): Set<string> {
    const ids = new Set<string>();
    for (const w of this.words) {
      if (w.status === 'mistake') ids.add(w.word.id);
    }
    return ids;
  }

  get ayahEndIds(): Set<string> {
    const ids = new Set<string>();
    for (const w of this.words) {
      if (w.isAyahEnd) ids.add(w.word.id);
    }
    return ids;
  }
}

function compact(s: string): string {
  return s.replace(/\s+/g, '');
}

/** Regroupe les confusions ASR arabes fréquentes. */
function softenArabic(s: string): string {
  let out = '';
  for (const ch of s) {
    switch (ch) {
      case 'ث':
      case 'س':
      case 'ص':
        out += 'س';
        break;
      case 'ت':
      case 'ط':
        out += 'ت';
        break;
      case 'ذ':
      case 'ز':
      case 'ظ':
      case 'ض':
        out += 'ز';
        break;
      case 'د':
        out += 'د';
        break;
      case 'ح':
      case 'ه':
      case 'خ':
        out += 'ه';
        break;
      case 'ق':
      case 'ك':
        out += 'ك';
        break;
      case 'ء':
      case 'ئ':
      case 'ؤ':
      case 'ا':
        out += 'ا';
        break;
      default:
        out += ch;
    }
  }
  return out;
}

function prefixConsume(haystack: string, needle: string): number | null {
  if (!needle || !haystack) return null;
  if (haystack.startsWith(needle)) return needle.length;

  // Lettre parasite en tête (souvent article / bruit ASR)
  if (
    needle.length >= 2 &&
    haystack.length > needle.length &&
    haystack.slice(1).startsWith(needle)
  ) {
    return needle.length + 1;
  }

  // Mot encore en cours de dictée
  if (needle.startsWith(haystack) && haystack.length >= 2) {
    return haystack.length;
  }

  return null;
}

function fuzzyPrefixConsume(
  haystack: string,
  needle: string,
  softNeedle: string
): number | null {
  if (!needle || !haystack) return null;
  const softHay = softenArabic(haystack);

  if (softHay.startsWith(softNeedle)) return needle.length;

  if (
    softNeedle.length >= 2 &&
    softHay.length > softNeedle.length &&
    softHay.slice(1).startsWith(softNeedle)
  ) {
    return needle.length + 1;
  }

  // Distance d'édition ≤ 1 pour les mots assez longs
  if (needle.length >= 4) {
    const window = haystack.slice(0, needle.length + 1);
    if (window.length >= needle.length - 1) {
      const dist = levenshteinAtMost(window.slice(0, needle.length), needle, 1);
      if (dist != null && dist <= 1) return Math.min(window.length, needle.length);

      const softWindow = softHay.slice(0, softNeedle.length);
      const softDist = levenshteinAtMost(softWindow, softNeedle, 1);
      if (softDist != null && softDist <= 1) return Math.min(haystack.length, needle.length);
    }
  }

  // Préfixe partiel solide (≥ 70 %)
  if (needle.length >= 4) {
    const minKeep = Math.ceil(needle.length * 0.7);
    for (let len = needle.length - 1; len >= minKeep; len--) {
      if (haystack.startsWith(needle.slice(0, len))) return len;
      if (softHay.startsWith(softNeedle.slice(0, len))) return len;
    }
  }

  return null;
}

function levenshteinAtMost(a: string, b: string, max: number): number | null {
  if (Math.abs(a.length - b.length) > max) return null;
  const m = a.length;
  const n = b.length;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return null;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n] <= max ? prev[n] : null;
}
