import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { FIRST_PAGE, LAST_PAGE } from '../constants';
import { searchAyahs } from '../search/quranTextSearch';
import { loadPageLayout } from '../word-data/mushafWordRepository';
import type { MushafWordLayout } from '../word-data/types';
import { HifzSpeechSession } from './hifzSpeech';
import {
  initialHifzState,
  type HifzStartMode,
  type HifzState,
} from './hifzTypes';
import { HifzWordMatcher } from './hifzWordMatcher';

export type UseHifzSessionOptions = {
  getCurrentPage: () => number;
  onGoToPage: (page: number) => void;
};

export type UseHifzSessionReturn = {
  state: HifzState;
  layout: MushafWordLayout | null;
  setStartMode: (mode: HifzStartMode) => void;
  setHideAyahNumbers: (value: boolean) => void;
  setStartSurahAyah: (surah: number, ayah: number) => void;
  startSession: () => Promise<void>;
  stopSession: () => Promise<void>;
  onReadingPageChanged: (page: number) => Promise<void>;
};

const emptyIds = () => new Set<string>();

export function useHifzSession(
  options: UseHifzSessionOptions
): UseHifzSessionReturn {
  const [state, setState] = useState<HifzState>(initialHifzState);
  const [layout, setLayout] = useState<MushafWordLayout | null>(null);

  const stateRef = useRef(state);
  const optsRef = useRef(options);
  const speechRef = useRef<HifzSpeechSession | null>(null);
  const matcherRef = useRef<HifzWordMatcher | null>(null);
  const pageRef = useRef<number | null>(null);
  const pageLoadRef = useRef<{ page: number } | null>(null);
  const advancingRef = useRef(false);

  stateRef.current = state;
  optsRef.current = options;

  useEffect(() => {
    return () => {
      pageLoadRef.current = null;
      void speechRef.current?.stop();
      speechRef.current = null;
    };
  }, []);

  const publishMatcher = useCallback((lastHeard?: string) => {
    const matcher = matcherRef.current;
    if (!matcher) return;
    const mistakes = matcher.words.filter((w) => w.status === 'mistake').length;
    const revealed = matcher.words.filter(
      (w) =>
        !w.isBasmala &&
        w.normalized.length > 0 &&
        w.status !== 'hidden'
    ).length;
    setState((prev) => ({
      ...prev,
      hiddenWordIds: matcher.hiddenIds,
      mistakeWordIds: matcher.mistakeIds,
      ayahEndWordIds: matcher.ayahEndIds,
      lastHeard: lastHeard ?? prev.lastHeard,
      mistakeCount: mistakes,
      revealedCount: revealed,
    }));
  }, []);

  const failSession = useCallback(async (message: string) => {
    pageLoadRef.current = null;
    await speechRef.current?.stop();
    speechRef.current = null;
    matcherRef.current = null;
    pageRef.current = null;
    setLayout(null);
    setState((prev) => ({
      ...prev,
      active: true,
      phase: 'error',
      errorMessage: message,
      hiddenWordIds: emptyIds(),
      mistakeWordIds: emptyIds(),
      ayahEndWordIds: emptyIds(),
      lastHeard: '',
      mistakeCount: 0,
      revealedCount: 0,
    }));
  }, []);

  const loadPage = useCallback(
    async (page: number): Promise<boolean | null> => {
      const request = { page };
      pageLoadRef.current = request;
      const nextLayout = await loadPageLayout(page);
      if (pageLoadRef.current !== request) return null;
      pageLoadRef.current = null;
      if (!nextLayout) return false;
      pageRef.current = page;
      matcherRef.current = new HifzWordMatcher(
        HifzWordMatcher.fromLayout(nextLayout)
      );
      setLayout(nextLayout);
      publishMatcher();
      return true;
    },
    [publishMatcher]
  );

  const seekMatcherTo = useCallback((surah: number, ayah: number) => {
    const matcher = matcherRef.current;
    if (!matcher) return;
    for (let i = 0; i < matcher.words.length; i++) {
      const w = matcher.words[i].word;
      if (w.surah === surah && w.ayah === ayah) {
        for (let j = 0; j < i; j++) {
          if (!matcher.words[j].isBasmala) {
            matcher.words[j].status = 'revealed';
          }
        }
        matcher.cursor = i;
        return;
      }
    }
  }, []);

  const advancePage = useCallback(async () => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    try {
      const current = optsRef.current.getCurrentPage();
      if (current >= LAST_PAGE) {
        await stopSessionRef.current();
        return;
      }
      const next = current + 1;
      optsRef.current.onGoToPage(next);
      const ok = await loadPage(next);
      if (ok === false) {
        await failSession('لا توجد بيانات كلمات لهذه الصفحة');
      }
    } finally {
      advancingRef.current = false;
    }
  }, [failSession, loadPage]);

  const onPartialRef = useRef<(text: string, alts: string[]) => void>(
    () => undefined
  );
  onPartialRef.current = (text: string, alts: string[]) => {
    const matcher = matcherRef.current;
    if (!matcher || pageLoadRef.current || pageRef.current !== optsRef.current.getCurrentPage()) return;
    const best = matcher.pickBestTranscript(alts.length ? alts : [text]);
    matcher.applyPartial(best);
    publishMatcher(best);
  };

  const onUtteranceRef = useRef<(text: string, alts: string[]) => void>(
    () => undefined
  );
  onUtteranceRef.current = (text: string, alts: string[]) => {
    const matcher = matcherRef.current;
    if (!matcher || pageLoadRef.current || pageRef.current !== optsRef.current.getCurrentPage()) return;
    const best = matcher.pickBestTranscript(alts.length ? alts : [text]);
    matcher.commitUtterance(best);
    publishMatcher(best);
    if (matcher.pageComplete) {
      void advancePage();
    }
  };

  const stopSessionRef = useRef(async () => {});
  const stopSession = useCallback(async () => {
    pageLoadRef.current = null;
    await speechRef.current?.stop();
    speechRef.current = null;
    matcherRef.current = null;
    pageRef.current = null;
    setLayout(null);
    setState((prev) => ({
      ...initialHifzState(),
      hideAyahNumbers: prev.hideAyahNumbers,
      startMode: prev.startMode,
      startSurah: prev.startSurah,
      startAyah: prev.startAyah,
    }));
  }, []);
  stopSessionRef.current = stopSession;

  const startSession = useCallback(async () => {
    if (Platform.OS === 'web' || !HifzSpeechSession.isAvailable) {
      setState((prev) => ({
        ...prev,
        active: false,
        phase: 'error',
        errorMessage: 'غير متاح على هذه المنصة',
      }));
      return;
    }

    setState((prev) => ({
      ...prev,
      active: true,
      phase: 'preparing',
      errorMessage: null,
      hiddenWordIds: emptyIds(),
      mistakeWordIds: emptyIds(),
      ayahEndWordIds: emptyIds(),
      lastHeard: '',
      mistakeCount: 0,
      revealedCount: 0,
    }));

    try {
      const granted = await HifzSpeechSession.requestPermission();
      if (!granted) {
        await failSession('يلزم إذن الميكروفون لبدء مساعد الحفظ');
        return;
      }

      let page = optsRef.current.getCurrentPage();
      const mode = stateRef.current.startMode;
      if (mode === 'surahAyah') {
        const hits = await searchAyahs(
          `${stateRef.current.startSurah}:${stateRef.current.startAyah}`,
          1
        );
        if (hits.length > 0) {
          const resolved = Math.max(
            FIRST_PAGE,
            Math.min(LAST_PAGE, hits[0].page)
          );
          if (resolved !== page) {
            page = resolved;
            optsRef.current.onGoToPage(page);
          }
        }
      }

      const loaded = await loadPage(page);
      if (loaded === null) return;
      if (loaded === false) {
        await failSession('لا توجد بيانات كلمات لهذه الصفحة');
        return;
      }

      if (mode === 'surahAyah') {
        seekMatcherTo(stateRef.current.startSurah, stateRef.current.startAyah);
        publishMatcher();
      }

      await speechRef.current?.stop();
      const speech = new HifzSpeechSession({
        onUtterance: (text, alts) => onUtteranceRef.current(text, alts),
        onPartialUtterance: (text, alts) => onPartialRef.current(text, alts),
        getContextualStrings: () => matcherRef.current?.upcomingPhrases(24) ?? [],
        onError: (message) => {
          void failSession(message);
        },
      });
      speechRef.current = speech;
      await speech.start();
      setState((prev) => ({ ...prev, phase: 'listening' }));
    } catch (err) {
      const msg =
        err instanceof Error && err.message.toLowerCase().includes('permission')
          ? 'يلزم إذن الميكروفون لبدء مساعد الحفظ'
          : 'تعذّر تجهيز مساعد الحفظ';
      await failSession(msg);
    }
  }, [failSession, loadPage, publishMatcher, seekMatcherTo]);

  const onReadingPageChanged = useCallback(
    async (page: number) => {
      if (!stateRef.current.active || stateRef.current.phase !== 'listening') {
        return;
      }
      if (pageLoadRef.current?.page === page) return;
      if (pageRef.current === page) {
        // L'utilisateur est revenu à la page déjà masquée pendant un chargement.
        pageLoadRef.current = null;
        return;
      }
      const ok = await loadPage(page);
      if (ok === false) {
        await failSession('لا توجد بيانات كلمات لهذه الصفحة');
      }
    },
    [failSession, loadPage]
  );

  const setStartMode = useCallback((mode: HifzStartMode) => {
    setState((prev) => ({ ...prev, startMode: mode }));
  }, []);

  const setHideAyahNumbers = useCallback((value: boolean) => {
    setState((prev) => ({ ...prev, hideAyahNumbers: value }));
  }, []);

  const setStartSurahAyah = useCallback((surah: number, ayah: number) => {
    setState((prev) => ({ ...prev, startSurah: surah, startAyah: ayah }));
  }, []);

  return {
    state,
    layout,
    setStartMode,
    setHideAyahNumbers,
    setStartSurahAyah,
    startSession,
    stopSession,
    onReadingPageChanged,
  };
}
