import { Image, ImageContentFit, ImageProps } from 'expo-image';
import React, { memo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { ColorMatrix } from 'react-native-color-matrix-image-filters';
import { mushafColorMatrix, PageAppearance } from '../theme/pageAppearance';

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
 * Image mushaf avec ColorMatrix aligné sur Flutter (warm / night).
 * Remplace l’ancien overlay sombre qui ne montrait pas le texte en mode ليلي.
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
  const matrix = mushafColorMatrix(appearance);
  const image = (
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
  );

  if (!matrix) {
    return <View style={[styles.fill, style]}>{image}</View>;
  }

  return (
    <View style={[styles.fill, style]}>
      <ColorMatrix matrix={matrix} style={styles.fill}>
        {image}
      </ColorMatrix>
    </View>
  );
});

const styles = StyleSheet.create({
  fill: {
    width: '100%',
    height: '100%',
    flex: 1,
  },
});
