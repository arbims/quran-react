import { Image, ImageContentFit, ImageProps } from 'expo-image';
import React, { memo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { PageAppearance } from '../theme/pageAppearance';

type Props = {
  source: ImageProps['source'];
  appearance?: PageAppearance;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  recyclingKey?: string;
  onLoad?: ImageProps['onLoad'];
  priority?: ImageProps['priority'];
  transition?: ImageProps['transition'];
};

/**
 * Image mushaf + modes warm / night.
 * Évite ColorMatrix (page blanche fréquente sur iOS New Arch).
 * - night : invert via mixBlendMode difference + blanc
 * - warm  : teinte crème via mixBlendMode multiply
 */
export const MushafPageImage = memo(function MushafPageImage({
  source,
  appearance = 'normal',
  style,
  contentFit = 'fill',
  recyclingKey,
  onLoad,
  priority = 'high',
  transition = 0,
}: Props) {
  return (
    <View style={[styles.container, style]} collapsable={false}>
      <Image
        source={source}
        style={styles.fill}
        contentFit={contentFit}
        cachePolicy="memory-disk"
        recyclingKey={recyclingKey}
        onLoad={onLoad}
        priority={priority}
        transition={transition}
      />
      {appearance === 'warm' ? (
        <View pointerEvents="none" style={[styles.fill, styles.warmOverlay]} />
      ) : null}
      {appearance === 'night' ? (
        <View pointerEvents="none" style={[styles.fill, styles.nightInvert]} />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    flex: 1,
    overflow: 'hidden',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
  },
  warmOverlay: {
    backgroundColor: '#F3E9D1',
    mixBlendMode: 'multiply',
  },
  nightInvert: {
    backgroundColor: '#FFFFFF',
    mixBlendMode: 'difference',
  },
});
