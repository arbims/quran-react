import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { gunzipSync, strFromU8 } from 'fflate';

import { FIRST_PAGE, LAST_PAGE } from '../constants';
import type { MushafWord, MushafWordLayout } from './types';
import { getWordLayoutGzModule } from './wordLayoutAssets';

const cache = new Map<number, MushafWordLayout>();
const MAX_CACHE = 8;

function resolveFilePage(page: number): number {
  if (page < FIRST_PAGE) return FIRST_PAGE;
  if (page > LAST_PAGE) return LAST_PAGE;
  return page;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function parseLayout(json: Record<string, unknown>): MushafWordLayout {
  const wordsRaw = (json.words as Record<string, unknown>[] | undefined) ?? [];
  const words: MushafWord[] = wordsRaw.map((w) => {
    const partsRaw = (w.parts as unknown[] | undefined) ?? [];
    const markerRaw = w.marker as number[] | undefined;
    return {
      id: String(w.id),
      text: typeof w.text === 'string' ? w.text : '',
      line: typeof w.line === 'number' ? w.line : 0,
      rect: (w.rect as number[]) ?? [],
      parts: partsRaw.map((p) => (p as number[]) ?? []),
      surah: typeof w.surah === 'number' ? w.surah : null,
      ayah: typeof w.ayah === 'number' ? w.ayah : null,
      marker: markerRaw && markerRaw.length >= 4 ? markerRaw : null,
    };
  });
  return {
    page: json.page as number,
    width: json.width as number,
    height: json.height as number,
    words,
  };
}

function remember(page: number, layout: MushafWordLayout) {
  if (cache.size >= MAX_CACHE) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(page, layout);
}

export async function loadPageLayout(filePage: number): Promise<MushafWordLayout | null> {
  const page = resolveFilePage(filePage);
  const cached = cache.get(page);
  if (cached) return cached;

  const moduleId = getWordLayoutGzModule(page);
  if (moduleId == null) return null;

  try {
    const asset = Asset.fromModule(moduleId);
    await asset.downloadAsync();
    const uri = asset.localUri ?? asset.uri;
    if (!uri) return null;

    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const compressed = base64ToUint8Array(base64);
    const jsonText = strFromU8(gunzipSync(compressed));
    const layout = parseLayout(JSON.parse(jsonText) as Record<string, unknown>);
    remember(page, layout);
    return layout;
  } catch (error) {
    console.warn(`word layout load failed for page ${page}`, error);
    return null;
  }
}

export function resolveHighlightWordIds(opts: {
  layout: MushafWordLayout;
  requestedIds: string[];
  surah?: number;
  ayah?: number;
}): Set<string> {
  const { layout, requestedIds, surah, ayah } = opts;
  const idSet = new Set(layout.words.map((w) => w.id));
  const onPage = new Set(requestedIds.filter((id) => idSet.has(id)));
  if (onPage.size > 0) return onPage;
  if (surah == null || ayah == null) return new Set();
  return new Set(
    layout.words.filter((w) => w.surah === surah && w.ayah === ayah).map((w) => w.id)
  );
}
