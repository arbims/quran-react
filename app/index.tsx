import AsyncStorage from '@react-native-async-storage/async-storage';
import * as NavigationBar from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { StatusBar, View } from 'react-native';

import { FIRST_PAGE, LAST_PAGE, LAST_READ_KEY } from '@/lib/quran-reader/constants';
import { AppColors } from '@/lib/quran-reader/theme/appColors';

export default function HomeScreen() {
  const router = useRouter();

  useEffect(() => {
    NavigationBar.setVisibilityAsync('hidden').catch(() => undefined);
    StatusBar.setBarStyle('dark-content');
    StatusBar.setBackgroundColor?.(AppColors.splashBackground);
    SplashScreen.setOptions({ duration: 0, fade: false });

    let cancelled = false;

    const hideSplash = () => {
      SplashScreen.hideAsync().catch(() => undefined);
    };

    const boot = async () => {
      let page = FIRST_PAGE;
      try {
        const lastRead = await AsyncStorage.getItem(LAST_READ_KEY);
        if (cancelled) {
          hideSplash();
          return;
        }
        const pageNum = lastRead ? Number(lastRead) : FIRST_PAGE;
        page =
          Number.isInteger(pageNum) && pageNum >= FIRST_PAGE && pageNum <= LAST_PAGE
            ? pageNum
            : FIRST_PAGE;
      } catch {
        // Continuer avec la page par défaut.
      }

      // Masquer AVANT la navigation : sinon le cleanup (cancelled=true)
      // après router.replace empêche hideAsync et le splash reste bloqué.
      hideSplash();
      if (cancelled) return;
      router.replace(`/quran-reader?id=1&page=${page}`);
    };

    boot();
    return () => {
      cancelled = true;
      // Filet de sécurité si le composant se démonte avant hideSplash().
      hideSplash();
    };
  }, [router]);

  return <View style={{ flex: 1, backgroundColor: AppColors.splashBackground }} />;
}
