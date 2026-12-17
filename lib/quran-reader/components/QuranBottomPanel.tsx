import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  I18nManager,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { AppColors } from '../theme/appColors';
import { FIRST_PAGE, LAST_PAGE } from '../constants';

type Props = {
  surahNameAr: string;
  currentPage: number;
  isBookmarked: boolean;
  hasSavedPage: boolean;
  onPreviousPage: () => void;
  onNextPage: () => void;
  onPageChanged: (page: number) => void;
  onIndex: () => void;
  onBookmark: () => void;
  onSaved: () => void;
  onTalqin: () => void;
};

function OpenBookSideIcon({ isLeftPage }: { isLeftPage: boolean }) {
  return (
    <View style={styles.bookIcon}>
      <View
        style={[
          styles.bookLeaf,
          styles.bookLeafLeft,
          { backgroundColor: isLeftPage ? AppColors.sliderGold : AppColors.chromeForegroundMuted },
        ]}
      />
      <View style={styles.bookSpine} />
      <View
        style={[
          styles.bookLeaf,
          styles.bookLeafRight,
          { backgroundColor: isLeftPage ? AppColors.chromeForegroundMuted : AppColors.sliderGold },
        ]}
      />
    </View>
  );
}

function NavItem({
  icon,
  label,
  onTap,
  highlighted = false,
  lines = 1,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onTap: () => void;
  highlighted?: boolean;
  lines?: number;
}) {
  const color = highlighted ? AppColors.sliderGold : AppColors.chromeForeground;
  const labelColor = highlighted ? AppColors.sliderGold : AppColors.chromeForegroundMuted;
  return (
    <TouchableOpacity style={styles.navItem} onPress={onTap} activeOpacity={0.7}>
      <Ionicons name={icon} size={26} color={color} />
      <Text
        style={[styles.navLabel, { color: labelColor }]}
        numberOfLines={lines}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function QuranBottomPanel({
  surahNameAr,
  currentPage,
  isBookmarked,
  hasSavedPage,
  onPreviousPage,
  onNextPage,
  onPageChanged,
  onIndex,
  onBookmark,
  onSaved,
  onTalqin,
}: Props) {
  const progress =
    (currentPage - FIRST_PAGE) / Math.max(1, LAST_PAGE - FIRST_PAGE);
  const isLeftPage = currentPage % 2 === 0;

  return (
    <View>
      <View style={styles.navRow}>
        <TouchableOpacity onPress={onNextPage} style={styles.chevron} hitSlop={8}>
          <Ionicons name="chevron-back" size={28} color={AppColors.chromeForeground} />
        </TouchableOpacity>
        <View style={styles.centerInfo}>
          <Text style={styles.surahName}>سورة {surahNameAr}</Text>
          <View style={styles.pageRow}>
            <OpenBookSideIcon isLeftPage={isLeftPage} />
            <Text style={styles.pageLabel}>الصفحة {currentPage}</Text>
          </View>
        </View>
        <TouchableOpacity onPress={onPreviousPage} style={styles.chevron} hitSlop={8}>
          <Ionicons name="chevron-forward" size={28} color={AppColors.chromeForeground} />
        </TouchableOpacity>
      </View>

      <View style={styles.sliderWrap}>
        <Slider
          style={styles.slider}
          minimumValue={0}
          maximumValue={1}
          value={Math.min(1, Math.max(0, progress))}
          inverted={!I18nManager.isRTL}
          minimumTrackTintColor={AppColors.sliderGold}
          maximumTrackTintColor={AppColors.sliderTrack}
          thumbTintColor={AppColors.sliderGold}
          onSlidingComplete={(v) => {
            const page =
              FIRST_PAGE + Math.round(v * (LAST_PAGE - FIRST_PAGE));
            onPageChanged(page);
          }}
        />
      </View>

      <View style={styles.divider} />

      <View style={styles.actions}>
        <NavItem icon="list" label="الفهرس" onTap={onIndex} />
        <NavItem
          icon={isBookmarked ? 'bookmark' : 'bookmark-outline'}
          label="حفظ الصفحة"
          onTap={onBookmark}
          highlighted={isBookmarked}
        />
        <NavItem
          icon="bookmarks-outline"
          label="الصفحات المحفوظة"
          onTap={onSaved}
          highlighted={hasSavedPage}
        />
        <NavItem
          icon="repeat-outline"
          label="تكرار الآيات للحفظ"
          onTap={onTalqin}
          lines={2}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 4,
  },
  chevron: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerInfo: {
    flex: 1,
    alignItems: 'center',
  },
  surahName: {
    color: AppColors.chromeForeground,
    fontSize: 18,
    fontWeight: '600',
    writingDirection: 'rtl',
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  pageLabel: {
    color: AppColors.chromeForegroundMuted,
    fontSize: 14,
    writingDirection: 'rtl',
  },
  bookIcon: {
    width: 22,
    height: 16,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  bookLeaf: {
    flex: 1,
    borderWidth: 0.8,
    borderColor: 'rgba(255,255,255,0.54)',
  },
  bookLeafLeft: {
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  bookLeafRight: {
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  bookSpine: {
    width: 1.2,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  sliderWrap: {
    paddingHorizontal: 20,
  },
  slider: {
    width: '100%',
    height: 36,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: AppColors.chromeDivider,
  },
  actions: {
    // RTL comme Flutter Directionality(rtl) : الفهرس à droite
    flexDirection: 'row-reverse',
    paddingVertical: 6,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  navLabel: {
    fontSize: 10,
    lineHeight: 13,
    marginTop: 2,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
