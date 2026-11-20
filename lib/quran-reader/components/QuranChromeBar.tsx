import React, { useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { AppColors } from '../theme/appColors';

type Props = {
  children: React.ReactNode;
  style?: ViewStyle;
  paddingTop?: number;
  paddingBottom?: number;
};

/** Fond navy + motif géométrique (équivalent QuranChromeBar Flutter). */
export function QuranChromeBar({ children, style, paddingTop = 0, paddingBottom = 0 }: Props) {
  return (
    <View style={[styles.bar, { paddingTop, paddingBottom }, style]}>
      <PatternOverlay />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

function PatternOverlay() {
  const motifs = useMemo(() => {
    const step = 72;
    const cols = 8;
    const rows = 4;
    const items: React.ReactNode[] = [];
    for (let iy = -1; iy < rows; iy++) {
      for (let ix = -1; ix < cols; ix++) {
        const cx = ix * step + 20;
        const cy = iy * step + 20;
        const key = `${ix}-${iy}`;
        if ((ix + iy) % 2 === 0) {
          items.push(<MainMotif key={key} cx={cx} cy={cy} step={step} />);
        } else {
          items.push(<ConnectorMotif key={key} cx={cx} cy={cy} step={step} />);
        }
      }
    }
    return items;
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        {motifs}
      </Svg>
    </View>
  );
}

function MainMotif({ cx, cy, step }: { cx: number; cy: number; step: number }) {
  const ro = step * 0.42;
  const ri = step * 0.175;
  const stroke = AppColors.patternStroke;
  return (
    <>
      <Path d={octagonPath(cx, cy, ro)} fill="none" stroke={stroke} strokeWidth={0.7} />
      <Path d={star8Path(cx, cy, ro * 0.92, ri)} fill="none" stroke={stroke} strokeWidth={0.7} />
      <Path d={squarePath(cx, cy, step * 0.14, Math.PI / 4)} fill="none" stroke={stroke} strokeWidth={0.7} />
      <Circle cx={cx} cy={cy} r={step * 0.07} fill="none" stroke={stroke} strokeWidth={0.7} />
      {Array.from({ length: 8 }).map((_, k) => {
        const ang = Math.PI / 8 + k * (Math.PI / 4);
        const ax = cx + ri * 1.15 * Math.cos(ang);
        const ay = cy + ri * 1.15 * Math.sin(ang);
        const bx = cx + ro * 0.72 * Math.cos(ang);
        const by = cy + ro * 0.72 * Math.sin(ang);
        return <Line key={k} x1={ax} y1={ay} x2={bx} y2={by} stroke={stroke} strokeWidth={0.7} />;
      })}
    </>
  );
}

function ConnectorMotif({ cx, cy, step }: { cx: number; cy: number; step: number }) {
  const stroke = AppColors.patternStroke;
  return (
    <>
      <Path d={squarePath(cx, cy, step * 0.26, 0)} fill="none" stroke={stroke} strokeWidth={0.7} />
      <Path d={squarePath(cx, cy, step * 0.26, Math.PI / 4)} fill="none" stroke={stroke} strokeWidth={0.7} />
      <Circle cx={cx} cy={cy} r={step * 0.09} fill="none" stroke={stroke} strokeWidth={0.7} />
    </>
  );
}

function star8Path(cx: number, cy: number, ro: number, ri: number) {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const ang = -Math.PI / 2 + i * (Math.PI / 8);
    const r = i % 2 === 0 ? ro : ri;
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
  }
  return `${pts.join(' ')} Z`;
}

function octagonPath(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = Math.PI / 8 + i * (Math.PI / 4);
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
  }
  return `${pts.join(' ')} Z`;
}

function squarePath(cx: number, cy: number, r: number, rot: number) {
  const pts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const ang = rot + i * (Math.PI / 2);
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
  }
  return `${pts.join(' ')} Z`;
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: AppColors.headerBlue,
    overflow: 'hidden',
    zIndex: 20,
  },
  content: {
    zIndex: 1,
  },
});
