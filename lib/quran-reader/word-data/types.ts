export type MushafWord = {
  id: string;
  text: string;
  line: number;
  rect: number[];
  parts: number[][];
  surah?: number | null;
  ayah?: number | null;
  marker?: number[] | null;
};

export type MushafWordLayout = {
  page: number;
  width: number;
  height: number;
  words: MushafWord[];
};
