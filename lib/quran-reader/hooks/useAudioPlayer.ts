import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio as ExpoAV, AVPlaybackStatus } from 'expo-av';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

import { catalogSurahs, surahForPage } from '@/data/catalog';
import {
  advanceMsFor,
  loadAyahTimings,
  type AyahTiming,
} from '../audio/ayahTimingRepository';
import { ayahOnPage, firstAyahOnPage } from '../audio/pageAyah';
import { FIRST_PAGE, LAST_PAGE } from '../constants';
import {
  AUDIO_PAGE_MODE_KEY,
  DEFAULT_RECITER_ID,
  getReciter,
  qaloonSurahUrl,
  RECITER_ID_KEY,
  type Reciter,
} from '../reciters';
import { loadPageLayout } from '../word-data/mushafWordRepository';

export type AudioPlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'error';

export const AUDIO_SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5] as const;

export type UseAudioPlayerOptions = {
  getCurrentPage: () => number;
  onHighlightAyah?: (surah: number, ayah: number) => void;
  onClearHighlight?: () => void;
  onGoToPage?: (page: number) => void;
};

export type UseAudioPlayerReturn = {
  status: AudioPlaybackStatus;
  isPlaying: boolean;
  isLoading: boolean;
  isActive: boolean;
  panelVisible: boolean;
  error: string | null;
  surah: number;
  ayah: number;
  progress: number;
  positionMs: number;
  ayahStartMs: number;
  ayahEndMs: number;
  speed: number;
  repeatAyah: boolean;
  pageMode: boolean;
  reciter: Reciter;
  playPage: () => Promise<void>;
  playContinuous: () => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  stop: () => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekProgress: (progress: number) => Promise<void>;
  nextAyah: () => Promise<void>;
  previousAyah: () => Promise<void>;
  toggleRepeatAyah: () => void;
  cycleSpeed: () => Promise<void>;
  setReciterId: (id: string) => Promise<void>;
  showPanel: () => void;
  hidePanel: () => void;
};

/** Tolérance : si on est déjà près du début suivant, pas de seek (wasl). */
const SEEK_EPS_MS = 120;

/**
 * Basmala « بسم الله الرحمن الرحيم » avant le 1er verset :
 * — sourate 1 : la basmala EST le verset 1
 * — sourate 9 (التوبة) : pas de basmala
 * — les autres : présente dans le MP3 avant le timing de l'ayah 1
 */
function surahHasLeadingBasmala(surah: number): boolean {
  return surah !== 1 && surah !== 9;
}

/** Seuil : silence/intro négligeable vs vraie basmala dans le fichier. */
const BASMALA_GAP_MS = 500;

function surahMeta(id: number) {
  return catalogSurahs.find((s) => s.id === id) ?? catalogSurahs[0];
}

function nextAyahPosition(
  surah: number,
  ayah: number
): { surah: number; ayah: number } | null {
  const meta = surahMeta(surah);
  if (ayah < meta.ayahCount) return { surah, ayah: ayah + 1 };
  if (surah < 114) return { surah: surah + 1, ayah: 1 };
  return null;
}

function previousAyahPosition(
  surah: number,
  ayah: number
): { surah: number; ayah: number } | null {
  if (ayah > 1) return { surah, ayah: ayah - 1 };
  if (surah > 1) {
    const prev = surahMeta(surah - 1);
    return { surah: surah - 1, ayah: prev.ayahCount };
  }
  return null;
}

function timingFor(timings: AyahTiming[], ayah: number): AyahTiming | undefined {
  return timings.find((t) => t.ayah === ayah);
}

function windowForAyah(
  timings: AyahTiming[],
  surah: number,
  ayah: number,
  durationMs: number
): { start: number; end: number; advanceAt: number } {
  const t = timingFor(timings, ayah);
  if (t) {
    const includeBasmala =
      ayah === 1 &&
      surahHasLeadingBasmala(surah) &&
      t.start > BASMALA_GAP_MS;
    return {
      start: includeBasmala ? 0 : t.start,
      end: t.end,
      advanceAt: advanceMsFor(t, t.end),
    };
  }
  if (durationMs <= 0 || timings.length === 0) {
    return { start: 0, end: durationMs, advanceAt: durationMs };
  }
  const first = timings[0];
  const last = timings[timings.length - 1];
  const includeBasmala =
    ayah === 1 &&
    surahHasLeadingBasmala(surah) &&
    first.start > BASMALA_GAP_MS;
  return {
    start: includeBasmala ? 0 : first.start,
    end: last.end,
    advanceAt: advanceMsFor(last, last.end),
  };
}

