import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppColors } from '../theme/appColors';

type Props = {
  onMenu: () => void;
  onSearch: () => void;
  onAudio?: () => void;
};

export const TITLE_AR = 'القرآن الكريم';
export const SUBTITLE_AR = 'رواية قالون عن نافع المدني';

export function QuranAppBar({ onMenu, onSearch, onAudio }: Props) {
  return (
    <View style={styles.row}>
      {onAudio ? (
        <TouchableOpacity onPress={onAudio} style={styles.iconBtn} hitSlop={8}>
          <Ionicons name="headset" size={24} color={AppColors.chromeForeground} />
        </TouchableOpacity>
      ) : (
        <View style={{ width: 40 }} />
      )}
      <TouchableOpacity onPress={onSearch} style={styles.iconBtn} hitSlop={8}>
        <Ionicons name="search" size={24} color={AppColors.chromeForeground} />
      </TouchableOpacity>
      <View style={styles.titles}>
        <Text style={styles.title}>{TITLE_AR}</Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {SUBTITLE_AR}
        </Text>
      </View>
      <TouchableOpacity onPress={onMenu} style={styles.iconBtn} hitSlop={8}>
        <Ionicons name="menu" size={26} color={AppColors.chromeForeground} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: AppColors.chromeForeground,
    fontSize: 20,
    fontWeight: '700',
    writingDirection: 'rtl',
    textAlign: 'center',
    lineHeight: 24,
  },
  subtitle: {
    color: AppColors.chromeForegroundMuted,
    fontSize: 11,
    writingDirection: 'rtl',
    textAlign: 'center',
    lineHeight: 14,
  },
});
