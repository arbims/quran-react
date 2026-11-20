import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { mushafBackground, PageAppearance } from '../theme/pageAppearance';
import { QuranPage } from '../types';
import { MushafPageImage } from './MushafPageImage';

export interface PageItemProps {
  item: QuranPage;
  width: number;
  height: number;
  isLandscape: boolean;
  insets: { top: number; bottom: number; left?: number; right?: number };
  navbarVisible: boolean;
  appearance?: PageAppearance;
  compactChrome?: boolean;
}

export const PageItem = React.memo<PageItemProps>(
  ({
    item,
    width,
    height,
    isLandscape,
    insets,
    navbarVisible,
    appearance = 'normal',
    compactChrome = false,
  }) => {
    const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
    const bg = mushafBackground(appearance);

    useEffect(() => {
      setImageSize(null);
    }, [item.number]);

    const scale = useSharedValue(1);
    const scaleStart = useSharedValue(1);

    const pinchGesture = Gesture.Pinch()
      .onBegin(() => {
        scaleStart.value = scale.value;
      })
      .onUpdate((event) => {
        const next = scaleStart.value * event.scale;
        scale.value = Math.max(1, Math.min(3, next));
      });

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    if (isLandscape) {
      const navbarHeight = navbarVisible
        ? Math.max(insets.top, 8) + 40 + 4
        : Math.max(insets.top, 8);
      const landscapeNavMargin = Math.max(insets.left ?? 0, insets.right ?? 0, 48);
      const landscapeContainerHeight = height - navbarHeight;
      const imageWidth = width - landscapeNavMargin * 2;
      const imageHeight = imageSize
        ? (imageWidth / imageSize.width) * imageSize.height
        : imageWidth * 1.4;

      return (
        <View
          style={[
            styles.pageContainer,
            { width, height: landscapeContainerHeight, backgroundColor: bg },
          ]}
        >
          <ScrollView
            style={styles.portraitScrollView}
            contentContainerStyle={[
              styles.portraitScrollContent,
              { paddingHorizontal: landscapeNavMargin },
            ]}
            showsVerticalScrollIndicator
            bounces
          >
            <GestureDetector gesture={pinchGesture}>
              <Animated.View
                style={[
                  styles.portraitImageWrapper,
                  { width: imageWidth, height: imageHeight },
                  animatedStyle,
                ]}
              >
                <MushafPageImage
                  source={item.source}
                  appearance={appearance}
                  style={{ width: imageWidth, height: imageHeight }}
                  contentFit="contain"
                  onLoad={(e) =>
                    setImageSize({ width: e.source.width, height: e.source.height })
                  }
                />
              </Animated.View>
            </GestureDetector>
          </ScrollView>
        </View>
      );
    }

    // Portrait : remplit l'espace entre chrome haut/bas (géré par le parent)
    return (
      <View
        style={[
          styles.pageContainer,
          styles.portraitContainer,
          {
            width,
            backgroundColor: bg,
            marginBottom: compactChrome ? 0 : Math.max(insets.bottom, 24),
          },
        ]}
      >
        <GestureDetector gesture={pinchGesture}>
          <Animated.View style={[styles.image, animatedStyle]}>
            <MushafPageImage
              source={item.source}
              appearance={appearance}
              style={[styles.image, { marginTop: 0 }]}
              contentFit="fill"
            />
          </Animated.View>
        </GestureDetector>
      </View>
    );
  },
  (prev, next) =>
    prev.item.number === next.item.number &&
    prev.width === next.width &&
    prev.height === next.height &&
    prev.isLandscape === next.isLandscape &&
    prev.insets.top === next.insets.top &&
    prev.insets.bottom === next.insets.bottom &&
    prev.navbarVisible === next.navbarVisible &&
    prev.appearance === next.appearance &&
    prev.compactChrome === next.compactChrome
);

PageItem.displayName = 'PageItem';

const styles = StyleSheet.create({
  pageContainer: { justifyContent: 'flex-start', alignItems: 'stretch' },
  portraitContainer: { flex: 1 },
  image: { width: '100%', height: '100%', flex: 1 },
  portraitScrollView: { flex: 1 },
  portraitScrollContent: { flexGrow: 1, alignItems: 'center' },
  portraitImageWrapper: { alignItems: 'center', justifyContent: 'center' },
});
