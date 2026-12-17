import { Image } from 'expo-image';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Même asset / largeur que `expo-splash-screen` dans app.json.
 * Taille fixe — pas de scale.
 */
const SPLASH_WIDTH_DP = 140;

type Props = {
  backgroundColor?: string;
  onReady?: () => void;
};

export function SplashBasmala({ backgroundColor = '#FFFFFF', onReady }: Props) {
  const size = useMemo(
    () => ({
      width: SPLASH_WIDTH_DP,
      height: SPLASH_WIDTH_DP,
    }),
    []
  );

  return (
    <View style={[styles.root, { backgroundColor }]}>
      <Image
        source={require('@/assets/branding/splash_basmala_android12.png')}
        style={size}
        contentFit="contain"
        contentPosition="center"
        cachePolicy="memory-disk"
        priority="high"
        onLoad={onReady}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
