import * as NavigationBar from 'expo-navigation-bar';
import { Platform, StatusBar } from 'react-native';

import { AppColors } from './appColors';
import { mushafBackground, type PageAppearance } from './pageAppearance';

/** Luminance relative sRGB (comme Flutter Color.computeLuminance). */
function relativeLuminance(hex: string): number {
  const h = hex.replace('#', '');
  if (h.length < 6) return 0;
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Barres système alignées sur Flutter `readingSystemUi` :
 * — menus : bleu + icônes claires
 * — plein écran : fond mushaf (noir/gris foncé) sans scrim gris Android
 */
export async function applyReadingSystemUi(options: {
  chromeVisible: boolean;
  appearance: PageAppearance;
}): Promise<void> {
  const { chromeVisible, appearance } = options;
  const mushafBg = mushafBackground(appearance);
  const darkBg = relativeLuminance(mushafBg) < 0.5;

  if (Platform.OS === 'android') {
    await NavigationBar.setVisibilityAsync('visible').catch(() => undefined);
  }

  if (chromeVisible) {
    StatusBar.setHidden(false);
    StatusBar.setBarStyle('light-content');
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(AppColors.headerBlue);
      StatusBar.setTranslucent(true);
      // Edge-to-edge : la couleur de fond n'est pas applicable ; le chrome bleu
      // remplit déjà l'inset. Style boutons = clairs sur bleu.
      await NavigationBar.setButtonStyleAsync('light').catch(() => undefined);
      await NavigationBar.setBackgroundColorAsync(AppColors.headerBlue).catch(
        () => undefined
      );
    }
    return;
  }

  // Plein écran — comme Flutter : fond mushaf, pas de contraste forcé (app.json).
  StatusBar.setHidden(false);
  StatusBar.setBarStyle(darkBg ? 'light-content' : 'dark-content');
  if (Platform.OS === 'android') {
    StatusBar.setBackgroundColor('transparent');
    StatusBar.setTranslucent(true);
    await NavigationBar.setButtonStyleAsync(darkBg ? 'light' : 'dark').catch(
      () => undefined
    );
    await NavigationBar.setBackgroundColorAsync(mushafBg).catch(() => undefined);
  }
}
