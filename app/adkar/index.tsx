import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { adkarCategories } from '@/lib/quran-reader/adkar/adkarData';
import { AppColors } from '@/lib/quran-reader/theme/appColors';

const BG = '#FDF8EE';

export default function AdkarHubScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom }]}>
      <View style={[styles.appBar, { paddingTop: Math.max(insets.top, 12) }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.backBtn}
        >
          <Ionicons name="chevron-forward" size={28} color="#fff" />
        </TouchableOpacity>
        <View style={styles.appBarText}>
          <Text style={styles.appBarTitle}>أذكار وأدعية متنوعة</Text>
          <Text style={styles.appBarSub}>
            أذكار الصباح والمساء والنوم وأدعية كل مناسبة
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      >
        {adkarCategories.map((cat) => (
          <Pressable
            key={cat.id}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            onPress={() => router.push(`/adkar/${cat.id}` as Href)}
          >
            <Ionicons name={cat.icon} size={28} color={AppColors.headerBlue} />
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{cat.titleAr}</Text>
              <Text style={styles.cardSub}>{cat.subtitleAr}</Text>
            </View>
            <Ionicons name="chevron-back" size={22} color={AppColors.headerBlue} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
  },
  appBar: {
    backgroundColor: AppColors.headerBlue,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 14,
    gap: 4,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarText: {
    flex: 1,
  },
  appBarTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  appBarSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    marginTop: 2,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  list: {
    padding: 16,
    gap: 10,
  },
  card: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  cardPressed: {
    opacity: 0.85,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  cardSub: {
    fontSize: 13,
    color: '#757575',
    marginTop: 4,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
