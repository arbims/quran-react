import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio as ExpoAV, AVPlaybackStatus } from 'expo-av';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

import { catalogSurahs, surahForPage } from '@/data/catalog';
import {
  applyTimingFix,
  followPlayback,
  windowForAyah,
} from '../audio/ayahPlayback';
import {
  loadAyahTimings,
  type AyahTiming,
} from '../audio/ayahTimingRepository';
import { ayahOnPage, firstAyahOnPage } from '../audio/pageAyah';
import {
  gapDurationMs,
  isAfterPassageEnd,
  passageLenBetween,
  type TalqinConfig,
  type TalqinPhase,
} from '../audio/talqin';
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
import type { MushafWordLayout } from '../word-data/types';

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
  /** تكرار الآيات للحفظ : écoute le passage, silence, puis rejoue selon le nombre choisi. */
  playTalqin: (config: TalqinConfig) => Promise<void>;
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
  talqinActive: boolean;
  talqinPhase: TalqinPhase | null;
  talqinGapRemainingMs: number;
  talqinPassageLen: number;
  /** Cycle en cours (1-based). 0 si inactif. */
  talqinCycle: number;
  /** Nombre d'écoutes prévu. 0 = continu. */
  talqinRepeatTotal: number;
};

/** Tolérance : si on est déjà près du début demandé, pas de seek. */
const SEEK_EPS_MS = 120;

function surahMeta(id: number) {
  return catalogSurahs.find((s) => s.id === id) ?? catalogSurahs[0];
}

/**
 * Nombre de versets effectif : le mushaf / les timings primment sur le catalogue
 * lorsque le fichier audio contient plus de versets que le catalogue.
 */
function effectiveAyahCount(surah: number, timings: AyahTiming[]): number {
  const fromCatalog = surahMeta(surah).ayahCount;
  const fromTimings =
    timings.length > 0 ? timings[timings.length - 1].ayah : 0;
  return Math.max(fromCatalog, fromTimings);
}

function nextAyahPosition(
  surah: number,
  ayah: number,
  timings: AyahTiming[] = []
): { surah: number; ayah: number } | null {
  const count = effectiveAyahCount(surah, timings);
  if (ayah < count) return { surah, ayah: ayah + 1 };
  if (surah < 114) return { surah: surah + 1, ayah: 1 };
  return null;
}

