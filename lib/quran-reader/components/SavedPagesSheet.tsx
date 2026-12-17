import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { surahForPage } from '@/data/catalog';
import { AppColors } from '../theme/appColors';
import { SavedPage } from '../storage/savedPages';

type Props = {
  visible: boolean;
  pages: SavedPage[];
  onClose: () => void;
  onOpenPage: (page: number) => void;
  onEdit: (entry: SavedPage) => void;
  onDeleteMany: (ids: string[]) => void;
};

function countLabel(n: number) {
  if (n === 0) return 'لا توجد صفحات محفوظة';
  if (n === 1) return 'صفحة واحدة محفوظة';
  if (n === 2) return 'صفحتان محفوظتان';
  if (n >= 3 && n <= 10) return `${n} صفحات محفوظة`;
  return `${n} صفحة محفوظة`;
}

export function SavedPagesSheet({
  visible,
  pages,
  onClose,
  onOpenPage,
  onEdit,
  onDeleteMany,
}: Props) {
  const insets = useSafeAreaInsets();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmDeleteSelected = () => {
    if (selected.size === 0) {
      setSelecting(true);
      return;
    }
    Alert.alert('حذف المحدد؟', `حذف ${selected.size} حفظ؟`, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: () => {
          onDeleteMany([...selected]);
          setSelected(new Set());
          setSelecting(false);
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={26} color={AppColors.headerBlue} />
            </TouchableOpacity>
            <TouchableOpacity onPress={confirmDeleteSelected} disabled={pages.length === 0}>
              <Ionicons
                name={selecting ? 'trash' : 'checkbox-outline'}
                size={24}
                color={pages.length === 0 ? '#aaa' : AppColors.headerBlue}
              />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.title}>الصفحات المحفوظة</Text>
              <Text style={styles.subtitle}>{countLabel(pages.length)}</Text>
            </View>
            {selecting ? (
              <TouchableOpacity
                onPress={() => {
                  setSelecting(false);
                  setSelected(new Set());
                }}
              >
                <Text style={styles.cancelSelect}>إلغاء</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>

          <FlatList
            data={pages}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={
              <Text style={styles.empty}>لم تحفظ أي صفحة بعد</Text>
            }
            renderItem={({ item }) => {
              const surah = surahForPage(item.page);
              const isSelected = selected.has(item.id);
              return (
                <TouchableOpacity
                  style={[styles.row, isSelected && styles.rowSelected]}
                  onPress={() => {
                    if (selecting) toggleSelect(item.id);
                    else {
                      onOpenPage(item.page);
                      onClose();
                    }
                  }}
                  onLongPress={() => {
                    setSelecting(true);
                    toggleSelect(item.id);
                  }}
                >
                  <Ionicons name="bookmark" size={22} color={AppColors.sliderGold} />
                  <View style={styles.rowText}>
                    <Text style={styles.rowName}>{item.name}</Text>
                    <Text style={styles.rowMeta}>
                      الصفحة {item.page} · سورة {surah.nameAr}
                    </Text>
                  </View>
                  {!selecting ? (
                    <TouchableOpacity onPress={() => onEdit(item)} hitSlop={8}>
                      <Ionicons name="create-outline" size={22} color={AppColors.headerBlue} />
                    </TouchableOpacity>
                  ) : (
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={AppColors.headerBlue}
                    />
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    backgroundColor: AppColors.fahrasBackground,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: '55%',
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.25)',
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 4,
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  title: {
    color: AppColors.headerBlue,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    color: 'rgba(43,93,182,0.75)',
    fontSize: 13,
  },
  cancelSelect: {
    color: AppColors.headerBlue,
    fontWeight: '600',
    paddingHorizontal: 8,
  },
  empty: {
    textAlign: 'center',
    color: '#777',
    marginTop: 40,
    writingDirection: 'rtl',
  },
  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AppColors.fahrasDivider,
  },
  rowSelected: {
    backgroundColor: AppColors.fahrasTabSelected,
  },
  rowText: { flex: 1 },
  rowName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  rowMeta: {
    fontSize: 12,
    color: '#666',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 2,
  },
});
