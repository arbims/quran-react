import { Image } from 'expo-image';
import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  SharedValue,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { mushafBackground, PageAppearance } from '../theme/pageAppearance';
import { QuranPage } from '../types';
import { MushafPageImage } from './MushafPageImage';

/** Aligné sur quran_app MushafCurlStyle. */
const CURL_RADIUS = 0.085;
const COMMIT_THRESHOLD = 0.28;
const COMMIT_VELOCITY = 420;
const FLIP_MS = 420;

export type MushafPageCurlHandle = {
  next: () => void;
  previous: () => void;
};

type Props = {
  pages: QuranPage[];
  pageIndex: number;
  width: number;
  height: number;
  appearance?: PageAppearance;
  onPageIndexChange: (index: number) => void;
  onTap?: () => void;
  overlay?: React.ReactNode;
};

const PageImage = memo(function PageImage({
  page,
  appearance,
}: {
  page: QuranPage;
  appearance: PageAppearance;
}) {
  return (
    <View style={styles.fill} collapsable={false}>
      <MushafPageImage
        source={page.source}
        appearance={appearance}
        contentFit="fill"
        recyclingKey={`mushaf-${page.number}`}
      />
    </View>
  );
});

/**
 * Une page montée en permanence tant qu’elle reste dans la fenêtre ±1.
 * key={page.number} côté parent → au swipe N→N+1, la destination ne remount pas
 * (comme le ui.Image Dart déjà en cache).
 */
const CurlPageLayer = memo(function CurlPageLayer({
  page,
  pageIdx,
  width,
  height,
  appearance,
  progress,
  direction,
  flipping,
  anchorSV,
  widthSV,
}: {
  page: QuranPage;
  pageIdx: number;
  width: number;
  height: number;
  appearance: PageAppearance;
  progress: SharedValue<number>;
  direction: SharedValue<0 | 1 | -1>;
  flipping: SharedValue<boolean>;
  anchorSV: SharedValue<number>;
  widthSV: SharedValue<number>;
}) {
  const clipStyle = useAnimatedStyle(() => {
    const anchor = anchorSV.value;
    const w = Math.max(widthSV.value, 1);
    const dir = direction.value;
    const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
    const left = curlX * w;
    const clipW = Math.max(0, w - left);

    // Idle : courant plein écran ; voisins gardés peints dessous (pas opacity:0).
    if (!flipping.value || dir === 0) {
      if (pageIdx === anchor) {
        return {
          left: 0,
          width: w,
          opacity: 1,
          zIndex: 3,
        };
      }
      if (pageIdx === anchor + 1) {
        return {
          left: 0,
          width: w,
          opacity: 1,
          zIndex: 0,
        };
      }
      if (pageIdx === anchor - 1) {
        return {
          left: 0,
          width: 0,
          opacity: 1,
          zIndex: 0,
        };
      }
      return { left: 0, width: 0, opacity: 1, zIndex: 0 };
    }

    // Avant : ancre se replie, ancre+1 dessous.
    if (dir === 1) {
      if (pageIdx === anchor + 1) {
        return { left: 0, width: w, opacity: 1, zIndex: 0 };
      }
      if (pageIdx === anchor) {
        return { left, width: clipW, opacity: 1, zIndex: 3 };
      }
      return { left: 0, width: 0, opacity: 1, zIndex: 0 };
    }

    // Arrière : ancre-1 se replie, ancre dessous.
    if (pageIdx === anchor) {
      return { left: 0, width: w, opacity: 1, zIndex: 1 };
    }
    if (pageIdx === anchor - 1) {
      return { left, width: clipW, opacity: 1, zIndex: 3 };
    }
    return { left: 0, width: 0, opacity: 1, zIndex: 0 };
  });

  const innerStyle = useAnimatedStyle(() => {
    const anchor = anchorSV.value;
    const dir = direction.value;
    const isFront =
      flipping.value &&
      ((dir === 1 && pageIdx === anchor) ||
        (dir === -1 && pageIdx === anchor - 1));
    if (!isFront) {
      return { transform: [{ translateX: 0 }] };
    }
    const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
    return { transform: [{ translateX: -curlX * widthSV.value }] };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.frontClip, clipStyle]}
    >
      <Animated.View style={[{ width, height }, innerStyle]}>
        <PageImage page={page} appearance={appearance} />
      </Animated.View>
    </Animated.View>
  );
});

