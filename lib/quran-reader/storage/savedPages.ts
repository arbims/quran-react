import AsyncStorage from '@react-native-async-storage/async-storage';

export const SAVED_PAGES_KEY = 'saved_pages_v1';
export const DEFAULT_SAVE_NAME = 'للحفظ';

export type SavedPage = {
  id: string;
  page: number;
  name: string;
  createdAtMs: number;
};

function sameName(a: string, b: string) {
  return a.trim() === b.trim() && a.trim().length > 0;
}

export async function loadSavedPages(): Promise<SavedPage[]> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_PAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        typeof p.page === 'number' &&
        typeof p.name === 'string'
    );
  } catch {
    return [];
  }
}

async function persist(pages: SavedPage[]) {
  await AsyncStorage.setItem(SAVED_PAGES_KEY, JSON.stringify(pages));
}

/**
 * Même nom (ex. « ورد اليوم ») → écrase l’entrée existante
 * et met à jour le n° de page — comme quran_app.
 */
export async function upsertSavedPage(
  page: number,
  name: string
): Promise<{ pages: SavedPage[]; replaced: boolean; page: SavedPage }> {
  const pages = await loadSavedPages();
  const resolvedName = name.trim() || DEFAULT_SAVE_NAME;
  const existingIdx = pages.findIndex((p) => sameName(p.name, resolvedName));

  if (existingIdx >= 0) {
    const previous = pages[existingIdx];
    const updated: SavedPage = {
      ...previous,
      page,
      name: resolvedName,
      createdAtMs: Date.now(),
    };
    const next = [updated, ...pages.filter((_, i) => i !== existingIdx)];
    await persist(next);
    return { pages: next, replaced: true, page: updated };
  }

  const entry: SavedPage = {
    id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    page,
    name: resolvedName,
    createdAtMs: Date.now(),
  };
  const next = [entry, ...pages];
  await persist(next);
  return { pages: next, replaced: false, page: entry };
}

export async function updateSavedPage(
  id: string,
  name: string,
  page: number
): Promise<SavedPage[]> {
  const pages = await loadSavedPages();
  const resolvedName = name.trim();
  const current = pages.find((p) => p.id === id);
  if (!current) return pages;

  // Renommer vers un nom déjà pris → fusionne en écrasant l’autre entrée.
  if (resolvedName) {
    const conflict = pages.find((p) => p.id !== id && sameName(p.name, resolvedName));
    if (conflict) {
      const merged: SavedPage = {
        ...conflict,
        page,
        name: resolvedName,
        createdAtMs: Date.now(),
      };
      const next = [merged, ...pages.filter((p) => p.id !== id && p.id !== conflict.id)];
      await persist(next);
      return next;
    }
  }

  const next = pages.map((p) =>
    p.id === id
      ? { ...p, name: resolvedName || p.name, page }
      : p
  );
  await persist(next);
  return next;
}

export async function removeSavedPages(ids: Iterable<string>): Promise<SavedPage[]> {
  const idSet = new Set(ids);
  const pages = (await loadSavedPages()).filter((p) => !idSet.has(p.id));
  await persist(pages);
  return pages;
}

export function isPageBookmarked(pages: SavedPage[], page: number): boolean {
  return pages.some((p) => p.page === page);
}
