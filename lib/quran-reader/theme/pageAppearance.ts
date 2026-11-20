import type { Matrix } from 'react-native-color-matrix-image-filters';
import { AppColors } from './appColors';

export type PageAppearance = 'normal' | 'warm' | 'night';

export const PAGE_APPEARANCE_KEY = 'page_appearance';

export function appearanceFromStorage(value: string | null): PageAppearance {
  if (value === 'warm' || value === 'night' || value === 'normal') return value;
  return 'normal';
}

export function mushafBackground(appearance: PageAppearance): string {
  switch (appearance) {
    case 'warm':
      return AppColors.mushafWarmBg;
    case 'night':
      return AppColors.mushafNightBg;
    default:
      return AppColors.mushafNormalBg;
  }
}

/**
 * Matrices ColorFilter Flutter (`page_appearance.dart`) — 4×5 flat.
 * warm : teinte papier crème ; night : inversion douce (papier sombre, encre claire).
 */
export const WARM_COLOR_MATRIX: Matrix = [
  0.953, 0.0, 0.0, 0, 0,
  0.0, 0.914, 0.0, 0, 0,
  0.0, 0.0, 0.82, 0, 0,
  0.0, 0.0, 0.0, 1, 0,
];

export const NIGHT_COLOR_MATRIX: Matrix = [
  -1.0, 0.0, 0.0, 0, 255,
  0.0, -0.96, 0.0, 0, 245,
  0.0, 0.0, -0.9, 0, 230,
  0.0, 0.0, 0.0, 1, 0,
];

export function mushafColorMatrix(appearance: PageAppearance): Matrix | null {
  switch (appearance) {
    case 'warm':
      return WARM_COLOR_MATRIX;
    case 'night':
      return NIGHT_COLOR_MATRIX;
    default:
      return null;
  }
}
