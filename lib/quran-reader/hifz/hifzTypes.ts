export type HifzStartMode = 'currentPage' | 'surahAyah';

export type HifzPhase = 'idle' | 'preparing' | 'listening' | 'error';

export type HifzWordStatus = 'hidden' | 'revealed' | 'mistake';

export type HifzState = {
  active: boolean;
  phase: HifzPhase;
  hideAyahNumbers: boolean;
  startMode: HifzStartMode;
  startSurah: number;
  startAyah: number;
  hiddenWordIds: Set<string>;
  mistakeWordIds: Set<string>;
  ayahEndWordIds: Set<string>;
  lastHeard: string;
  errorMessage: string | null;
  mistakeCount: number;
  revealedCount: number;
};

export const initialHifzState = (): HifzState => ({
  active: false,
  phase: 'idle',
  hideAyahNumbers: false,
  startMode: 'currentPage',
  startSurah: 1,
  startAyah: 1,
  hiddenWordIds: new Set(),
  mistakeWordIds: new Set(),
  ayahEndWordIds: new Set(),
  lastHeard: '',
  errorMessage: null,
  mistakeCount: 0,
  revealedCount: 0,
});
