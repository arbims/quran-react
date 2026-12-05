import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { MushafPageCoordinateTransform } from '../word-data/coordinateTransform';
import type { MushafWord, MushafWordLayout } from '../word-data/types';
import type { PageAppearance } from '../theme/pageAppearance';

type Props = {
  layout: MushafWordLayout | null;
  width: number;
  height: number;
  hiddenWordIds: Set<string>;
  mistakeWordIds: Set<string>;
  ayahEndWordIds: Set<string>;
  hideAyahNumbers: boolean;
  appearance?: PageAppearance;
};

/** Couleur papier (hors filtre de la page). */
function paperColor(appearance: PageAppearance): string {
  switch (appearance) {
    case 'warm':
      return '#F3E9D1';
    case 'night':
      return '#000000';
    default:
      return '#FFFFFF';
  }
}

function wordMaskRect(
  word: MushafWord,
  screen: { x: number; y: number; width: number; height: number },
  marker: { x: number; y: number; width: number; height: number } | null
) {
  let left = screen.x - 1;
  let top = screen.y - screen.height * 0.04;
  let right = screen.x + screen.width + 1;
  let bottom = screen.y + screen.height + screen.height * 0.06;

  if (marker) {
    const markerRight = marker.x + marker.width;
    const markerLeft = marker.x;
    const centerX = screen.x + screen.width / 2;
    if (markerRight <= centerX) {
      left = Math.max(left, markerRight + 1);
    } else if (markerLeft >= centerX) {
      right = Math.min(right, markerLeft - 1);
    }
  }

  if (right <= left) {
    return { x: screen.x, y: screen.y, w: screen.width, h: screen.height };
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * Masque les mots cachés / souligne les fautes en rouge (مساعد الحفظ).
 */
export function HifzMaskOverlay({
  layout,
  width,
  height,
  hiddenWordIds,
  mistakeWordIds,
  ayahEndWordIds,
  hideAyahNumbers,
  appearance = 'normal',
}: Props) {
  const maskColor = paperColor(appearance);

  const shapes = useMemo(() => {
    if (!layout || width <= 0 || height <= 0) return null;
    if (
      hiddenWordIds.size === 0 &&
      mistakeWordIds.size === 0 &&
      !(hideAyahNumbers && ayahEndWordIds.size > 0)
    ) {
      return null;
    }

    const transform = new MushafPageCoordinateTransform(
      layout.width,
      layout.height,
      width,
      height,
      layout.page
    );

    const hides: { key: string; x: number; y: number; w: number; h: number }[] =
      [];
    const mistakeFills: {
      key: string;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];
    const underlines: {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }[] = [];
    const markers: {
      key: string;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];

    for (const word of layout.words) {
      if (word.rect.length < 4) continue;
      const screen = transform.layoutRectToScreen(word.rect);
      if (screen.width <= 0 || screen.height <= 0) continue;

      let markerScreen: {
        x: number;
        y: number;
        width: number;
        height: number;
      } | null = null;
      if (word.marker && word.marker.length >= 4) {
        const m = transform.layoutRectToScreen(word.marker);
        if (m.width > 0 && m.height > 0) markerScreen = m;
      }

      // Les fautes ne doivent PAS rester masquées.
      if (hiddenWordIds.has(word.id) && !mistakeWordIds.has(word.id)) {
        const r = wordMaskRect(word, screen, markerScreen);
        hides.push({ key: `h-${word.id}`, ...r });
      }

      if (mistakeWordIds.has(word.id)) {
        const r = wordMaskRect(word, screen, markerScreen);
        mistakeFills.push({
          key: `mf-${word.id}`,
          x: r.x,
          y: r.y,
          w: r.w,
          h: r.h,
        });
        const y = screen.y + screen.height * 0.92;
        underlines.push({
          key: `m-${word.id}`,
          x1: Math.max(2, screen.x - 2),
          y1: y,
          x2: screen.x + screen.width + 2,
          y2: y,
        });
      }

      if (
        hideAyahNumbers &&
        (ayahEndWordIds.has(word.id) || word.marker != null) &&
        markerScreen
      ) {
        markers.push({
          key: `a-${word.id}`,
          x: markerScreen.x - 1,
          y: markerScreen.y - 1,
          w: markerScreen.width + 2,
          h: markerScreen.height + 2,
        });
      }
    }

    return { hides, mistakeFills, underlines, markers };
  }, [
    layout,
    width,
    height,
    hiddenWordIds,
    mistakeWordIds,
    ayahEndWordIds,
    hideAyahNumbers,
  ]);

  if (!shapes) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      <Svg width={width} height={height}>
        {shapes.hides.map((r) => (
          <Rect
            key={r.key}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill={maskColor}
          />
        ))}
        {shapes.markers.map((r) => (
          <Rect
            key={r.key}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            rx={4}
            ry={4}
            fill={maskColor}
          />
        ))}
        {shapes.mistakeFills.map((r) => (
          <Rect
            key={r.key}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill="rgba(229, 57, 53, 0.22)"
          />
        ))}
        {shapes.underlines.map((l) => (
          <Line
            key={l.key}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke="#E53935"
            strokeWidth={4}
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  );
}
