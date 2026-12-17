import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { HifzState } from '../hifz/hifzTypes';
import { AppColors } from '../theme/appColors';

type Props = {
  state: HifzState;
  onStop: () => void;
  onRetry: () => void;
};

export function HifzSessionBar({ state, onStop, onRetry }: Props) {
  const insets = useSafeAreaInsets();
  const listening = state.phase === 'listening';
  const preparing = state.phase === 'preparing';
  const error = state.phase === 'error';

  const title = preparing
    ? 'جاري تجهيز مساعد الحفظ…'
    : listening
      ? 'يستمع… اقرأ بوضوح'
      : (state.errorMessage ?? 'مساعد الحفظ');

  const iconName = preparing
    ? 'hourglass-outline'
    : error
      ? 'alert-circle-outline'
      : 'mic';

  const iconColor = listening
    ? '#FF5252'
    : error
      ? '#C62828'
      : AppColors.headerBlue;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}
    >
      <View style={[styles.bar, error && styles.barError]}>
        <Ionicons name={iconName} size={22} color={iconColor} />
        <View style={styles.textCol}>
          <Text
            style={[styles.title, error && styles.titleError]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {listening ? (
            <Text style={styles.stats} numberOfLines={1}>
              {`مكشوف ${state.revealedCount} • أخطاء ${state.mistakeCount}`}
              {state.lastHeard ? ` • ${state.lastHeard}` : ''}
            </Text>
          ) : null}
        </View>
        {error ? (
          <TouchableOpacity onPress={onRetry} style={styles.retryBtn}>
            <Text style={styles.retryText}>إعادة</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={onStop}
          style={[styles.stopBtn, error && styles.stopBtnError]}
        >
          <Text style={styles.stopText}>{error ? 'إغلاق' : 'إنهاء'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    zIndex: 40,
  },
  bar: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FDF8EE',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  barError: {
    backgroundColor: '#FFEBEE',
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  titleError: {
    color: '#B71C1C',
  },
  stats: {
    marginTop: 2,
    fontSize: 12,
    color: '#616161',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  retryText: {
    color: AppColors.headerBlue,
    fontWeight: '700',
    fontSize: 14,
  },
  stopBtn: {
    backgroundColor: AppColors.headerBlue,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stopBtnError: {
    backgroundColor: '#C62828',
  },
  stopText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
