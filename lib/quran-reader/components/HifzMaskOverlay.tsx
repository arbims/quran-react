import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { MushafPageCoordinateTransform } from '../word-data/coordinateTransform';
import type { MushafWordLayout } from '../word-data/types';
import type { PageAppearance } from '../theme/pageAppearance';

const MASK_PAD = 2;

type Props = {
  layout: MushafWordLayout | null;
  width: number;
  height: number;
  hiddenWordIds: Set<string>;
  mistakeWordIds: Set<string>;
  hideAyahNumbers: boolean;
  appearance?: PageAppearance;
};

/** Même fond que la zone mushaf (papier visible sous le masque). */
function maskPaperColor(appearance: PageAppearance): string {
  switch (appearance) {
    case 'warm':
      return '#F3E9D1';
    case 'night':
      return '#000000';
    default:
      return '#FFFFFF';
  }
}

function padRect(
  x: number,
  y: number,
  w: number,
  h: number,
  viewW: number,
  viewH: number
) {
  const px = Math.max(0, x - MASK_PAD);
  const py = Math.max(0, y - MASK_PAD);
  const right = Math.min(viewW, x + w + MASK_PAD);
  const bottom = Math.min(viewH, y + h + MASK_PAD);
  return { x: px, y: py, w: Math.max(0, right - px), h: Math.max(0, bottom - py) };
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
  hideAyahNumbers,
  appearance = 'normal',
}: Props) {
  const maskColor = maskPaperColor(appearance);

  const shapes = useMemo(() => {
    if (!layout || width <= 0 || height <= 0) return null;
    if (
      hiddenWordIds.size === 0 &&
      mistakeWordIds.size === 0 &&
      !hideAyahNumbers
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
      // Dans le Hafs, un médaillon est une cellule indépendante, sans texte.
      // Aucun débordement à l'écran : il pourrait cacher le mot voisin.
      const rect = word.marker ?? word.rect;
      const screen = transform.layoutRectToScreen(rect);
      if (screen.width <= 0 || screen.height <= 0) continue;
      const r = padRect(
        screen.x,
        screen.y,
        screen.width,
        screen.height,
        width,
        height
      );
      if (word.marker) {
        if (hideAyahNumbers) markers.push({ key: `a-${word.id}`, ...r });
        continue;
      }

      // Les fautes ne doivent PAS rester masquées.
      if (hiddenWordIds.has(word.id) && !mistakeWordIds.has(word.id)) {
        hides.push({ key: `h-${word.id}`, ...r });
      }

      if (mistakeWordIds.has(word.id)) {
        mistakeFills.push({ key: `mf-${word.id}`, ...r });
        const y = screen.y + screen.height * 0.92;
        underlines.push({
          key: `m-${word.id}`,
          x1: screen.x,
          y1: y,
          x2: screen.x + screen.width,
          y2: y,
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
