import { normalizeArabicForSearch } from '../search/arabicNormalize';
import type { MushafWord, MushafWordLayout } from '../word-data/types';
import type { HifzWordStatus } from './hifzTypes';

export type HifzTrackWord = {
  word: MushafWord;
  normalized: string;
  status: HifzWordStatus;
  isBasmala: boolean;
  isAyahEnd: boolean;
  isTrackable: boolean;
};

/** Aligne le texte ASR sur la séquence de mots (port de hifz_word_matcher.dart). */
export class HifzWordMatcher {
  static readonly lookAhead = 8;

  words: HifzTrackWord[];
  cursor = 0;

  constructor(words: HifzTrackWord[]) {
    this.words = words.map((w) => ({ ...w }));
  }

  static fromLayout(layout: MushafWordLayout): HifzTrackWord[] {
    const out: HifzTrackWord[] = [];
    for (let i = 0; i < layout.words.length; i++) {
      const w = layout.words[i];
      const text = w.text.trim();
      const normalized = normalizeArabicForSearch(text);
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
        status: isBasmala ? 'revealed' : 'hidden',
        isBasmala,
        isAyahEnd,
        isTrackable: !isBasmala && normalized.length > 0,
      });
    }
    return out;
  }

  consumeUtterance(raw: string) {
    let remaining = compact(normalizeArabicForSearch(raw));
    if (!remaining) return;

    this.skipNonTrackable();

    while (this.cursor < this.words.length && remaining.length > 0) {
      const hit = this.bestPrefixHit(remaining);
      if (!hit) break;

      const { index, consumed } = hit;
      if (index > this.cursor) {
        for (let i = this.cursor; i < index; i++) {
          const w = this.words[i];
          if (!w.isTrackable) continue;
          if (w.status === 'hidden') w.status = 'mistake';
        }
      }

      this.words[index].status = 'revealed';
      this.cursor = index + 1;
      remaining = remaining.slice(consumed);
      this.skipNonTrackable();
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
    remaining: string
  ): { index: number; consumed: number } | null {
    const end = Math.min(this.cursor + HifzWordMatcher.lookAhead, this.words.length);
    for (let i = this.cursor; i < end; i++) {
      const w = this.words[i];
      if (!w.isTrackable) continue;
      const consumed = prefixConsume(remaining, w.normalized);
      if (consumed != null) return { index: i, consumed };
    }
    return null;
  }

  get pageComplete(): boolean {
    if (this.cursor >= this.words.length) return true;
    return this.words.every(
      (w) => !w.isTrackable || w.status !== 'hidden'
    );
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

function prefixConsume(haystack: string, needle: string): number | null {
  if (!needle || !haystack) return null;
  if (haystack.startsWith(needle)) return needle.length;
  if (needle.length < 2) return null;

  if (
    haystack.length > needle.length + 1 &&
    haystack.slice(1).startsWith(needle)
  ) {
    return needle.length + 1;
  }

  if (needle.startsWith(haystack) && haystack.length >= 3) {
    return haystack.length;
  }

  return null;
}
