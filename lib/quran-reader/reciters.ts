/** Récitateurs رواية حفص عن عاصم — audio et timings mp3quran. */
export type Reciter = {
  id: string;
  name: string;
  nameAr: string;
  server: string;
  /** ID moshaf mp3quran (timings `ayat_timing`). */
  moshafId: number;
  timingsUrl?: string;
  country?: string;
};

/** Récitateurs Hafs المجوّد avec minutages embarqués (alignés sur l'audio MP3Quran). */
export const HAFS_MUJAWWAD_RECITER: Reciter = {
  id: 'abdulbasit-mujawwad',
  name: 'Abdul Basit Abdul Samad (Mujawwad)',
  nameAr: 'عبدالباسط عبدالصمد (المجوّد)',
  server: 'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r1/',
  moshafId: 51,
};

export const HAFS_HUSARY_MUJAWWAD_RECITER: Reciter = {
  id: 'husary-mujawwad',
  name: 'Mahmoud Khalil Al-Husary (Mujawwad)',
  nameAr: 'محمود خليل الحصري (المجوّد)',
  server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r2/',
  moshafId: 119,
};

/** IDs pour lesquels `loadAyahTimings` utilise les JSON embarqués, pas l'API mp3quran. */
export const EMBEDDED_TIMING_RECITER_IDS = new Set<string>([
  HAFS_MUJAWWAD_RECITER.id,
  HAFS_HUSARY_MUJAWWAD_RECITER.id,
]);

export const DEFAULT_RECITER_ID = HAFS_MUJAWWAD_RECITER.id;

export const RECITERS: Reciter[] = [
  HAFS_MUJAWWAD_RECITER,
  HAFS_HUSARY_MUJAWWAD_RECITER,
  {
    id: 'shuraim',
    name: 'Saud Al-Shuraim',
    nameAr: 'سعود الشريم',
    server: 'https://cdn.mp3quran.net/audio/saud-shuraim/r1/',
    moshafId: 31,
  },
  {
    id: 'sudais',
    name: 'Abdulrahman Al-Sudais',
    nameAr: 'عبدالرحمن السديس',
    server: 'https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/',
    moshafId: 54,
  },
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    nameAr: 'مشاري العفاسي',
    server: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/',
    moshafId: 123,
  },
  {
    id: 'husary',
    name: 'Mahmoud Khalil Al-Husary',
    nameAr: 'محمود خليل الحصري',
    server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/',
    moshafId: 118,
  },
  {
    id: 'minshawi',
    name: 'Muhammad Siddiq Al-Minshawi',
    nameAr: 'محمد صديق المنشاوي',
    server: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/',
    moshafId: 112,
  },
  {
    id: 'abdulbasit',
    name: 'Abdul Basit Abdul Samad (Murattal)',
    nameAr: 'عبدالباسط عبدالصمد (المرتّل)',
    server: 'https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r3/',
    moshafId: 53,
  },
  {
    id: 'muaiqly',
    name: 'Maher Al-Muaiqly',
    nameAr: 'ماهر المعيقلي',
    server: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/',
    moshafId: 102,
  },
  {
    id: 'dosari',
    name: 'Yasser Al-Dosari',
    nameAr: 'ياسر الدوسري',
    server: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/',
    moshafId: 92,
  },
];

export function getReciter(id: string = DEFAULT_RECITER_ID): Reciter {
  return RECITERS.find((r) => r.id === id) ?? RECITERS[0];
}

/** URL du mp3 d'une sourate sur le serveur du récitateur (`001.mp3` …). */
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
