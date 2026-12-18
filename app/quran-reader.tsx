import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Href, router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Alert,
  I18nManager,
  LayoutChangeEvent,
  StyleSheet,
  ToastAndroid,
  Platform,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { surahForPage } from '@/data/catalog';
import { AudioProgressBar } from '@/lib/quran-reader/components/AudioProgressBar';
import { HighlightOverlay } from '@/lib/quran-reader/components/HighlightOverlay';
import { HifzMaskOverlay } from '@/lib/quran-reader/components/HifzMaskOverlay';
import { HifzSessionBar } from '@/lib/quran-reader/components/HifzSessionBar';
import { HifzSetupSheet } from '@/lib/quran-reader/components/HifzSetupSheet';
import { IndexSheet } from '@/lib/quran-reader/components/IndexSheet';
import { ListeningSheet } from '@/lib/quran-reader/components/ListeningSheet';
import { MenuSheet } from '@/lib/quran-reader/components/MenuSheet';
import {
  MushafPageCurl,
  MushafPageCurlHandle,
} from '@/lib/quran-reader/components/MushafPageCurl';
import { SavePageDialog } from '@/lib/quran-reader/components/SavePageDialog';
import { SavedPagesSheet } from '@/lib/quran-reader/components/SavedPagesSheet';
import { SearchSheet } from '@/lib/quran-reader/components/SearchSheet';
import { QuranAppBar } from '@/lib/quran-reader/components/QuranAppBar';
import { QuranBottomPanel } from '@/lib/quran-reader/components/QuranBottomPanel';
import { QuranChromeBar } from '@/lib/quran-reader/components/QuranChromeBar';
import { useHifzSession } from '@/lib/quran-reader/hifz/useHifzSession';
import {
  FIRST_PAGE,
  LAST_READ_KEY,
  READING_REMINDER_KEY,
} from '@/lib/quran-reader/constants';
import type { TalqinConfig } from '@/lib/quran-reader/audio/talqin';
import { useAudioPlayer } from '@/lib/quran-reader/hooks/useAudioPlayer';
import type { AyahSearchHit, SearchHighlight } from '@/lib/quran-reader/search/types';
import {
  isPageBookmarked,
  loadSavedPages,
  removeSavedPages,
  SavedPage,
  updateSavedPage,
  upsertSavedPage,
} from '@/lib/quran-reader/storage/savedPages';
import {
  appearanceFromStorage,
  mushafBackground,
  PAGE_APPEARANCE_KEY,
  PageAppearance,
} from '@/lib/quran-reader/theme/pageAppearance';
import { applyReadingSystemUi } from '@/lib/quran-reader/theme/readingSystemUi';
import { allQuranPages, getCurrentSurah } from '@/lib/quran-reader/utils';
import { loadPageLayout } from '@/lib/quran-reader/word-data/mushafWordRepository';
import type { MushafWordLayout } from '@/lib/quran-reader/word-data/types';
import { surahStartPages } from '@/lib/quran-reader/surahStartPages';

function indexForPage(pageNum: number): number {
  return allQuranPages.findIndex((p) => p.number === pageNum);
}

