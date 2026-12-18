import { LinearGradient } from 'expo-linear-gradient';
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

/**
 * Tourne-page style mushaf arabe (reliure à droite) :
 * - avance = swipe droite → la page se plie depuis le bord gauche vers la droite
 * - recule = swipe gauche → la page se plie depuis le bord droit vers la gauche
 */
const CURL_RADIUS = 0.1;
const COMMIT_THRESHOLD = 0.28;
const COMMIT_VELOCITY = 420;
const FLIP_MS = 480;
const PERSPECTIVE = 1400;
const MAX_TURN_DEG = 52;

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
  renderPageOverlay?: (page: number) => React.ReactNode;
};

const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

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
 * key={page.number} côté parent → au swipe N→N+1, la destination ne remount pas.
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
  overlay,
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
  overlay?: React.ReactNode;
}) {
  const clipStyle = useAnimatedStyle(() => {
    const anchor = anchorSV.value;
    const w = Math.max(widthSV.value, 1);
    const dir = direction.value;
    const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
    const peeled = curlX * w;
    const turnDeg = interpolate(
      progress.value,
      [0, 1],
      [0, MAX_TURN_DEG],
      Extrapolation.CLAMP
    );
    const isTurning = flipping.value && dir !== 0 && pageIdx === anchor;

    const turnTransform =
      !isTurning
        ? [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }]
        : dir === 1
          ? // Avance : pivot côté reliure (droite), feuillet se lève vers la droite.
            [
              { perspective: PERSPECTIVE },
              { rotateY: `${turnDeg}deg` },
            ]
          : // Recule : pivot côté gauche, feuillet se lève vers la gauche.
            [
              { perspective: PERSPECTIVE },
              { rotateY: `${-turnDeg}deg` },
            ];

    const transformOrigin = !isTurning
      ? 'center'
      : dir === 1
        ? 'right center'
        : 'left center';

    // Idle : courant plein écran ; voisins prêts dessous (pas opacity:0).
    if (!flipping.value || dir === 0) {
      if (pageIdx === anchor) {
        return {
          left: 0,
          width: w,
          opacity: 1,
          zIndex: 3,
          transform: turnTransform,
          transformOrigin,
        };
      }
      if (pageIdx === anchor + 1 || pageIdx === anchor - 1) {
        return {
          left: 0,
          width: w,
          opacity: 1,
          zIndex: 0,
          transform: [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }],
          transformOrigin: 'center',
        };
      }
      return {
        left: 0,
        width: 0,
        opacity: 1,
        zIndex: 0,
        transform: [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }],
        transformOrigin: 'center',
      };
    }

    // Avant (arabe) : page courante se plie L→R, suivante dessous.
    if (dir === 1) {
      if (pageIdx === anchor + 1) {
        return {
          left: 0,
          width: w,
          opacity: 1,
          zIndex: 0,
          transform: [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }],
          transformOrigin: 'center',
        };
      }
      if (pageIdx === anchor) {
        return {
          left: peeled,
          width: Math.max(0, w - peeled),
          opacity: 1,
          zIndex: 3,
          transform: turnTransform,
          transformOrigin,
        };
      }
      return {
        left: 0,
        width: 0,
        opacity: 1,
        zIndex: 0,
        transform: [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }],
        transformOrigin: 'center',
      };
    }

    // Arrière (arabe) : page courante se plie R→L, précédente dessous.
    if (pageIdx === anchor - 1) {
      return {
        left: 0,
        width: w,
        opacity: 1,
        zIndex: 0,
        transform: [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }],
        transformOrigin: 'center',
      };
    }
    if (pageIdx === anchor) {
      return {
        left: 0,
        width: Math.max(0, w - peeled),
        opacity: 1,
        zIndex: 3,
        transform: turnTransform,
        transformOrigin,
      };
    }
    return {
      left: 0,
      width: 0,
      opacity: 1,
      zIndex: 0,
      transform: [{ perspective: PERSPECTIVE }, { rotateY: '0deg' }],
      transformOrigin: 'center',
    };
  });

  const innerStyle = useAnimatedStyle(() => {
    const anchor = anchorSV.value;
    const dir = direction.value;
    const w = Math.max(widthSV.value, 1);
    const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
    const peeled = curlX * w;

    // Alignement du mushaf dans le clip pendant le pli L→R.
    if (flipping.value && dir === 1 && pageIdx === anchor) {
      return { transform: [{ translateX: -peeled }] };
    }
    return { transform: [{ translateX: 0 }] };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.frontClip, clipStyle]}>
      <Animated.View style={[{ width, height }, innerStyle]}>
        <PageImage page={page} appearance={appearance} />
        {overlay}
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
      renderPageOverlay,
    },
    ref
  ) {
    const bg = mushafBackground(appearance);
    const progress = useSharedValue(0);
    const direction = useSharedValue<0 | 1 | -1>(0);
    const flipping = useSharedValue(false);
    const scale = useSharedValue(1);
    const scaleStart = useSharedValue(1);
    const pageIndexSV = useSharedValue(pageIndex);
    const pageCountSV = useSharedValue(pages.length);
    const widthSV = useSharedValue(width);
    /** Ancre du pli (index figé pendant le geste). */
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
        // Ancre = destination, idle, puis notify (page déjà peinte → pas de frame vide).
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
        const target = commit ? 1 : 0;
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
        progress.value = 0;
        progress.value = withTiming(
          1,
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
              // Mushaf arabe : droite = page suivante, gauche = précédente.
              const dir: 1 | -1 = e.translationX > 0 ? 1 : -1;
              const idx = pageIndexSV.value;
              if (dir === 1 && idx >= pageCountSV.value - 1) return;
              if (dir === -1 && idx <= 0) return;
              anchorSV.value = idx;
              flipping.value = true;
              direction.value = dir;
              progress.value = 0;
            }
            const dir = direction.value;
            if (dir === 0) return;
            // Progress unifié 0→1 selon le sens du geste.
            const raw =
              dir === 1 ? e.translationX / w : -e.translationX / w;
            progress.value = Math.min(1, Math.max(0, raw));
          })
          .onEnd((e) => {
            'worklet';
            const dir = direction.value;
            if (dir === 0) return;
            const d = dir as 1 | -1;
            const fromIndex = anchorSV.value;
            const flungCommit =
              d === 1
                ? e.velocityX > COMMIT_VELOCITY
                : e.velocityX < -COMMIT_VELOCITY;
            const flungCancel =
              d === 1
                ? e.velocityX < -COMMIT_VELOCITY
                : e.velocityX > COMMIT_VELOCITY;
            const commit =
              flungCommit ||
              (progress.value >= COMMIT_THRESHOLD && !flungCancel);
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

    /** Ombre portée sur la page révélée, le long du pli. */
    const foldShadowStyle = useAnimatedStyle(() => {
      const active =
        flipping.value && progress.value > 0.002 && progress.value < 0.998;
      if (!active) {
        return { opacity: 0, left: 0, width: 1 };
      }
      const w = Math.max(widthSV.value, 1);
      const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
      const peeled = curlX * w;
      const dir = direction.value;
      const band = Math.min(56, 18 + peeled * 0.08);
      const opacity = interpolate(
        progress.value,
        [0, 0.12, 0.55, 1],
        [0, 0.42, 0.28, 0],
        Extrapolation.CLAMP
      );

      if (dir === 1) {
        // Pli avance : ombre juste à gauche du bord libre (sur la page suivante).
        return {
          left: Math.max(0, peeled - band),
          width: band,
          opacity,
        };
      }
      // Pli recule : ombre juste à droite du bord libre (sur la page précédente).
      const rightEdge = w - peeled;
      return {
        left: rightEdge,
        width: band,
        opacity,
      };
    });

    const foldShadowColors = useMemo(() => {
      // Couleurs statiques ; le sens du dégradé est géré via start/end animés.
      return ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)'] as const;
    }, []);

    const foldShadowPoints = useAnimatedStyle(() => {
      // Astuce : on inverse le dégradé via scaleX plutôt que start/end (plus fiable).
      const dir = direction.value;
      return {
        transform: [{ scaleX: dir === -1 ? -1 : 1 }],
      };
    });

    /** Bande « épaisseur / verso » le long du bord qui tourne. */
    const curlEdgeStyle = useAnimatedStyle(() => {
      const active =
        flipping.value && progress.value > 0.01 && progress.value < 0.97;
      if (!active) {
        return { opacity: 0, left: 0, width: 1 };
      }
      const w = Math.max(widthSV.value, 1);
      const curlX = Math.min(1, progress.value * (1 + CURL_RADIUS));
      const peeled = curlX * w;
      const dir = direction.value;
      const edgeW = Math.min(28, 10 + progress.value * 22);
      const opacity = interpolate(
        progress.value,
        [0, 0.08, 0.7, 1],
        [0, 0.9, 0.75, 0],
        Extrapolation.CLAMP
      );

      if (dir === 1) {
        return {
          left: Math.max(0, peeled - edgeW * 0.15),
          width: edgeW,
          opacity,
        };
      }
      const rightEdge = w - peeled;
      return {
        left: Math.max(0, rightEdge - edgeW * 0.85),
        width: edgeW,
        opacity,
      };
    });

    const curlEdgeFlip = useAnimatedStyle(() => ({
      transform: [{ scaleX: direction.value === -1 ? -1 : 1 }],
    }));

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
                overlay={renderPageOverlay?.(page.number)}
              />
            );
          })}

          <AnimatedGradient
            pointerEvents="none"
            colors={[...foldShadowColors]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.foldShadow, { height }, foldShadowStyle, foldShadowPoints]}
          />

          <AnimatedGradient
            pointerEvents="none"
            colors={[
              'rgba(55,40,25,0.18)',
              'rgba(250,245,235,0.92)',
              'rgba(40,30,20,0.22)',
            ]}
            locations={[0, 0.45, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.curlEdge, { height }, curlEdgeStyle, curlEdgeFlip]}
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
    backfaceVisibility: 'hidden',
  },
  overlay: {
    zIndex: 5,
    elevation: 5,
  },
  foldShadow: {
    position: 'absolute',
    top: 0,
    zIndex: 4,
  },
  curlEdge: {
    position: 'absolute',
    top: 0,
    zIndex: 4,
  },
});