function previousAyahPosition(
  surah: number,
  ayah: number,
  timings: AyahTiming[] = []
): { surah: number; ayah: number } | null {
  if (ayah > 1) return { surah, ayah: ayah - 1 };
  if (surah > 1) {
    // Timings de la sourate courante ne couvrent pas la précédente.
    return {
      surah: surah - 1,
      ayah: surahMeta(surah - 1).ayahCount,
    };
  }
  return null;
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
  const [talqinPhase, setTalqinPhase] = useState<TalqinPhase | null>(null);
  const [talqinGapRemainingMs, setTalqinGapRemainingMs] = useState(0);
  const [talqinPassageLen, setTalqinPassageLen] = useState(0);
  const [talqinCycle, setTalqinCycle] = useState(0);
  const [talqinRepeatTotal, setTalqinRepeatTotal] = useState(0);

  const soundRef = useRef<ExpoAV.Sound | null>(null);
  const timingsRef = useRef<AyahTiming[]>([]);
  const loadedSurahRef = useRef<number | null>(null);
  const loadedReciterRef = useRef<string | null>(null);
  const handlingBoundaryRef = useRef(false);
  const loadGenRef = useRef(0);
  const lastPosRef = useRef(0);
  const lastAtRef = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);
  const pageLayoutRef = useRef<MushafWordLayout | null>(null);
  const followPositionRef = useRef<(pos: number) => void>(() => {});
  const applyAyahFollowRef = useRef<
    (kind: 'repeat' | 'move', nextAyah: number, seekTo: number | null) => Promise<void>
  >(async () => {});
  const onSurahCompletedRef = useRef<() => Promise<void>>(async () => {});
  const applyDurationToTimingsRef = useRef<
    (duration: number, refreshWindow: boolean) => void
  >(() => {});
  const talqinRef = useRef<{
    startSurah: number;
    startAyah: number;
    endSurah: number;
    endAyah: number;
    passageLen: number;
    gapId: TalqinConfig['gapId'];
    repeatCount: number;
    cyclesDone: number;
    phase: TalqinPhase;
    cycleStartedAt: number;
  } | null>(null);
  const talqinGapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const talqinGapTickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const beginTalqinGapRef = useRef<() => Promise<void>>(async () => {});
  const restartTalqinCycleRef = useRef<() => Promise<void>>(async () => {});
  const stopInternalRef = useRef<() => Promise<void>>(async () => {});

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
        pageLayoutRef.current = layout;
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
        pageLayoutRef.current = layout;
        optsRef.current.onGoToPage?.(p);
        return;
      }
    }
  }, []);

  const seekToAyahState = useCallback(
    async (s: number, a: number) => {
      const count =
        s === surahRef.current
          ? effectiveAyahCount(s, timingsRef.current)
          : surahMeta(s).ayahCount;
      const clamped = Math.max(1, Math.min(a, count));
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

  /** Aligne le dernier verset sur la durée réelle du MP3 (TimingFix). */
  const applyDurationToTimings = useCallback(
    (duration: number, refreshWindow: boolean) => {
      if (!(duration > 0) || timingsRef.current.length === 0) return;
      const before = timingsRef.current[timingsRef.current.length - 1]?.end ?? 0;
      const fixed = applyTimingFix(timingsRef.current, duration);
      const after = fixed[fixed.length - 1]?.end ?? 0;
      if (after === before) return;
      timingsRef.current = fixed;
      if (refreshWindow) publishWindow(ayahRef.current);
    },
    [publishWindow]
  );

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

    timingsRef.current = await loadAyahTimings(reciter, s);

    const st = await sound.getStatusAsync();
    if (st.isLoaded && st.durationMillis) {
      setDurationMs(st.durationMillis);
      durationRef.current = st.durationMillis;
      timingsRef.current = applyTimingFix(
        timingsRef.current,
        st.durationMillis
      );
    }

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
        const prevDuration = durationRef.current;
        setDurationMs(playback.durationMillis);
        durationRef.current = playback.durationMillis;
        // Durée souvent connue tard (stream) : TimingFix dès qu'elle arrive.
        if (playback.durationMillis !== prevDuration) {
          applyDurationToTimingsRef.current(
            playback.durationMillis,
            statusRef.current === 'playing' || statusRef.current === 'paused'
          );
        }
      }

      if (
        playback.isPlaying &&
        statusRef.current !== 'playing' &&
        !handlingBoundaryRef.current
      ) {
        setStatus('playing');
      }

      if (
        playback.isPlaying &&
        !handlingBoundaryRef.current &&
        statusRef.current === 'playing'
      ) {
        followPositionRef.current(playback.positionMillis ?? 0);
      }

      if (playback.didJustFinish && !handlingBoundaryRef.current) {
        const pos = playback.positionMillis ?? 0;
        const last = timingsRef.current[timingsRef.current.length - 1];
        const duration =
          durationRef.current || playback.durationMillis || 0;
        // Android remet souvent position=0 à la fin : on accepte si on était
        // déjà sur le dernier verset, ou si la position est près de la fin.
        const onLastAyah =
          last != null && ayahRef.current >= last.ayah;
        const nearEndByPos =
          timingsRef.current.length === 0 ||
          (last != null && pos >= last.end - 1500) ||
          (duration > 0 && pos >= duration - 1500);
        // Ignorer un didJustFinish prématuré (buffer) tant qu'on n'a pas
        // atteint le début du dernier verset.
        const pastLastStart =
          last == null ||
          lastPosRef.current >= last.start - 500 ||
          pos >= (last?.start ?? 0) - 500;
        if ((onLastAyah || nearEndByPos) && pastLastStart) {
          void onSurahCompletedRef.current();
        }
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
      pendingSeekRef.current = window.start;
      lastPosRef.current = window.start;
      lastAtRef.current = Date.now();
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

  const layoutForCurrentPage = useCallback(async () => {
    const page = optsRef.current.getCurrentPage();
    const cached = pageLayoutRef.current;
    if (cached && cached.page === page) return cached;
    const layout = await loadPageLayout(page);
    pageLayoutRef.current = layout;
    return layout;
  }, []);

  const followPosition = useCallback(
    (pos: number) => {
      if (handlingBoundaryRef.current) return;
      if (statusRef.current !== 'playing') return;

      const talqin = talqinRef.current;
      let timings = timingsRef.current;
      let ayahCount = effectiveAyahCount(surahRef.current, timings);
      // Talqin : sur le dernier verset du passage, jouer jusqu'à `end`
      // (pas advanceAt) puis enchaîner sur le silence de répétition.
      if (
        talqin &&
        talqin.phase === 'playing' &&
        surahRef.current === talqin.endSurah &&
        ayahRef.current === talqin.endAyah
      ) {
        timings = timings.map((t) =>
          t.ayah === talqin.endAyah ? { ...t, advanceAt: t.end } : t
        );
        ayahCount = talqin.endAyah;
      }

      const result = followPlayback({
        pos,
        now: Date.now(),
        lastPos: lastPosRef.current,
        lastAt: lastAtRef.current,
        speed: speedRef.current,
        timings,
        ayah: ayahRef.current,
        ayahCount,
        durationMs: durationRef.current,
        repeat: repeatRef.current && !talqin,
        pendingSeek: pendingSeekRef.current,
      });
      if (result.kind === 'ignore') return;

      lastPosRef.current = result.lastPos;
      lastAtRef.current = result.lastAt;
      if (result.kind === 'none') {
        pendingSeekRef.current = result.pendingSeek;
        return;
      }

      if (result.kind === 'complete') {
        void onSurahCompletedRef.current();
        return;
      }

      handlingBoundaryRef.current = true;
      void applyAyahFollowRef.current(result.kind, result.ayah, result.seekTo);
    },
    []
  );

  const clearTalqinGapTimers = useCallback(() => {
    if (talqinGapTimerRef.current) {
      clearTimeout(talqinGapTimerRef.current);
      talqinGapTimerRef.current = null;
    }
    if (talqinGapTickRef.current) {
      clearInterval(talqinGapTickRef.current);
      talqinGapTickRef.current = null;
    }
  }, []);

  const clearTalqin = useCallback(() => {
    clearTalqinGapTimers();
    talqinRef.current = null;
    setTalqinPhase(null);
    setTalqinGapRemainingMs(0);
    setTalqinPassageLen(0);
    setTalqinCycle(0);
    setTalqinRepeatTotal(0);
  }, [clearTalqinGapTimers]);

  const beginTalqinGap = useCallback(async () => {
    const t = talqinRef.current;
    if (!t || t.phase === 'gap') return;
    clearTalqinGapTimers();
    try {
      await soundRef.current?.pauseAsync();
    } catch {
      // ignore
    }
    setStatus('paused');
    t.cyclesDone += 1;
    setTalqinCycle(t.cyclesDone);
    const heardMs = Math.max(0, Date.now() - t.cycleStartedAt);
    const gapMs = gapDurationMs(heardMs, t.gapId);
    t.phase = 'gap';
    setTalqinPhase('gap');
    setTalqinGapRemainingMs(gapMs);
    const endsAt = Date.now() + gapMs;
    const done =
      t.repeatCount > 0 && t.cyclesDone >= t.repeatCount;
    talqinGapTickRef.current = setInterval(() => {
      const left = Math.max(0, endsAt - Date.now());
      setTalqinGapRemainingMs(left);
      if (left <= 0 && talqinGapTickRef.current) {
        clearInterval(talqinGapTickRef.current);
        talqinGapTickRef.current = null;
      }
    }, 200);
    talqinGapTimerRef.current = setTimeout(() => {
      if (done) {
        void stopInternalRef.current();
        return;
      }
      void restartTalqinCycleRef.current();
    }, gapMs);
  }, [clearTalqinGapTimers]);

  const restartTalqinCycle = useCallback(async () => {
    const t = talqinRef.current;
    if (!t) return;
    clearTalqinGapTimers();
    t.phase = 'playing';
    t.cycleStartedAt = Date.now();
    setTalqinPhase('playing');
    setTalqinCycle(t.cyclesDone + 1);
    setTalqinGapRemainingMs(0);
    await seekToAyahState(t.startSurah, t.startAyah);
    void ensurePageShowsAyah(t.startSurah, t.startAyah);
    await playInternal();
  }, [clearTalqinGapTimers, seekToAyahState, ensurePageShowsAyah, playInternal]);

  beginTalqinGapRef.current = beginTalqinGap;
  restartTalqinCycleRef.current = restartTalqinCycle;

  const applyAyahFollow = useCallback(
    async (kind: 'repeat' | 'move', nextAyah: number, seekTo: number | null) => {
      try {
        const sound = soundRef.current;
        if (kind === 'repeat') {
          const target = ayahStartRef.current;
          pendingSeekRef.current = target;
          lastPosRef.current = target;
          lastAtRef.current = Date.now();
          if (sound) await sound.setPositionAsync(target);
          return;
        }

        const talqin = talqinRef.current;
        if (
          talqin &&
          talqin.phase === 'playing' &&
          isAfterPassageEnd(
            surahRef.current,
            nextAyah,
            talqin.endSurah,
            talqin.endAyah
          )
        ) {
          await beginTalqinGapRef.current();
          return;
        }

        if (pageModeRef.current && !talqin) {
          const layout = await layoutForCurrentPage();
          if (!ayahOnPage(layout, surahRef.current, nextAyah)) {
            await sound?.pauseAsync();
            setStatus('paused');
            return;
          }
        }

        await seekToAyahState(surahRef.current, nextAyah);
        void ensurePageShowsAyah(surahRef.current, nextAyah);
        publishWindow(nextAyah);

        if (seekTo != null && sound) {
          pendingSeekRef.current = seekTo;
          lastPosRef.current = seekTo;
          lastAtRef.current = Date.now();
          await sound.setPositionAsync(seekTo);
        } else {
          pendingSeekRef.current = null;
        }

        if (statusRef.current !== 'playing' && sound) {
          await sound.playAsync();
          setStatus('playing');
        }
      } finally {
        handlingBoundaryRef.current = false;
      }
    },
    [layoutForCurrentPage, seekToAyahState, ensurePageShowsAyah, publishWindow]
  );

  const onSurahCompleted = useCallback(async () => {
    if (handlingBoundaryRef.current) return;
    handlingBoundaryRef.current = true;
    try {
      const talqin = talqinRef.current;
      if (talqin && talqin.phase === 'playing') {
        const next = nextAyahPosition(
          surahRef.current,
          ayahRef.current,
          timingsRef.current
        );
        if (
          !next ||
          isAfterPassageEnd(
            next.surah,
            next.ayah,
            talqin.endSurah,
            talqin.endAyah
          )
        ) {
          await beginTalqinGapRef.current();
          return;
        }
        await seekToAyahState(next.surah, next.ayah);
        void ensurePageShowsAyah(next.surah, next.ayah);
        await playInternal();
        return;
      }
      if (repeatRef.current) {
        await playInternal();
        return;
      }
      const next = nextAyahPosition(
        surahRef.current,
        ayahRef.current,
        timingsRef.current
      );
      if (!next) {
        await stopInternalRef.current();
        return;
      }
      if (pageModeRef.current) {
        const layout = await layoutForCurrentPage();
        if (!ayahOnPage(layout, next.surah, next.ayah)) {
          await soundRef.current?.pauseAsync();
          setStatus('paused');
          return;
        }
      }
      await seekToAyahState(next.surah, next.ayah);
      void ensurePageShowsAyah(next.surah, next.ayah);
      await playInternal();
    } finally {
      handlingBoundaryRef.current = false;
    }
  }, [playInternal, seekToAyahState, ensurePageShowsAyah, layoutForCurrentPage]);

  const stopInternal = useCallback(async () => {
    loadGenRef.current += 1;
    clearTalqin();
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
    lastPosRef.current = 0;
    lastAtRef.current = 0;
    pendingSeekRef.current = null;
    pageLayoutRef.current = null;
    setPanelVisible(false);
    optsRef.current.onClearHighlight?.();
  }, [clearTalqin]);

  followPositionRef.current = followPosition;
  applyAyahFollowRef.current = applyAyahFollow;
  onSurahCompletedRef.current = onSurahCompleted;
  applyDurationToTimingsRef.current = applyDurationToTimings;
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
    clearTalqin();
    setPageMode(true);
    pageModeRef.current = true;
    await AsyncStorage.setItem(AUDIO_PAGE_MODE_KEY, '1');
    const page = getCurrentPage();
    const layout = await loadPageLayout(page);
    pageLayoutRef.current = layout;
    const first = firstAyahOnPage(layout);
    if (first) {
      await seekToAyahState(first.surah, first.ayah);
    } else {
      await syncWithPage(page);
    }
    setPanelVisible(true);
    await playInternal();
  }, [getCurrentPage, seekToAyahState, syncWithPage, playInternal, clearTalqin]);

  const playContinuous = useCallback(async () => {
    clearTalqin();
    setPageMode(false);
    pageModeRef.current = false;
    await AsyncStorage.setItem(AUDIO_PAGE_MODE_KEY, '0');
    const page = getCurrentPage();
    const layout = await loadPageLayout(page);
    pageLayoutRef.current = layout;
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
  }, [
    getCurrentPage,
    seekToAyahState,
    syncWithPage,
    highlight,
    playInternal,
    clearTalqin,
  ]);

  const playTalqin = useCallback(
    async (config: TalqinConfig) => {
      clearTalqinGapTimers();
      setRepeatAyah(false);
      repeatRef.current = false;
      setPageMode(false);
      pageModeRef.current = false;
      await AsyncStorage.setItem(AUDIO_PAGE_MODE_KEY, '0');

      let startSurah = config.startSurah;
      let startAyah = config.startAyah;
      let endSurah = config.endSurah;
      let endAyah = config.endAyah;
      const page = optsRef.current.getCurrentPage();
      const layout = await loadPageLayout(page);
      pageLayoutRef.current = layout;
      // Si le début choisi n'est plus sur la page, repartir du 1er verset visible.
      if (!ayahOnPage(layout, startSurah, startAyah)) {
        const first = firstAyahOnPage(layout);
        if (first) {
          startSurah = first.surah;
          startAyah = first.ayah;
          if (
            endSurah < startSurah ||
            (endSurah === startSurah && endAyah < startAyah)
          ) {
            endSurah = startSurah;
            endAyah = startAyah;
          }
        }
      }

      const passageLen = passageLenBetween(
        startSurah,
        startAyah,
        endSurah,
        endAyah
      );
      talqinRef.current = {
        startSurah,
        startAyah,
        endSurah,
        endAyah,
        passageLen,
        gapId: config.gapId,
        repeatCount: config.repeatCount,
        cyclesDone: 0,
        phase: 'playing',
        cycleStartedAt: Date.now(),
      };
      setTalqinPhase('playing');
      setTalqinPassageLen(passageLen);
      setTalqinCycle(1);
      setTalqinRepeatTotal(config.repeatCount);
      setTalqinGapRemainingMs(0);

      await seekToAyahState(startSurah, startAyah);
      void ensurePageShowsAyah(startSurah, startAyah);
      setPanelVisible(true);
      if (talqinRef.current) {
        talqinRef.current.cycleStartedAt = Date.now();
      }
      await playInternal();
    },
    [
      clearTalqinGapTimers,
      seekToAyahState,
      ensurePageShowsAyah,
      playInternal,
    ]
  );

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
    // Pendant le silence talqin : reprendre tout de suite le cycle.
    if (talqinRef.current?.phase === 'gap') {
      await restartTalqinCycleRef.current();
      return;
    }
    if (statusRef.current === 'playing') {
      await pause();
    } else {
      setPanelVisible(true);
      if (talqinRef.current) {
        talqinRef.current.cycleStartedAt = Date.now();
        talqinRef.current.phase = 'playing';
        setTalqinPhase('playing');
      }
      await playInternal();
    }
  }, [pause, playInternal]);

  const seekProgress = useCallback(async (progress: number) => {
    const span = ayahEndRef.current - ayahStartRef.current;
    if (span <= 0 || !soundRef.current) return;
    const clamped = Math.max(0, Math.min(1, progress));
    const target = ayahStartRef.current + span * clamped;
    pendingSeekRef.current = target;
    lastPosRef.current = target;
    lastAtRef.current = Date.now();
    await soundRef.current.setPositionAsync(target);
    setPositionMs(target);
  }, []);

  const nextAyah = useCallback(async () => {
    const next = nextAyahPosition(
      surahRef.current,
      ayahRef.current,
      timingsRef.current
    );
    if (!next) return;
    const wasPlaying = statusRef.current === 'playing';
    await seekToAyahState(next.surah, next.ayah);
    void ensurePageShowsAyah(next.surah, next.ayah);
    if (wasPlaying || panelRef.current) {
      await playInternal();
    }
  }, [seekToAyahState, ensurePageShowsAyah, playInternal]);

  const previousAyah = useCallback(async () => {
    const prev = previousAyahPosition(
      surahRef.current,
      ayahRef.current,
      timingsRef.current
    );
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
  const talqinActive = talqinPhase != null;
  const isActive =
    status === 'playing' ||
    status === 'paused' ||
    status === 'loading' ||
    talqinPhase === 'gap';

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
    playTalqin,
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
    talqinActive,
    talqinPhase,
    talqinGapRemainingMs,
    talqinPassageLen,
    talqinCycle,
    talqinRepeatTotal,
  };
}
