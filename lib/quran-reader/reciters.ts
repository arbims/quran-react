/** Récitateurs رواية قالون — mp3quran + qurrā tunisiens (audio.qalun.app). */
export type Reciter = {
  id: string;
  name: string;
  nameAr: string;
  server: string;
  /** ID moshaf mp3quran ; 0 = timings via `timingsUrl` (format qalun). */
  moshafId: number;
  /** URL JSON timings sourate (format `{ surahs: { "1": [[start,end,advance?], ...] } }`). */
  timingsUrl?: string;
  country?: string;
};

export const DEFAULT_RECITER_ID = 'dokali';

const QALUN_AUDIO_BASE = 'https://audio.qalun.app/';

export const RECITERS: Reciter[] = [
  {
    id: 'dokali',
    name: 'Al-Dokali Muhammad Al-Alim',
    nameAr: 'الدوكالي محمد العالم',
    server: 'https://cdn.mp3quran.net/audio/dokali-alim/r1/',
    moshafId: 208,
  },
  {
    id: 'husary_qaloon',
    name: 'Mahmoud Khalil Al-Husary',
    nameAr: 'محمود خليل الحصري',
    server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r5/',
    moshafId: 270,
  },
  {
    id: 'hudhaifi_qaloon',
    name: 'Ali Abdur-Rahman Al-Hudhaifi',
    nameAr: 'علي بن عبدالرحمن الحذيفي',
    server: 'https://cdn.mp3quran.net/audio/ali-hudhaifi/r2/',
    moshafId: 75,
  },
  // —— قراء تونسيون (même liste que com.dhibi.mushaf.qaloon.tunisian) ——
  {
    id: 'tunisie_ali-al-barrak',
    name: 'Ali Al-Barrak',
    nameAr: 'علي البراق',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_ali-al-barrak/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_ali-al-barrak.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_ayoub-rakbaoui',
    name: 'Ayoub Rakbaoui',
    nameAr: 'أيوب الركباوي',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_ayoub-rakbaoui/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_ayoub-rakbaoui.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_bilel-ben-mahmoud',
    name: 'Bilel Ben Mahmoud',
    nameAr: 'بلال بن محمود',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_bilel-ben-mahmoud/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_bilel-ben-mahmoud.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_mohamed-latrech',
    name: 'Mohamed Latrech',
    nameAr: 'محمد الأطرش',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_mohamed-latrech/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_mohamed-latrech.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_mounir-almoudhafer',
    name: 'Mounir Al-Moudhafer',
    nameAr: 'منير المظفر',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_mounir-almoudhafer/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_mounir-almoudhafer.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_othman-alandari',
    name: 'Othman Al-Andari',
    nameAr: 'عثمان الأنداري',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_othman-alandari/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_othman-alandari.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_arbi-kthiri',
    name: 'Al-Arbi Al-Kthiri',
    nameAr: 'العربي الكثيري',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_arbi-kthiri/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_arbi-kthiri.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_jawhar-el-gardelli',
    name: 'Jawhar El-Gardelli',
    nameAr: 'جوهر القردلي',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_jawhar-el-gardelli/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_jawhar-el-gardelli.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_abdul-rahman-al-nawy',
    name: 'Abdul Rahman Al-Nawy',
    nameAr: 'عبدالرحمن الناوي',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_abdul-rahman-al-nawy/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_abdul-rahman-al-nawy.json`,
    country: 'TN',
  },
  {
    id: 'tunisie_hedi-fakhfakh',
    name: 'Hedi Fakhfakh',
    nameAr: 'الهادي الفخفاخ',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_hedi-fakhfakh/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_hedi-fakhfakh.json`,
    country: 'TN',
  },
  {
    id: 'libye_abdel-hamid-al-qariou',
    name: 'Abdel Hamid Al-Qariou',
    nameAr: 'عبد الحميد القريو',
    server: `${QALUN_AUDIO_BASE}audio/libye_abdel-hamid-al-qariou/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/libye_abdel-hamid-al-qariou.json`,
    country: 'LY',
  },
  {
    id: 'tunisie_eissa-al-hajlawi',
    name: 'Eissa Al-Hajlawi',
    nameAr: 'عيسى الحجلاوي',
    server: `${QALUN_AUDIO_BASE}audio/tunisie_eissa-al-hajlawi/`,
    moshafId: 0,
    timingsUrl: `${QALUN_AUDIO_BASE}timings/tunisie_eissa-al-hajlawi.json`,
    country: 'TN',
  },
];

export function getReciter(id: string = DEFAULT_RECITER_ID): Reciter {
  return RECITERS.find((r) => r.id === id) ?? RECITERS[0];
}

export function qaloonSurahUrl(server: string, surah: number): string {
  const s = surah.toString().padStart(3, '0');
  return `${server}${s}.mp3`;
}

/** Timings verset (ms) — API mp3quran. */
export function ayatTimingUrl(moshafId: number, surah: number): string {
  return `https://mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${moshafId}`;
}

export const RECITER_ID_KEY = 'quran_reciter_id';
export const AUDIO_PAGE_MODE_KEY = 'quran_audio_page_mode';
