import { Platform } from 'react-native';
import { AppColors } from '@/lib/quran-reader/theme/appColors';

export const Colors = {
  light: {
    text: '#1A1A1A',
    background: AppColors.pageBackground,
    tint: AppColors.headerBlue,
    icon: AppColors.headerBlue,
    tabIconDefault: '#687076',
    tabIconSelected: AppColors.headerBlue,
  },
  dark: {
    text: '#F5EFE4',
    background: '#121212',
    tint: AppColors.headerBlue,
    icon: '#fff',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: AppColors.headerBlue,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
});
