import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  catalogHizb,
  catalogJuzz,
  catalogSurahs,
  CatalogHizb,
  CatalogJuzz,
  CatalogSurah,
  searchSurahs,
} from '@/data/catalog';
import { AppColors } from '../theme/appColors';

type Props = {
  visible: boolean;
  onClose: () => void;
  onGoToPage: (page: number) => void;
};

function PageBadge({ page }: { page: number }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>ص {page}</Text>
    </View>
  );
}

function NumberCircle({ n }: { n: number }) {
  return (
    <View style={styles.numCircle}>
      <Text style={styles.numCircleText}>{n}</Text>
    </View>
  );
}

export function IndexSheet({ visible, onClose, onGoToPage }: Props) {
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState(0);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => searchSurahs(query), [query]);

  const go = (page: number) => {
    onGoToPage(page);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={28} color={AppColors.headerBlue} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.title}>الفهرس</Text>
              <Text style={styles.subtitle}>{catalogSurahs.length} سورة</Text>
            </View>
            <View style={styles.headerIcon}>
              <Ionicons name="list" size={22} color="#fff" />
            </View>
          </View>

          <View style={styles.segments}>
            {['السور', 'الأجزاء', 'الأحزاب'].map((label, i) => (
              <TouchableOpacity
                key={label}
                style={[styles.segment, segment === i && styles.segmentActive]}
                onPress={() => setSegment(i)}
              >
                <Text style={[styles.segmentText, segment === i && styles.segmentTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {segment === 0 ? (
            <View style={styles.searchWrap}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="...ابحث عن سورة"
                placeholderTextColor="#888"
                style={styles.search}
                textAlign="right"
              />
              <Ionicons name="search" size={20} color={AppColors.headerBlue} style={styles.searchIcon} />
            </View>
          ) : null}

          {segment === 0 ? (
            <FlatList
              data={filtered}
              keyExtractor={(item) => `s-${item.id}`}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item }: { item: CatalogSurah }) => (
                <TouchableOpacity style={styles.row} onPress={() => go(item.startPage)}>
                  <PageBadge page={item.startPage} />
                  <Text style={styles.rowTitle}>{item.nameAr}</Text>
                  <NumberCircle n={item.id} />
                </TouchableOpacity>
              )}
            />
          ) : null}

          {segment === 1 ? (
            <FlatList
              data={catalogJuzz}
              keyExtractor={(item) => `j-${item.number}`}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item }: { item: CatalogJuzz }) => (
                <TouchableOpacity style={styles.row} onPress={() => go(item.startPage)}>
                  <PageBadge page={item.startPage} />
                  <Text style={styles.rowTitle}>الجزء {item.number}</Text>
                  <NumberCircle n={item.number} />
                </TouchableOpacity>
              )}
            />
          ) : null}

          {segment === 2 ? (
            <FlatList
              data={catalogHizb}
              keyExtractor={(item) => `h-${item.number}`}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item }: { item: CatalogHizb }) => (
                <TouchableOpacity style={styles.row} onPress={() => go(item.startPage)}>
                  <PageBadge page={item.startPage} />
                  <Text style={styles.rowTitle}>الحزب {item.number}</Text>
                  <NumberCircle n={item.number} />
                </TouchableOpacity>
              )}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    backgroundColor: AppColors.fahrasBackground,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: '88%',
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.25)',
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    color: AppColors.headerBlue,
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    color: 'rgba(43,93,182,0.75)',
    fontSize: 13,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: AppColors.headerBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segments: {
    flexDirection: 'row-reverse',
    marginHorizontal: 16,
    backgroundColor: AppColors.fahrasTabTrack,
    borderRadius: 12,
    padding: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: AppColors.fahrasTabSelected,
  },
  segmentText: {
    color: '#555',
    fontWeight: '600',
    fontSize: 14,
  },
  segmentTextActive: {
    color: AppColors.headerBlueDark,
  },
  searchWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    position: 'relative',
  },
  search: {
    backgroundColor: AppColors.fahrasSearchFill,
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    paddingLeft: 44,
    fontSize: 15,
    color: '#1A1A1A',
  },
  searchIcon: {
    position: 'absolute',
    left: 12,
    top: 14,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: AppColors.fahrasDivider,
    marginHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowTitle: {
    flex: 1,
    textAlign: 'center',
    color: AppColors.headerBlueDark,
    fontSize: 16,
    fontWeight: '600',
    writingDirection: 'rtl',
  },
  badge: {
    backgroundColor: AppColors.fahrasPageBadge,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 52,
    alignItems: 'center',
  },
  badgeText: {
    color: '#333',
    fontSize: 13,
    fontWeight: '600',
  },
  numCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: AppColors.headerBlue,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numCircleText: {
    color: AppColors.headerBlue,
    fontWeight: '700',
    fontSize: 13,
  },
});