export const MushafPageCurl = forwardRef<MushafPageCurlHandle, Props>(
  function MushafPageCurl(
    {
      pages,
      pageIndex,
      width,
      height,
      appearance = 'normal',
      onPageIndexChange,
      onTap,
      overlay,
    },
    ref
  ) {
    const bg = mushafBackground(appearance);
    const progress = useSharedValue(0);
    const direction = useSharedValue<0 | 1 | -1>(0);
    const dragStartProgress = useSharedValue(0);
    const flipping = useSharedValue(false);
    const scale = useSharedValue(1);
    const scaleStart = useSharedValue(1);
    const pageIndexSV = useSharedValue(pageIndex);
    const pageCountSV = useSharedValue(pages.length);
    const widthSV = useSharedValue(width);
    /** Ancre du pli (index figé pendant le geste), comme pageIndex Dart. */
    const anchorSV = useSharedValue(pageIndex);

    const current = pages[pageIndex];

    // Fenêtre ±1 : l’intersection au changement d’index garde la destination montée.
    const windowIndices = useMemo(() => {
      const out: number[] = [];
      for (let i = pageIndex - 1; i <= pageIndex + 1; i++) {
        if (i >= 0 && i < pages.length) out.push(i);
      }
      return out;
    }, [pageIndex, pages.length]);

    // Prefetch voisinage (équivalent cacheRadius Dart).
    useEffect(() => {
      for (let o = -2; o <= 2; o++) {
        const page = pages[pageIndex + o];
        if (page) {
          void Image.prefetch(page.source).catch(() => undefined);
        }
      }
    }, [pageIndex, pages]);

    useEffect(() => {
      scale.value = 1;
    }, [pageIndex, scale]);

    useLayoutEffect(() => {
      pageIndexSV.value = pageIndex;
      pageCountSV.value = pages.length;
      widthSV.value = width;
      // Ne pas écraser l’ancre pendant un pli en cours.
      if (!flipping.value) {
        anchorSV.value = pageIndex;
        direction.value = 0;
        progress.value = 0;
      }
    }, [
      pageIndex,
      pages.length,
      width,
      flipping,
      anchorSV,
      direction,
      progress,
      pageIndexSV,
      pageCountSV,
      widthSV,
    ]);

    const finishFlip = useCallback(
      (commit: boolean, dir: 1 | -1, fromIndex: number) => {
        if (!commit) {
          flipping.value = false;
          direction.value = 0;
          progress.value = 0;
          anchorSV.value = fromIndex;
          return;
        }
        const nextIndex = dir === 1 ? fromIndex + 1 : fromIndex - 1;
        if (nextIndex < 0 || nextIndex >= pages.length) {
          flipping.value = false;
          direction.value = 0;
          progress.value = 0;
          anchorSV.value = fromIndex;
          return;
        }
        // Ordre Dart _finishFlip : ancre = destination, idle, puis notify.
        // La page destination est déjà peinte (même key) → pas de frame vide.
        anchorSV.value = nextIndex;
        flipping.value = false;
        direction.value = 0;
        progress.value = 0;
        onPageIndexChange(nextIndex);
      },
      [flipping, direction, progress, anchorSV, pages.length, onPageIndexChange]
    );

    const settle = useCallback(
      (commit: boolean, dir: 1 | -1, fromIndex: number) => {
        const goingForward = dir === 1;
        const target = commit === goingForward ? 1 : 0;
        const distance = Math.abs(target - progress.value);
        if (distance < 0.001) {
          finishFlip(commit, dir, fromIndex);
          return;
        }
        progress.value = withTiming(
          target,
          {
            duration: Math.max(60, FLIP_MS * distance),
            easing: Easing.out(Easing.cubic),
          },
          (finished) => {
            if (finished) runOnJS(finishFlip)(commit, dir, fromIndex);
          }
        );
      },
      [progress, finishFlip]
    );

    const animateFlip = useCallback(
      (dir: 1 | -1) => {
        if (flipping.value) return;
        if (dir === 1 && pageIndex >= pages.length - 1) return;
        if (dir === -1 && pageIndex <= 0) return;
        const fromIndex = pageIndex;
        anchorSV.value = fromIndex;
        flipping.value = true;
        direction.value = dir;
        progress.value = dir === 1 ? 0 : 1;
        dragStartProgress.value = progress.value;
        progress.value = withTiming(
          dir === 1 ? 1 : 0,
          { duration: FLIP_MS, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) runOnJS(finishFlip)(true, dir, fromIndex);
          }
        );
      },
      [
        flipping,
        direction,
        progress,
        dragStartProgress,
        anchorSV,
        pageIndex,
        pages.length,
        finishFlip,
      ]
    );

    useImperativeHandle(
      ref,
      () => ({
        next: () => animateFlip(1),
        previous: () => animateFlip(-1),
      }),
      [animateFlip]
    );

    const handleTap = useCallback(() => {
      onTap?.();
    }, [onTap]);

    const pan = useMemo(
      () =>
        Gesture.Pan()
          .activeOffsetX([-8, 8])
          .failOffsetY([-32, 32])
          .onUpdate((e) => {
            'worklet';
            const w = Math.max(widthSV.value, 1);
            if (!flipping.value) {
              if (Math.abs(e.translationX) < 1.5) return;
              const dir: 1 | -1 = e.translationX > 0 ? 1 : -1;
              const idx = pageIndexSV.value;
              if (dir === 1 && idx >= pageCountSV.value - 1) return;
              if (dir === -1 && idx <= 0) return;
              anchorSV.value = idx;
              flipping.value = true;
              direction.value = dir;
              progress.value = dir === 1 ? 0 : 1;
              dragStartProgress.value = progress.value;
            }
            const travelled = e.translationX / w;
            progress.value = Math.min(
              1,
              Math.max(0, dragStartProgress.value + travelled)
            );
          })
          .onEnd((e) => {
            'worklet';
            const dir = direction.value;
            if (dir === 0) return;
            const d = dir as 1 | -1;
            const fromIndex = anchorSV.value;
            const goingForward = d === 1;
            const travelled = Math.abs(progress.value - dragStartProgress.value);
            const flungForward = e.velocityX > COMMIT_VELOCITY;
            const flungBackward = e.velocityX < -COMMIT_VELOCITY;
            const commit =
              (goingForward && flungForward) ||
              (!goingForward && flungBackward) ||
              (travelled >= COMMIT_THRESHOLD &&
                !(goingForward ? flungBackward : flungForward));
            runOnJS(settle)(commit, d, fromIndex);
          }),
      // SharedValues are stable; gesture must not be recreated every render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [settle]
    );

    const pinch = useMemo(
      () =>
        Gesture.Pinch()
          .onBegin(() => {
            'worklet';
            scaleStart.value = scale.value;
          })
          .onUpdate((e) => {
            'worklet';
            if (flipping.value) return;
            scale.value = Math.max(1, Math.min(3, scaleStart.value * e.scale));
          }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      []
    );

    const tap = useMemo(
      () =>
        Gesture.Tap().onEnd(() => {
          'worklet';
          if (flipping.value) return;
          runOnJS(handleTap)();
        }),
      [handleTap, flipping]
    );

    const gesture = useMemo(
      () => Gesture.Simultaneous(Gesture.Race(pan, tap), pinch),
      [pan, tap, pinch]
    );

    const shadowStyle = useAnimatedStyle(() => {
      const active =
        flipping.value && progress.value > 0.002 && progress.value < 0.998;
      if (!active) {
        return { opacity: 0, left: 0, width: 1 };
      }
      const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
      const left = curlX * widthSV.value;
      return {
        left: Math.max(0, left - 10),
        width: 22,
        opacity: interpolate(
          progress.value,
          [0, 0.15, 0.85, 1],
          [0, 0.38, 0.28, 0],
          Extrapolation.CLAMP
        ),
      };
    });

    const scaleStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    const overlayStyle = useAnimatedStyle(() => ({
      opacity: flipping.value ? 0 : 1,
    }));

    if (!current) {
      return <View style={[styles.fill, { backgroundColor: bg, width, height }]} />;
    }

    return (
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[styles.fill, { width, height, backgroundColor: bg }, scaleStyle]}
        >
          {windowIndices.map((i) => {
            const page = pages[i];
            if (!page) return null;
            return (
              <CurlPageLayer
                key={page.number}
                page={page}
                pageIdx={i}
                width={width}
                height={height}
                appearance={appearance}
                progress={progress}
                direction={direction}
                flipping={flipping}
                anchorSV={anchorSV}
                widthSV={widthSV}
              />
            );
          })}

          <Animated.View
            pointerEvents="none"
            style={[styles.shadow, { height }, shadowStyle]}
          />

          {overlay ? (
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFillObject, styles.overlay, overlayStyle]}
            >
              {overlay}
            </Animated.View>
          ) : null}
        </Animated.View>
      </GestureDetector>
    );
  }
);

MushafPageCurl.displayName = 'MushafPageCurl';

const styles = StyleSheet.create({
  fill: { flex: 1, width: '100%', height: '100%' },
  frontClip: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  overlay: {
    zIndex: 5,
    elevation: 5,
  },
  shadow: {
    position: 'absolute',
    top: 0,
    backgroundColor: 'rgba(0,0,0,0.32)',
    zIndex: 4,
  },
});
