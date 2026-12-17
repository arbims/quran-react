import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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

import { catalogSurahs, CatalogSurah, searchSurahs } from '@/data/catalog';
import {
  ensureSearchIndexLoaded,
  resolveSearchHit,
  searchAyahs,
} from '../search/quranTextSearch';
import type { AyahSearchHit } from '../search/types';
import { AppColors } from '../theme/appColors';

type Props = {
  visible: boolean;
  onClose: () => void;
  onOpenAyah: (hit: AyahSearchHit) => void;
  onOpenSurah: (surah: CatalogSurah) => void;
};

export function SearchSheet({ visible, onClose, onOpenAyah, onOpenSurah }: Props) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [searching, setSearching] = useState(false);
  const [ayahResults, setAyahResults] = useState<AyahSearchHit[]>([]);
  const [surahResults, setSurahResults] = useState<CatalogSurah[]>(catalogSurahs);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      setLoadingIndex(true);
      await ensureSearchIndexLoaded();
      if (cancelled) return;
      setLoadingIndex(false);
      setSurahResults(catalogSurahs);
      const ayah = await searchAyahs('');
      if (!cancelled) setAyahResults(ayah);
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const runSearch = useCallback(async (text: string) => {
    setSearching(true);
    try {
      const ayah = await searchAyahs(text);
      setAyahResults(ayah);
      setSurahResults(searchSurahs(text));
    } finally {
      setSearching(false);
    }
  }, []);

  const onChangeQuery = (text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void runSearch(text);
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const hasAyah = ayahResults.length > 0;
  const trimmed = query.trim();
  const showSurahs = !hasAyah && surahResults.length > 0 && trimmed.length > 0;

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
              <Text style={styles.title}>البحث</Text>
              <Text style={styles.subtitle}>آية · كلمة · 2:255</Text>
            </View>
            <View style={styles.headerIcon}>
              <Ionicons name="search" size={22} color="#fff" />
            </View>
          </View>

          <View style={styles.searchWrap}>
            <TextInput
              value={query}
              onChangeText={onChangeQuery}
              placeholder="كلمة، آية، 2:255 أو اسم سورة"
              placeholderTextColor="#888"
              style={styles.search}
              textAlign="right"
              autoFocus
            />
            <Ionicons name="search" size={20} color={AppColors.headerBlue} style={styles.searchIcon} />
          </View>

          {loadingIndex ? (
            <View style={styles.center}>
              <ActivityIndicator color={AppColors.headerBlue} size="large" />
            </View>
          ) : hasAyah ? (
            <FlatList
              data={ayahResults}
              keyExtractor={(item) => `a-${item.sourceId}-${item.page}`}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                searching ? (
                  <ActivityIndicator style={{ marginVertical: 8 }} color={AppColors.headerBlue} />
                ) : (
                  <Text style={styles.section}>آيات</Text>
                )
              }
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item: hit }) => (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => {
                    onOpenAyah(resolveSearchHit(hit));
                    onClose();
                  }}
                >
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>ص {hit.page}</Text>
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.ayahText} numberOfLines={2}>
                      {hit.displayText}
                    </Text>
                    <Text style={styles.ayahMeta}>
                      {hit.sourceId} · صفحة {hit.page}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          ) : showSurahs ? (
            <FlatList
              data={surahResults}
              keyExtractor={(item) => `s-${item.id}`}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                searching ? (
                  <ActivityIndicator style={{ marginVertical: 8 }} color={AppColors.headerBlue} />
                ) : (
                  <Text style={styles.section}>السور</Text>
                )
              }
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item: surah }) => (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => {
                    onOpenSurah(surah);
                    onClose();
                  }}
                >
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>ص {surah.startPage}</Text>
                  </View>
                  <Text style={styles.rowTitle}>{surah.nameAr}</Text>
                  <View style={styles.numCircle}>
                    <Text style={styles.numCircleText}>{surah.id}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          ) : (
            <Text style={styles.empty}>{trimmed ? 'لا نتائج' : ''}</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },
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
  headerCenter: { flex: 1, alignItems: 'center' },
  title: { color: AppColors.headerBlue, fontSize: 22, fontWeight: '700' },
  subtitle: { color: 'rgba(43,93,182,0.75)', fontSize: 13 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: AppColors.headerBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    marginHorizontal: 16,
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
  searchIcon: { position: 'absolute', left: 12, top: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  section: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    color: AppColors.headerBlueDark,
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'right',
  },
  empty: {
    padding: 24,
    textAlign: 'center',
    color: '#666',
    fontSize: 16,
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
    paddingVertical: 12,
    gap: 12,
  },
  rowBody: { flex: 1 },
  ayahText: {
    color: '#1A1A1A',
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  ayahMeta: {
    marginTop: 4,
    color: '#666',
    fontSize: 12,
    textAlign: 'right',
    writingDirection: 'rtl',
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
  badgeText: { color: '#333', fontSize: 13, fontWeight: '600' },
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
  numCircleText: { color: AppColors.headerBlue, fontWeight: '700', fontSize: 13 },
});
