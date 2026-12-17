import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { catalogSurahs } from '@/data/catalog';
import type { Reciter } from '../reciters';
import { AppColors } from '../theme/appColors';

const BAR_APPROX_HEIGHT = 150;
const MARGIN = 16;

type Props = {
  progress: number;
  isPlaying: boolean;
  isLoading: boolean;
  isError?: boolean;
  surah: number;
  ayah: number;
  reciter: Reciter;
  speed: number;
  repeatAyah: boolean;
  talqinActive?: boolean;
  talqinPhase?: 'playing' | 'gap' | null;
  talqinGapRemainingMs?: number;
  talqinPassageLen?: number;
  talqinCycle?: number;
  /** 0 = répétition continue. */
  talqinRepeatTotal?: number;
  onSeekProgress: (progress: number) => void;
  onPlayPause: () => void;
  onStop: () => void;
  onNextAyah: () => void;
  onPreviousAyah: () => void;
  onToggleRepeat: () => void;
  onCycleSpeed: () => void;
};

function speedLabel(speed: number): string {
  if (Math.abs(speed - 1) < 0.01) return '1x';
  if (speed === Math.round(speed)) return `${Math.round(speed)}x`;
  return `${speed}x`;
}

/** Lecteur flottant — aligné sur quran_app AudioBar (progress ayah). */
function formatGap(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s} ث`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function AudioProgressBar({
  progress,
  isPlaying,
  isLoading,
  isError,
  surah,
  ayah,
  reciter,
  speed,
  repeatAyah,
  talqinActive = false,
  talqinPhase = null,
  talqinGapRemainingMs = 0,
  talqinPassageLen = 0,
  talqinCycle = 0,
  talqinRepeatTotal = 0,
  onSeekProgress,
  onPlayPause,
  onStop,
  onNextAyah,
  onPreviousAyah,
  onToggleRepeat,
  onCycleSpeed,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [isDragging, setIsDragging] = useState(false);
  const [dragProgress, setDragProgress] = useState(0);
  const progressBarRef = useRef<View>(null);
  const barWidth = Math.max(screenWidth - 2 * MARGIN, 200);

  const [hasUserMovedBar, setHasUserMovedBar] = useState(false);
  const getBottomY = () =>
    Math.max(0, screenHeight - BAR_APPROX_HEIGHT - MARGIN - Math.max(insets.bottom, 0));
  const [position, setPosition] = useState(() => ({ x: MARGIN, y: 0 }));
  const positionRef = useRef(position);
  positionRef.current = position;
  const dragStartPosition = useRef({ x: MARGIN, y: 0 });

  React.useEffect(() => {
    if (!hasUserMovedBar) {
      const y = getBottomY();
      setPosition({ x: MARGIN, y });
      dragStartPosition.current = { x: MARGIN, y };
    }
  }, [screenHeight, insets.bottom, hasUserMovedBar]);

  const displayProgress = isDragging ? dragProgress : progress * 100;
  const surahMeta = catalogSurahs.find((s) => s.id === surah);

  const updateSeekPosition = (pageX: number, shouldSeek = false) => {
    if (!progressBarRef.current) return;
    progressBarRef.current.measure((_fx, _fy, width, _h, px) => {
      const relative = Math.max(0, Math.min(1, (pageX - px) / width));
      setDragProgress(relative * 100);
      if (shouldSeek) onSeekProgress(relative);
    });
  };

  const seekPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10,
      onPanResponderGrant: (e) => {
        setIsDragging(true);
        updateSeekPosition(e.nativeEvent.pageX, false);
      },
      onPanResponderMove: (e) => updateSeekPosition(e.nativeEvent.pageX, false),
      onPanResponderRelease: (e) => {
        updateSeekPosition(e.nativeEvent.pageX, true);
        setIsDragging(false);
      },
      onPanResponderTerminate: (e) => {
        updateSeekPosition(e.nativeEvent.pageX, true);
        setIsDragging(false);
      },
    })
  ).current;

  const moveBarPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragStartPosition.current = positionRef.current;
      },
      onPanResponderMove: (_, g) => {
        setHasUserMovedBar(true);
        const start = dragStartPosition.current;
        setPosition({
          x: Math.max(0, Math.min(screenWidth - barWidth, start.x + g.dx)),
          y: Math.max(0, Math.min(screenHeight - BAR_APPROX_HEIGHT, start.y + g.dy)),
        });
      },
      onPanResponderRelease: () => {
        dragStartPosition.current = positionRef.current;
      },
    })
  ).current;

  const containerStyle = hasUserMovedBar
    ? { left: position.x, top: position.y, width: barWidth }
    : {
        bottom: MARGIN + Math.max(insets.bottom, 0),
        left: MARGIN,
        right: MARGIN,
      };

  return (
    <View
      style={[
        styles.container,
        containerStyle,
        isError && styles.containerError,
      ]}
      onStartShouldSetResponder={() => true}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <View style={styles.header} {...moveBarPan.panHandlers}>
        <View style={styles.headerText}>
          <Text style={[styles.reciter, isError && styles.errorText]} allowFontScaling={false}>
            {isError
              ? 'تعذّر تشغيل التلاوة'
              : talqinPhase === 'gap'
                ? 'كرّر الآن خلف القارئ'
                : talqinActive
                  ? talqinRepeatTotal > 0
                    ? `تكرار للحفظ · ${talqinCycle}/${talqinRepeatTotal}`
                    : `تكرار للحفظ · ${talqinPassageLen} آية`
                  : `القارئ: ${reciter.nameAr}`}
          </Text>
          <Text style={[styles.meta, isError && styles.errorSub]} allowFontScaling={false}>
            {isError
              ? 'تحقق من الاتصال ثم أعد المحاولة'
              : talqinPhase === 'gap'
                ? talqinRepeatTotal > 0
                  ? `المرة ${talqinCycle}/${talqinRepeatTotal} · المتبقي ${formatGap(talqinGapRemainingMs)}`
                  : `الوقت المتبقي ${formatGap(talqinGapRemainingMs)}`
                : `سورة ${surahMeta?.nameAr ?? ''} • الآية ${ayah}`}
          </Text>
        </View>
      </View>

      <View ref={progressBarRef} style={styles.sliderHit} {...seekPan.panHandlers}>
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              { width: `${Math.min(Math.max(displayProgress, 0), 100)}%` },
            ]}
          />
          <View
            style={[
              styles.thumb,
              { left: `${Math.min(Math.max(displayProgress, 0), 100)}%` },
            ]}
          />
        </View>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity onPress={onStop} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="stop" size={26} color={AppColors.headerBlueDark} />
        </TouchableOpacity>

        {/* RTL mushaf : skip_next = ayah précédente visuelle */}
        <TouchableOpacity onPress={onPreviousAyah} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="play-skip-forward" size={26} color={AppColors.headerBlueDark} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onPlayPause}
          disabled={isLoading}
          style={styles.playBtn}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Ionicons
              name={isError ? 'refresh' : isPlaying ? 'pause' : 'play'}
              size={30}
              color="#fff"
            />
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={onNextAyah} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="play-skip-back" size={26} color={AppColors.headerBlueDark} />
        </TouchableOpacity>

        <TouchableOpacity onPress={onToggleRepeat} style={styles.iconBtn} hitSlop={8}>
          <Ionicons
            name={repeatAyah ? 'repeat' : 'repeat-outline'}
            size={24}
            color={repeatAyah ? AppColors.headerBlue : AppColors.headerBlueDark}
          />
        </TouchableOpacity>

        <TouchableOpacity onPress={onCycleSpeed} style={styles.speedBtn} hitSlop={8}>
          <Text style={styles.speedText} allowFontScaling={false}>
            {speedLabel(speed)}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    paddingTop: 10,
    paddingHorizontal: 10,
    paddingBottom: 8,
    borderRadius: 16,
    backgroundColor: '#E8F1FA',
    zIndex: 1000,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  containerError: {
    backgroundColor: '#FFEBEE',
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  headerText: {
    flex: 1,
    alignItems: 'flex-end',
  },
  reciter: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
  },
  meta: {
    fontSize: 12,
    color: '#616161',
    marginTop: 2,
    textAlign: 'right',
  },
  errorText: {
    color: '#B71C1C',
  },
  errorSub: {
    color: '#C62828',
  },
  sliderHit: {
    height: 36,
    justifyContent: 'center',
    marginTop: 2,
  },
  track: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(43,93,182,0.2)',
    position: 'relative',
    overflow: 'visible',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: AppColors.headerBlue,
    borderRadius: 2,
  },
  thumb: {
    position: 'absolute',
    top: -4.5,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: AppColors.headerBlue,
    marginLeft: -6,
  },
  controls: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    marginTop: 2,
  },
  iconBtn: {
    padding: 6,
  },
  playBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: AppColors.headerBlue,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  speedBtn: {
    minWidth: 40,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  speedText: {
    fontSize: 14,
    fontWeight: '700',
    color: AppColors.headerBlueDark,
  },
});
