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

/**
 * Aligne la récitation sur les mots du mushaf, comme مساعد الحفظ
 * de l'application tunisienne :
 * - un mot reste masqué tant qu'il n'est pas reconnu en entier ;
 * - un bruit ou un fragment non placé n'avance pas et n'est pas une erreur ;
 * - si la lecture reprend plus loin, les mots omis sont soulignés.
 */
export class HifzWordMatcher {
  /** Mots suivants inspectés pour détecter une omission réelle. */
  static readonly lookAhead = 8;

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
   * Interim : révèle seulement les mots déjà stables.
   * Aucune erreur, aucun saut — l'énoncé n'est pas encore fixé.
   */
  applyPartial(raw: string) {
    this.ensureSnapshot();
    this.restoreSnapshot();
    this.consumeUtterance(raw, { markMistakes: false });
  }

  /** Final : commit depuis le snapshot, avec les omissions réelles. */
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
      if (++guard > remaining.length + this.words.length) break;

      const here = this.matchWord(remaining, this.cursor);
      if (here) {
        this.reveal(this.cursor);
        this.cursor = this.cursor + 1;
        remaining = remaining.slice(here);
        this.skipNonTrackable();
        continue;
      }

      // En cours de dictée du mot attendu : on attend la suite.
      const current = this.words[this.cursor];
      if (
        current?.isTrackable &&
        current.normalized.length > remaining.length &&
        (current.normalized.startsWith(remaining) ||
          current.softened.startsWith(softenArabic(remaining)))
      ) {
        break;
      }

      if (!markMistakes) break;

      const ahead = this.matchAhead(remaining);
      if (ahead) {
        for (let i = this.cursor; i < ahead.index; i++) {
          const w = this.words[i];
          if (w.isTrackable && w.status === 'hidden') w.status = 'mistake';
        }
        this.reveal(ahead.index);
        this.cursor = ahead.index + 1;
        remaining = remaining.slice(ahead.consumed);
        this.skipNonTrackable();
        continue;
      }

      // Fragment non placé (bruit, reprise du texte déjà lu) : on le jette.
      remaining = remaining.slice(1);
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

  private reveal(index: number) {
    const word = this.words[index];
    if (!word) return;
    if (word.status !== 'mistake') word.status = 'revealed';
  }

  /** Mot attendu plus loin, seulement s'il est reconnu en entier. */
  private matchAhead(
    remaining: string
  ): { index: number; consumed: number } | null {
    const end = Math.min(this.cursor + HifzWordMatcher.lookAhead, this.words.length);
    for (let i = this.cursor + 1; i < end; i++) {
      const word = this.words[i];
      if (!word.isTrackable || word.normalized.length < 3) continue;
      const consumed = this.matchWord(remaining, i);
      if (consumed != null) return { index: i, consumed };
    }
    return null;
  }

  /**
   * Longueur consommée si [remaining] commence par le mot à [index].
   * Le mot doit être entier : un préfixe ne le révèle pas.
   */
  private matchWord(remaining: string, index: number): number | null {
    const word = this.words[index];
    if (!word?.isTrackable || !remaining) return null;
    const exact = fullWordConsume(remaining, word.normalized);
    if (exact != null) return exact;
    return fullWordConsume(softenArabic(remaining), word.softened);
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

/** Mot entier au début du flux, ou avec une lettre parasite devant. */
function fullWordConsume(haystack: string, needle: string): number | null {
  if (!needle || !haystack) return null;
  if (haystack.startsWith(needle)) return needle.length;

  if (
    needle.length >= 3 &&
    haystack.length > needle.length &&
    haystack.slice(1).startsWith(needle)
  ) {
    return needle.length + 1;
  }

  if (needle.length >= 4 && haystack.length >= needle.length) {
    const window = haystack.slice(0, needle.length);
    const dist = levenshteinAtMost(window, needle, 1);
    if (dist != null && dist <= 1) return needle.length;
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
