import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  adkarCategoryById,
  adkarItemsForCategory,
  AdkarItem,
} from '@/lib/quran-reader/adkar/adkarData';
import { AppColors } from '@/lib/quran-reader/theme/appColors';

const BG = '#FDF8EE';

function AdkarCard({ item }: { item: AdkarItem }) {
  const repeat = item.repeat ?? 1;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>× {repeat}</Text>
        </View>
        {item.reference ? (
          <Text style={styles.reference} numberOfLines={1}>
            {item.reference}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
      </View>
      <Text style={styles.adkarText}>{item.textAr}</Text>
    </View>
  );
}

export default function AdkarCategoryScreen() {
  const insets = useSafeAreaInsets();
  const { categoryId } = useLocalSearchParams<{ categoryId: string }>();
  const category = adkarCategoryById(categoryId ?? '');
  const items = adkarItemsForCategory(categoryId ?? '');

  if (!category) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.missing}>التصنيف غير موجود</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>رجوع</Text>
        </TouchableOpacity>
      </View>
    );
  }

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
        <Text style={styles.appBarTitle}>{category.titleAr}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      >
        {items.map((item, index) => (
          <AdkarCard key={`${category.id}-${index}`} item={item} />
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
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  missing: {
    fontSize: 16,
    color: '#666',
    writingDirection: 'rtl',
  },
  backLink: {
    color: AppColors.headerBlue,
    fontSize: 16,
    fontWeight: '600',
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
  appBarTitle: {
    flex: 1,
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
    paddingRight: 4,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    padding: 16,
  },
  cardTop: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  badge: {
    backgroundColor: 'rgba(43,93,182,0.12)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    color: AppColors.headerBlue,
    fontWeight: '700',
    fontSize: 13,
  },
  reference: {
    flex: 1,
    fontSize: 12,
    color: AppColors.headerBlue,
    fontWeight: '600',
    textAlign: 'left',
    writingDirection: 'rtl',
  },
  adkarText: {
    fontSize: 20,
    lineHeight: 36,
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
