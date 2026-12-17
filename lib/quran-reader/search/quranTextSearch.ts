import { FIRST_PAGE, LAST_PAGE } from '../constants';
import { collapseSearchSpaces, normalizeArabicForSearch } from './arabicNormalize';
import type { AyahSearchHit } from './types';

type RawAyah = {
  page: number;
  sourceId?: string;
  surah: number;
  sourceAyah: number;
  searchText?: string;
  text?: string;
  wordIds?: string[];
};

type IndexedAyah = { hit: AyahSearchHit; normalized: string };

let entries: AyahSearchHit[] | null = null;
let indexed: IndexedAyah[] | null = null;
let loading: Promise<void> | null = null;

function resolveFilePage(page: number): number {
  if (page < FIRST_PAGE) return FIRST_PAGE;
  if (page > LAST_PAGE) return LAST_PAGE;
  return page;
}

function mapHit(raw: RawAyah): AyahSearchHit {
  return {
    page: raw.page,
    sourceId: raw.sourceId ?? '',
    surah: raw.surah,
    sourceAyah: raw.sourceAyah,
    searchText: raw.searchText ?? '',
    displayText: raw.text ?? raw.searchText ?? '',
    wordIds: raw.wordIds ?? [],
  };
}

export async function ensureSearchIndexLoaded(): Promise<void> {
  if (entries) return;
  if (loading) return loading;
  loading = (async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const raw = require('@/assets/search/ayah_search.json') as RawAyah[];
    entries = raw.map(mapHit);
    indexed = entries.map((hit) => ({
      hit,
      normalized: normalizeArabicForSearch(hit.searchText),
    }));
  })();
  try {
    await loading;
  } finally {
    loading = null;
  }
}

export function resolveSearchHit(hit: AyahSearchHit): AyahSearchHit {
  const page = resolveFilePage(hit.page);
  if (page === hit.page) return hit;
  return { ...hit, page };
}

export async function searchAyahs(query: string, limit = 50): Promise<AyahSearchHit[]> {
  await ensureSearchIndexLoaded();
  const list = entries!;
  const idx = indexed!;
  const trimmed = query.trim();
  if (!trimmed) return list.slice(0, limit);

  const refMatch = /^(\d{1,3})\s*:\s*(\d{1,3})$/.exec(trimmed);
  if (refMatch) {
    const id = `${Number(refMatch[1])}:${Number(refMatch[2])}`;
    return list.filter((e) => e.sourceId === id).slice(0, limit);
  }

  const q = collapseSearchSpaces(normalizeArabicForSearch(trimmed));
  if (!q) return [];

  const results: AyahSearchHit[] = [];
  for (const row of idx) {
    if (row.normalized.includes(q)) {
      results.push(row.hit);
      if (results.length >= limit) break;
    }
  }
  return results;
}