export default function QuranReaderScreen() {
  const { id, page } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const curlRef = useRef<MushafPageCurlHandle>(null);
  const currentPageRef = useRef(FIRST_PAGE);
  const wakeLockTag = useId();

  const getStartIndex = () => {
    if (page) {
      const idx = indexForPage(Number(page));
      if (idx !== -1) return idx;
    }
    const surahId = Number(id) || 1;
    const startPage = surahStartPages[surahId];
    if (startPage) {
      const idx = indexForPage(startPage);
      if (idx !== -1) return idx;
    }
    return 0;
  };

  const finalStartIndex = getStartIndex();

  // L'export statique Web ne connaît pas la query string. Appliquer le lien
  // après l'hydratation, sans enregistrer la première page en attendant.
  const [selectedPageIndex, setCurrentPageIndex] = useState<number | null>(
    Platform.OS === 'web' ? null : finalStartIndex
  );
  const currentPageIndex = selectedPageIndex ?? 0;
  useEffect(() => {
    if (Platform.OS === 'web') setCurrentPageIndex(finalStartIndex);
  }, [finalStartIndex]);
  const currentPage = allQuranPages[currentPageIndex]?.number ?? FIRST_PAGE;

  const [chromeVisible, setChromeVisible] = useState(true);
  const [pageAppearance, setPageAppearance] = useState<PageAppearance>('normal');
  const [readingReminder, setReadingReminder] = useState(false);
  const [savedPages, setSavedPages] = useState<SavedPage[]>([]);

  const [menuVisible, setMenuVisible] = useState(false);
  const [indexVisible, setIndexVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [savedVisible, setSavedVisible] = useState(false);
  const [saveDialogVisible, setSaveDialogVisible] = useState(false);
  const [editingSaved, setEditingSaved] = useState<SavedPage | null>(null);
  const [listeningSheetVisible, setListeningSheetVisible] = useState(false);
  const [listeningInitialScreen, setListeningInitialScreen] = useState<
    'main' | 'talqin'
  >('main');
  const [hifzSetupVisible, setHifzSetupVisible] = useState(false);

  const [searchHighlight, setSearchHighlight] = useState<SearchHighlight | null>(null);
  const [wordLayout, setWordLayout] = useState<MushafWordLayout | null>(null);
  const [audioHighlight, setAudioHighlight] = useState<SearchHighlight | null>(null);

  currentPageRef.current = currentPage;

  const jumpToPage = useCallback((pageNum: number, keepHighlight = false) => {
    const idx = indexForPage(pageNum);
    if (idx === -1) return;
    if (!keepHighlight) {
      setSearchHighlight(null);
      setAudioHighlight(null);
    }
    setCurrentPageIndex(idx);
  }, []);

  const audio = useAudioPlayer({
    getCurrentPage: () => currentPageRef.current,
    onHighlightAyah: (surah, ayah) => {
      setSearchHighlight(null);
      setAudioHighlight({ wordIds: [], surah, ayah });
    },
    onClearHighlight: () => setAudioHighlight(null),
    onGoToPage: (pageNum) => jumpToPage(pageNum, true),
  });

  const hifz = useHifzSession({
    getCurrentPage: () => currentPageRef.current,
    onGoToPage: (pageNum) => jumpToPage(pageNum, true),
  });

  const activeHighlight = audioHighlight ?? searchHighlight;
  const showHifzBar = hifz.state.active;
  const showAudioBar = !hifz.state.active && audio.panelVisible;

  const currentSurah = getCurrentSurah(currentPage);
  const surahNameAr = currentSurah?.name_ar ?? surahForPage(currentPage).nameAr;

  const bookmarked = isPageBookmarked(savedPages, currentPage);
  const bg = mushafBackground(pageAppearance);
  const [mushafSize, setMushafSize] = useState({ width, height: Math.max(120, height * 0.7) });

  const onMushafLayout = useCallback((e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (w > 0 && h > 0) {
      setMushafSize((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    }
  }, []);

  const persistLastPage = useCallback(async (pageNum: number) => {
    await AsyncStorage.setItem(LAST_READ_KEY, String(pageNum));
  }, []);

  useEffect(() => {
    (async () => {
      const [appearance, reminder, saved] = await Promise.all([
        AsyncStorage.getItem(PAGE_APPEARANCE_KEY),
        AsyncStorage.getItem(READING_REMINDER_KEY),
        loadSavedPages(),
      ]);
      setPageAppearance(appearanceFromStorage(appearance));
      setReadingReminder(reminder === '1');
      setSavedPages(saved);
    })();

    if (I18nManager.isRTL) {
      I18nManager.forceRTL(false);
      I18nManager.allowRTL(false);
    }

    const wakeLock = activateKeepAwakeAsync(wakeLockTag).then(
      () => true,
      () => false
    );
    return () => {
      void wakeLock.then((active) => {
        if (active) return deactivateKeepAwake(wakeLockTag);
      }).catch(() => undefined);
    };
  }, [wakeLockTag]);

  // Barres système Android (comme Flutter readingSystemUi).
  useEffect(() => {
    void applyReadingSystemUi({
      chromeVisible,
      appearance: pageAppearance,
    });
  }, [chromeVisible, pageAppearance]);

  useEffect(() => {
    if (selectedPageIndex !== null) void persistLastPage(currentPage);
  }, [currentPage, selectedPageIndex, persistLastPage]);

  const onHifzPageChanged = hifz.onReadingPageChanged;
  useEffect(() => {
    void onHifzPageChanged(currentPage);
  }, [currentPage, hifz.state.phase, onHifzPageChanged]);

  useEffect(() => {
    let cancelled = false;
    if (!activeHighlight) {
      setWordLayout(null);
      return;
    }
    (async () => {
      const layout = await loadPageLayout(currentPage);
      if (!cancelled) setWordLayout(layout);
    })();
    return () => {
      cancelled = true;
    };
  }, [currentPage, activeHighlight]);

  const goToSearchHit = useCallback((hit: AyahSearchHit) => {
    setAudioHighlight(null);
    setSearchHighlight({
      wordIds: hit.wordIds,
      surah: hit.surah,
      ayah: hit.sourceAyah,
    });
    jumpToPage(hit.page, true);
  }, [jumpToPage]);

  const goNext = () => curlRef.current?.next();
  const goPrev = () => curlRef.current?.previous();

  const reportAudioError = (err: unknown) => {
    Alert.alert('خطأ', err instanceof Error ? err.message : 'فشل تشغيل الملف الصوتي');
  };

  const runPlayPage = useCallback(async () => {
    try {
      await audio.playPage();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'فشل تشغيل الملف الصوتي';
      Alert.alert('خطأ', msg);
    }
  }, [audio]);

  const runPlayContinuous = useCallback(async () => {
    try {
      await audio.playContinuous();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'فشل تشغيل الملف الصوتي';
      Alert.alert('خطأ', msg);
    }
  }, [audio]);

  const runPlayTalqin = useCallback(
    async (config: TalqinConfig) => {
      try {
        if (hifz.state.active) {
          await hifz.stopSession();
        }
        await audio.playTalqin(config);
      } catch (error: unknown) {
        const msg =
          error instanceof Error ? error.message : 'فشل تشغيل التلقين';
        Alert.alert('خطأ', msg);
      }
    },
    [audio, hifz]
  );

  const changeAppearance = async (v: PageAppearance) => {
    setPageAppearance(v);
    await AsyncStorage.setItem(PAGE_APPEARANCE_KEY, v);
  };

  const changeReminder = async (v: boolean) => {
    setReadingReminder(v);
    await AsyncStorage.setItem(READING_REMINDER_KEY, v ? '1' : '0');
  };

  const chromeTop = insets.top;
  const chromeBottom = Math.max(insets.bottom, 8);

  const onPageIndexChange = useCallback(
    (index: number) => {
      setCurrentPageIndex(index);
      if (!audio.isActive) {
        setSearchHighlight(null);
        setAudioHighlight(null);
      }
    },
    [audio.isActive]
  );

  const onMushafTap = useCallback(() => {
    if (searchHighlight && !audio.isActive) {
      setSearchHighlight(null);
      return;
    }
    setChromeVisible((v) => !v);
  }, [searchHighlight, audio.isActive]);

  const renderHifzMask = (page: number) => {
    if (hifz.layout?.page !== page) {
      // Garder le texte couvert pendant le pli et le chargement du masque.
      return <View style={[StyleSheet.absoluteFillObject, { backgroundColor: bg }]} />;
    }

    return (
      <HifzMaskOverlay
        layout={hifz.layout}
        width={mushafSize.width}
        height={mushafSize.height}
        hiddenWordIds={hifz.state.hiddenWordIds}
        mistakeWordIds={hifz.state.mistakeWordIds}
        hideAyahNumbers={hifz.state.hideAyahNumbers}
        appearance={pageAppearance}
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      {chromeVisible ? (
        <QuranChromeBar paddingTop={chromeTop}>
          <QuranAppBar
            onMenu={() => setMenuVisible(true)}
            onSearch={() => setSearchVisible(true)}
            onAudio={() => {
              if (hifz.state.active) {
                void hifz.stopSession();
              }
              setListeningInitialScreen('main');
              setListeningSheetVisible(true);
            }}
          />
        </QuranChromeBar>
      ) : (
        <View style={{ height: chromeTop }} />
      )}

      <View style={styles.mushafArea} onLayout={onMushafLayout}>
        <MushafPageCurl
          ref={curlRef}
          pages={allQuranPages}
          pageIndex={currentPageIndex}
          width={mushafSize.width}
          height={mushafSize.height}
          appearance={pageAppearance}
          onPageIndexChange={onPageIndexChange}
          onTap={onMushafTap}
          renderPageOverlay={
            hifz.state.active && hifz.state.phase !== 'error' ? renderHifzMask : undefined
          }
          overlay={activeHighlight && !hifz.state.active ? (
            <HighlightOverlay
              layout={wordLayout?.page === currentPage ? wordLayout : null}
              wordIds={activeHighlight.wordIds}
              surah={activeHighlight.surah}
              ayah={activeHighlight.ayah}
              width={mushafSize.width}
              height={mushafSize.height}
            />
          ) : null}
        />
      </View>

      {chromeVisible ? (
        <QuranChromeBar paddingBottom={chromeBottom}>
          <QuranBottomPanel
            surahNameAr={surahNameAr}
            currentPage={currentPage}
            isBookmarked={bookmarked}
            hasSavedPage={savedPages.length > 0}
            onPreviousPage={goPrev}
            onNextPage={goNext}
            onPageChanged={jumpToPage}
            onIndex={() => setIndexVisible(true)}
            onBookmark={() => {
              setEditingSaved(null);
              setSaveDialogVisible(true);
            }}
            onSaved={() => setSavedVisible(true)}
            onTalqin={() => {
              if (hifz.state.active) {
                void hifz.stopSession();
              }
              setListeningInitialScreen('talqin');
              setListeningSheetVisible(true);
            }}
          />
        </QuranChromeBar>
      ) : (
        <View style={{ height: chromeBottom }} />
      )}

      {showAudioBar ? (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
          <AudioProgressBar
            progress={audio.progress}
            isPlaying={audio.isPlaying}
            isLoading={audio.isLoading}
            isError={audio.status === 'error'}
            surah={audio.surah}
            ayah={audio.ayah}
            reciter={audio.reciter}
            speed={audio.speed}
            repeatAyah={audio.repeatAyah}
            talqinActive={audio.talqinActive}
            talqinPhase={audio.talqinPhase}
            talqinGapRemainingMs={audio.talqinGapRemainingMs}
            talqinPassageLen={audio.talqinPassageLen}
            talqinCycle={audio.talqinCycle}
            talqinRepeatTotal={audio.talqinRepeatTotal}
            onSeekProgress={(progress) => {
              void audio.seekProgress(progress).catch(reportAudioError);
            }}
            onPlayPause={() => {
              void audio.togglePlayPause().catch(reportAudioError);
            }}
            onStop={() => {
              void audio.stop();
            }}
            onNextAyah={() => {
              void audio.nextAyah().catch(reportAudioError);
            }}
            onPreviousAyah={() => {
              void audio.previousAyah().catch(reportAudioError);
            }}
            onToggleRepeat={audio.toggleRepeatAyah}
            onCycleSpeed={() => {
              void audio.cycleSpeed();
            }}
          />
        </View>
      ) : null}

      {showHifzBar ? (
        <HifzSessionBar
          state={hifz.state}
          onStop={() => {
            void hifz.stopSession();
          }}
          onRetry={() => {
            void hifz.stopSession().then(() => setHifzSetupVisible(true));
          }}
        />
      ) : null}

      <MenuSheet
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        readingReminder={readingReminder}
        onReadingReminderChange={changeReminder}
        pageAppearance={pageAppearance}
        onPageAppearanceChange={changeAppearance}
        onOpenAdkar={() => {
          setMenuVisible(false);
          router.push('/adkar' as Href);
        }}
        onOpenHifz={() => {
          setMenuVisible(false);
          setHifzSetupVisible(true);
        }}
        onSoon={(label) => {
          setMenuVisible(false);
          Alert.alert(label, 'قريباً');
        }}
      />

      <HifzSetupSheet
        visible={hifzSetupVisible}
        state={hifz.state}
        onClose={() => setHifzSetupVisible(false)}
        onStartModeChange={hifz.setStartMode}
        onHideAyahNumbersChange={hifz.setHideAyahNumbers}
        onStartSurahAyahChange={hifz.setStartSurahAyah}
        onStart={() => {
          setHifzSetupVisible(false);
          void audio.stop();
          setAudioHighlight(null);
          void hifz.startSession();
        }}
      />

      <SearchSheet
        visible={searchVisible}
        onClose={() => setSearchVisible(false)}
        onOpenAyah={goToSearchHit}
        onOpenSurah={(surah) => {
          setSearchHighlight(null);
          jumpToPage(surah.startPage);
        }}
      />

      <IndexSheet
        visible={indexVisible}
        onClose={() => setIndexVisible(false)}
        onGoToPage={jumpToPage}
      />

      <SavedPagesSheet
        visible={savedVisible}
        pages={savedPages}
        onClose={() => setSavedVisible(false)}
        onOpenPage={jumpToPage}
        onEdit={(entry) => {
          setEditingSaved(entry);
          setSaveDialogVisible(true);
        }}
        onDeleteMany={async (ids) => {
          const next = await removeSavedPages(ids);
          setSavedPages(next);
        }}
      />

      <SavePageDialog
        visible={saveDialogVisible}
        page={editingSaved?.page ?? currentPage}
        editing={editingSaved}
        onClose={() => {
          setSaveDialogVisible(false);
          setEditingSaved(null);
        }}
        onSave={async (name) => {
          if (editingSaved) {
            const next = await updateSavedPage(editingSaved.id, name, editingSaved.page);
            setSavedPages(next);
          } else {
            const result = await upsertSavedPage(currentPage, name);
            setSavedPages(result.pages);
            if (result.replaced) {
              const msg = `تم تحديث «${result.page.name}» → الصفحة ${result.page.page}`;
              if (Platform.OS === 'android') {
                ToastAndroid.show(msg, ToastAndroid.SHORT);
              } else {
                Alert.alert('حفظ الصفحة', msg);
              }
            }
          }
          setSaveDialogVisible(false);
          setEditingSaved(null);
        }}
      />

      <ListeningSheet
        visible={listeningSheetVisible}
        initialScreen={listeningInitialScreen}
        currentPage={currentPage}
        surah={audio.surah}
        ayah={audio.ayah}
        reciter={audio.reciter}
        onClose={() => {
          setListeningSheetVisible(false);
          setListeningInitialScreen('main');
        }}
        onPlayPage={() => {
          void runPlayPage();
        }}
        onPlayContinuous={() => {
          void runPlayContinuous();
        }}
        onPlayTalqin={(config) => {
          void runPlayTalqin(config);
        }}
        onSelectReciter={(id) => {
          void audio.setReciterId(id);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, direction: 'ltr' },
  mushafArea: { flex: 1, width: '100%' },
});