export function useAudioPlayer(
  options: UseAudioPlayerOptions
): UseAudioPlayerReturn {
  const { getCurrentPage, onHighlightAyah, onClearHighlight, onGoToPage } =
    options;

  const [status, setStatus] = useState<AudioPlaybackStatus>('idle');
  const [panelVisible, setPanelVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [surah, setSurah] = useState(1);
  const [ayah, setAyah] = useState(1);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [ayahStartMs, setAyahStartMs] = useState(0);
  const [ayahEndMs, setAyahEndMs] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [repeatAyah, setRepeatAyah] = useState(false);
  const [pageMode, setPageMode] = useState(true);
  const [reciterId, setReciterIdState] = useState(DEFAULT_RECITER_ID);

  const soundRef = useRef<ExpoAV.Sound | null>(null);
  const timingsRef = useRef<AyahTiming[]>([]);
  const loadedSurahRef = useRef<number | null>(null);
  const loadedReciterRef = useRef<string | null>(null);
  const handlingBoundaryRef = useRef(false);
  const loadGenRef = useRef(0);

  const statusRef = useRef(status);
  const surahRef = useRef(surah);
  const ayahRef = useRef(ayah);
  const ayahStartRef = useRef(ayahStartMs);
  const ayahEndRef = useRef(ayahEndMs);
  const ayahAdvanceRef = useRef(0);
  const speedRef = useRef(speed);
  const repeatRef = useRef(repeatAyah);
  const pageModeRef = useRef(pageMode);
  const panelRef = useRef(panelVisible);
  const reciterIdRef = useRef(reciterId);
  const durationRef = useRef(durationMs);

  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    surahRef.current = surah;
  }, [surah]);
  useEffect(() => {
    ayahRef.current = ayah;
  }, [ayah]);
  useEffect(() => {
    ayahStartRef.current = ayahStartMs;
  }, [ayahStartMs]);
  useEffect(() => {
    ayahEndRef.current = ayahEndMs;
  }, [ayahEndMs]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    repeatRef.current = repeatAyah;
  }, [repeatAyah]);
  useEffect(() => {
    pageModeRef.current = pageMode;
  }, [pageMode]);
  useEffect(() => {
    panelRef.current = panelVisible;
  }, [panelVisible]);
  useEffect(() => {
    reciterIdRef.current = reciterId;
  }, [reciterId]);
  useEffect(() => {
    durationRef.current = durationMs;
  }, [durationMs]);

  useEffect(() => {
    (async () => {
      try {
        await ExpoAV.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: true,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false,
        });
        const [savedReciter, savedPageMode] = await Promise.all([
          AsyncStorage.getItem(RECITER_ID_KEY),
          AsyncStorage.getItem(AUDIO_PAGE_MODE_KEY),
        ]);
        if (savedReciter) setReciterIdState(savedReciter);
        if (savedPageMode != null) setPageMode(savedPageMode === '1');
      } catch {
        // ignore
      }
    })();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener(
      'change',
      async (next: AppStateStatus) => {
        if (next !== 'active' || !soundRef.current) return;
        try {
          await new Promise((r) => setTimeout(r, 200));
          const st = await soundRef.current.getStatusAsync();
          if (!st.isLoaded) return;
          if (st.positionMillis != null) setPositionMs(st.positionMillis);
          if (st.isPlaying) setStatus('playing');
          else if (statusRef.current === 'playing') setStatus('paused');
          if (st.durationMillis != null && st.durationMillis > 0) {
            setDurationMs(st.durationMillis);
          }
        } catch {
          // ignore
        }
      }
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    return () => {
      soundRef.current?.unloadAsync().catch(() => undefined);
      soundRef.current = null;
    };
  }, []);

  const highlight = useCallback((s: number, a: number) => {
    optsRef.current.onHighlightAyah?.(s, a);
  }, []);

  const ensurePageShowsAyah = useCallback(async (s: number, a: number) => {
    const currentPage = optsRef.current.getCurrentPage();
    const currentLayout = await loadPageLayout(currentPage);
    if (ayahOnPage(currentLayout, s, a)) return;

    for (
      let p = currentPage;
      p <= LAST_PAGE && p <= currentPage + 3;
      p++
    ) {
      const layout = await loadPageLayout(p);
      if (ayahOnPage(layout, s, a)) {
        optsRef.current.onGoToPage?.(p);
        return;
      }
    }
    for (
      let p = currentPage - 1;
      p >= FIRST_PAGE && p >= currentPage - 3;
      p--
    ) {
      const layout = await loadPageLayout(p);
      if (ayahOnPage(layout, s, a)) {
        optsRef.current.onGoToPage?.(p);
        return;
      }
    }
  }, []);

  const seekToAyahState = useCallback(
    async (s: number, a: number) => {
      const meta = surahMeta(s);
      const clamped = Math.max(1, Math.min(a, meta.ayahCount));
      setSurah(s);
      setAyah(clamped);
      surahRef.current = s;
      ayahRef.current = clamped;
      highlight(s, clamped);
    },
    [highlight]
  );

  const publishWindow = useCallback((ayahNum: number) => {
    const window = windowForAyah(
      timingsRef.current,
      surahRef.current,
      ayahNum,
      durationRef.current
    );
    setAyahStartMs(window.start);
    setAyahEndMs(window.end);
    ayahStartRef.current = window.start;
    ayahEndRef.current = window.end;
    ayahAdvanceRef.current = window.advanceAt;
    return window;
  }, []);

  const softSeekIfNeeded = useCallback(async (targetMs: number) => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      const st = await sound.getStatusAsync();
      if (!st.isLoaded) return;
      const pos = st.positionMillis ?? 0;
      if (Math.abs(pos - targetMs) <= SEEK_EPS_MS) return;
      await sound.setPositionAsync(targetMs);
    } catch {
      // ignore
    }
  }, []);

  const ensureSurahLoaded = useCallback(async (s: number) => {
    const reciter = getReciter(reciterIdRef.current);
    const sameSurah = loadedSurahRef.current === s;
    const sameReciter = loadedReciterRef.current === reciter.id;
    if (sameSurah && sameReciter && soundRef.current && timingsRef.current.length > 0) {
      return;
    }

    const gen = ++loadGenRef.current;
    const url = qaloonSurahUrl(reciter.server, s);

    if (soundRef.current) {
      try {
        await soundRef.current.unloadAsync();
      } catch {
        // ignore
      }
      soundRef.current = null;
    }

    await ExpoAV.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: false,
      playThroughEarpieceAndroid: false,
    });

    // downloadFirst=false : stream immédiat — évite le blocage au démarrage.
    const { sound } = await ExpoAV.Sound.createAsync(
      { uri: url },
      {
        shouldPlay: false,
        volume: 1.0,
        rate: speedRef.current,
        shouldCorrectPitch: true,
        progressUpdateIntervalMillis: 50,
      },
      undefined,
      false
    );

    if (gen !== loadGenRef.current) {
      await sound.unloadAsync().catch(() => undefined);
      return;
    }

    soundRef.current = sound;

    const st = await sound.getStatusAsync();
    if (st.isLoaded && st.durationMillis) {
      setDurationMs(st.durationMillis);
      durationRef.current = st.durationMillis;
    }

    timingsRef.current = await loadAyahTimings(reciter, s);
    loadedSurahRef.current = s;
    loadedReciterRef.current = reciter.id;

    sound.setOnPlaybackStatusUpdate((playback: AVPlaybackStatus) => {
      if (!playback.isLoaded) {
        if ('error' in playback && playback.error) {
          setError(String(playback.error));
          setStatus('error');
        }
        return;
      }

      if (playback.positionMillis != null) {
        setPositionMs(playback.positionMillis);
      }
      if (playback.durationMillis != null && playback.durationMillis > 0) {
        setDurationMs(playback.durationMillis);
        durationRef.current = playback.durationMillis;
      }

      if (
        playback.isPlaying &&
        statusRef.current !== 'playing' &&
        !handlingBoundaryRef.current
      ) {
        setStatus('playing');
      }

      // Enchaînement wasl : avancer le surlignage SANS seek dans le même MP3.
      if (
        playback.isPlaying &&
        !handlingBoundaryRef.current &&
        statusRef.current === 'playing'
      ) {
        const advanceAt = ayahAdvanceRef.current;
        if (advanceAt > 0 && (playback.positionMillis ?? 0) >= advanceAt) {
          handlingBoundaryRef.current = true;
          void onAyahBoundaryReachedRef.current();
        }
      }

      if (playback.didJustFinish && !handlingBoundaryRef.current) {
        void onSurahCompletedRef.current();
      }
    });
  }, []);

  const playInternal = useCallback(async () => {
    setError(null);
    setStatus('loading');
    setPanelVisible(true);
    try {
      await ensureSurahLoaded(surahRef.current);
      const window = publishWindow(ayahRef.current);
      setPositionMs(window.start);
      const sound = soundRef.current;
      if (!sound) throw new Error('مشغّل الصوت غير جاهز');
      await softSeekIfNeeded(window.start);
      await sound.setRateAsync(speedRef.current, true);
      highlight(surahRef.current, ayahRef.current);
      await sound.playAsync();
      setStatus('playing');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'فشل تشغيل الملف الصوتي';
      setError(message);
      setStatus('error');
      throw err;
    }
  }, [ensureSurahLoaded, publishWindow, highlight, softSeekIfNeeded]);

  const onAyahBoundaryReached = useCallback(async () => {
    try {
      const sound = soundRef.current;
      if (repeatRef.current) {
        await softSeekIfNeeded(ayahStartRef.current);
        return;
      }

      const next = nextAyahPosition(surahRef.current, ayahRef.current);
      if (!next) {
        await stopInternalRef.current();
        return;
      }

      if (pageModeRef.current) {
        const page = optsRef.current.getCurrentPage();
        const layout = await loadPageLayout(page);
        if (!ayahOnPage(layout, next.surah, next.ayah)) {
          await sound?.pauseAsync();
          setStatus('paused');
          return;
        }
      }

      const sameSurah = next.surah === surahRef.current;
      await seekToAyahState(next.surah, next.ayah);
      // Ne pas bloquer l'audio sur le chargement de page.
      void ensurePageShowsAyah(next.surah, next.ayah);

      if (sameSurah && timingsRef.current.length > 0 && sound) {
        // Fichier sourate continu : fenêtre suivante SANS seek
        // (la liaison / wasl est déjà dans le MP3).
        publishWindow(next.ayah);
        if (statusRef.current !== 'playing') {
          await sound.playAsync();
          setStatus('playing');
        }
      } else {
        await playInternal();
      }
    } finally {
      handlingBoundaryRef.current = false;
    }
  }, [
    seekToAyahState,
    ensurePageShowsAyah,
    publishWindow,
    playInternal,
    softSeekIfNeeded,
  ]);

  const onSurahCompleted = useCallback(async () => {
    if (handlingBoundaryRef.current) return;
    if (repeatRef.current) {
      await playInternal();
      return;
    }
    const next = nextAyahPosition(surahRef.current, ayahRef.current);
    if (!next) {
      await stopInternalRef.current();
      return;
    }
    if (pageModeRef.current) {
      const page = optsRef.current.getCurrentPage();
      const layout = await loadPageLayout(page);
      if (!ayahOnPage(layout, next.surah, next.ayah)) {
        setStatus('paused');
        return;
      }
    }
    await seekToAyahState(next.surah, next.ayah);
    void ensurePageShowsAyah(next.surah, next.ayah);
    await playInternal();
  }, [playInternal, seekToAyahState, ensurePageShowsAyah]);

  const stopInternal = useCallback(async () => {
    loadGenRef.current += 1;
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    } catch {
      // ignore
    }
    loadedSurahRef.current = null;
    loadedReciterRef.current = null;
    timingsRef.current = [];
    setStatus('idle');
    setPositionMs(0);
    setDurationMs(0);
    setAyahStartMs(0);
    setAyahEndMs(0);
    ayahAdvanceRef.current = 0;
    setPanelVisible(false);
    optsRef.current.onClearHighlight?.();
  }, []);

  const onAyahBoundaryReachedRef = useRef(onAyahBoundaryReached);
  onAyahBoundaryReachedRef.current = onAyahBoundaryReached;
  const onSurahCompletedRef = useRef(onSurahCompleted);
  onSurahCompletedRef.current = onSurahCompleted;
  const stopInternalRef = useRef(stopInternal);
  stopInternalRef.current = stopInternal;

  const syncWithPage = useCallback(async (page: number) => {
    if (
      statusRef.current === 'playing' ||
      statusRef.current === 'paused' ||
      statusRef.current === 'loading'
    ) {
      return;
    }
    const s = surahForPage(page);
    if (s.id !== surahRef.current) {
      setSurah(s.id);
      setAyah(1);
      surahRef.current = s.id;
      ayahRef.current = 1;
    }
  }, []);

  const playPage = useCallback(async () => {
    setPageMode(true);
    pageModeRef.current = true;
    await AsyncStorage.setItem(AUDIO_PAGE_MODE_KEY, '1');
    const page = getCurrentPage();
    const layout = await loadPageLayout(page);
    const first = firstAyahOnPage(layout);
    if (first) {
      await seekToAyahState(first.surah, first.ayah);
    } else {
      await syncWithPage(page);
    }
    setPanelVisible(true);
    await playInternal();
  }, [getCurrentPage, seekToAyahState, syncWithPage, playInternal]);

  const playContinuous = useCallback(async () => {
    setPageMode(false);
    pageModeRef.current = false;
    await AsyncStorage.setItem(AUDIO_PAGE_MODE_KEY, '0');
    const page = getCurrentPage();
    const layout = await loadPageLayout(page);
    const onPage = ayahOnPage(layout, surahRef.current, ayahRef.current);
    if (!onPage) {
      const first = firstAyahOnPage(layout);
      if (first) {
        await seekToAyahState(first.surah, first.ayah);
      } else {
        await syncWithPage(page);
      }
    } else {
      highlight(surahRef.current, ayahRef.current);
    }
    setPanelVisible(true);
    await playInternal();
  }, [getCurrentPage, seekToAyahState, syncWithPage, highlight, playInternal]);

  const pause = useCallback(async () => {
    try {
      await soundRef.current?.pauseAsync();
    } catch {
      // ignore
    }
    setStatus('paused');
  }, []);

  const stop = useCallback(async () => {
    await stopInternal();
  }, [stopInternal]);

  const togglePlayPause = useCallback(async () => {
    if (statusRef.current === 'playing') {
      await pause();
    } else {
      setPanelVisible(true);
      await playInternal();
    }
  }, [pause, playInternal]);

  const seekProgress = useCallback(async (progress: number) => {
    const span = ayahEndRef.current - ayahStartRef.current;
    if (span <= 0 || !soundRef.current) return;
    const clamped = Math.max(0, Math.min(1, progress));
    const target = ayahStartRef.current + span * clamped;
    await soundRef.current.setPositionAsync(target);
    setPositionMs(target);
  }, []);

  const nextAyah = useCallback(async () => {
    const next = nextAyahPosition(surahRef.current, ayahRef.current);
    if (!next) return;
    const wasPlaying = statusRef.current === 'playing';
    await seekToAyahState(next.surah, next.ayah);
    void ensurePageShowsAyah(next.surah, next.ayah);
    if (wasPlaying || panelRef.current) {
      await playInternal();
    }
  }, [seekToAyahState, ensurePageShowsAyah, playInternal]);

  const previousAyah = useCallback(async () => {
    const prev = previousAyahPosition(surahRef.current, ayahRef.current);
    if (!prev) return;
    const wasPlaying = statusRef.current === 'playing';
    await seekToAyahState(prev.surah, prev.ayah);
    void ensurePageShowsAyah(prev.surah, prev.ayah);
    if (wasPlaying || panelRef.current) {
      await playInternal();
    }
  }, [seekToAyahState, ensurePageShowsAyah, playInternal]);

  const toggleRepeatAyah = useCallback(() => {
    setRepeatAyah((v) => !v);
  }, []);

  const cycleSpeed = useCallback(async () => {
    const current = speedRef.current;
    const idx = AUDIO_SPEED_OPTIONS.findIndex((s) => Math.abs(s - current) < 0.01);
    const next =
      AUDIO_SPEED_OPTIONS[(idx + 1) % AUDIO_SPEED_OPTIONS.length] ?? 1;
    setSpeed(next);
    speedRef.current = next;
    try {
      await soundRef.current?.setRateAsync(next, true);
    } catch {
      // ignore
    }
  }, []);

  const setReciterId = useCallback(async (id: string) => {
    setReciterIdState(id);
    reciterIdRef.current = id;
    await AsyncStorage.setItem(RECITER_ID_KEY, id);
    loadedSurahRef.current = null;
    loadedReciterRef.current = null;
    timingsRef.current = [];
  }, []);

  const span = ayahEndMs - ayahStartMs;
  const progress =
    span > 0
      ? Math.max(0, Math.min(1, (positionMs - ayahStartMs) / span))
      : 0;

  const isPlaying = status === 'playing';
  const isLoading = status === 'loading';
  const isActive =
    status === 'playing' || status === 'paused' || status === 'loading';

  return {
    status,
    isPlaying,
    isLoading,
    isActive,
    panelVisible,
    error,
    surah,
    ayah,
    progress,
    positionMs,
    ayahStartMs,
    ayahEndMs,
    speed,
    repeatAyah,
    pageMode,
    reciter: getReciter(reciterId),
    playPage,
    playContinuous,
    play: playInternal,
    pause,
    stop,
    togglePlayPause,
    seekProgress,
    nextAyah,
    previousAyah,
    toggleRepeatAyah,
    cycleSpeed,
    setReciterId,
    showPanel: () => setPanelVisible(true),
    hidePanel: () => setPanelVisible(false),
  };
}
