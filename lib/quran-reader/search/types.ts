export type AyahSearchHit = {
  page: number;
  sourceId: string;
  surah: number;
  sourceAyah: number;
  searchText: string;
  displayText: string;
  wordIds: string[];
};

export type SearchHighlight = {
  wordIds: string[];
  surah?: number;
  ayah?: number;
};
