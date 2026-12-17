import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { MushafPageCoordinateTransform } from '../word-data/coordinateTransform';
import type { MushafWordLayout } from '../word-data/types';
import { resolveHighlightWordIds } from '../word-data/mushafWordRepository';

type Props = {
  layout: MushafWordLayout | null;
  wordIds: string[];
  surah?: number;
  ayah?: number;
  width: number;
  height: number;
  color?: string;
  fillOpacity?: number;
};

export function HighlightOverlay({
  layout,
  wordIds,
  surah,
  ayah,
  width,
  height,
  color = '#FFC107',
  fillOpacity = 0.4,
}: Props) {
  const rects = useMemo(() => {
    if (!layout || width <= 0 || height <= 0) return [];
    const ids = resolveHighlightWordIds({
      layout,
      requestedIds: wordIds,
      surah,
      ayah,
    });
    if (ids.size === 0) return [];
    const transform = new MushafPageCoordinateTransform(
      layout.width,
      layout.height,
      width,
      height,
      layout.page
    );
    const out: { key: string; x: number; y: number; w: number; h: number }[] = [];
    for (const word of layout.words) {
      if (!ids.has(word.id) || word.rect.length < 4) continue;
      const r = transform.layoutRectToScreen(word.rect);
      if (r.width <= 0 || r.height <= 0) continue;
      out.push({ key: word.id, x: r.x, y: r.y, w: r.width, h: r.height });
    }
    return out;
  }, [layout, wordIds, surah, ayah, width, height]);

  if (rects.length === 0) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      <Svg width={width} height={height}>
        {rects.map((r) => (
          <Rect
            key={r.key}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            rx={2}
            ry={2}
            fill={color}
            fillOpacity={fillOpacity}
            stroke={color}
            strokeWidth={1.5}
            strokeOpacity={0.85}
          />
        ))}
      </Svg>
    </View>
  );
}
