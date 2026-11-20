import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { catalogSurahs } from '@/data/catalog';
import { RECITERS, type Reciter } from '../reciters';
import { AppColors } from '../theme/appColors';

type Props = {
  visible: boolean;
  currentPage: number;
  surah: number;
  ayah: number;
  reciter: Reciter;
  onClose: () => void;
  onPlayPage: () => void;
  onPlayContinuous: () => void;
  onSelectReciter: (id: string) => void;
};

/** Aligné sur quran_app ListeningSheet — استماع الصفحة / متواصل / قارئ. */
export function ListeningSheet({
  visible,
  currentPage,
  surah,
  ayah,
  reciter,
  onClose,
  onPlayPage,
  onPlayContinuous,
  onSelectReciter,
}: Props) {
  const insets = useSafeAreaInsets();
  const [reciterPicker, setReciterPicker] = useState(false);
  const surahMeta = catalogSurahs.find((s) => s.id === surah) ?? catalogSurahs[0];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={12} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={AppColors.headerBlue} />
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.title} allowFontScaling={false}>
                الاستماع إلى التلاوة
              </Text>
              <Text style={styles.subtitle} allowFontScaling={false}>
                القارئ: {reciter.nameAr}
              </Text>
            </View>
          </View>

          {reciterPicker ? (
            <View style={styles.pickerWrap}>
              <Text style={styles.pickerTitle} allowFontScaling={false}>
                تغيير القارئ
              </Text>
              <ScrollView
                style={styles.pickerList}
                contentContainerStyle={styles.pickerListContent}
                showsVerticalScrollIndicator={false}
              >
                {RECITERS.map((r, index) => {
                  const selected = r.id === reciter.id;
                  return (
                    <View key={r.id}>
                      {index > 0 ? <View style={styles.divider} /> : null}
                      <TouchableOpacity
                        style={styles.row}
                        activeOpacity={0.7}
                        onPress={() => {
                          onSelectReciter(r.id);
                          setReciterPicker(false);
                        }}
                      >
                        <View style={styles.rowIcon}>
                          <Ionicons
                            name={selected ? 'checkmark-circle' : 'person-outline'}
                            size={24}
                            color={AppColors.headerBlue}
                          />
                        </View>
                        <View style={styles.rowBody}>
                          <Text
                            style={[styles.rowTitle, selected && styles.rowTitleSelected]}
                            allowFontScaling={false}
                          >
                            {r.nameAr}
                          </Text>
                          <Text style={styles.rowSubtitle} allowFontScaling={false}>
                            {r.country === 'TN'
                              ? 'تونس'
                              : r.country === 'LY'
                                ? 'ليبيا'
                                : r.name}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
              <TouchableOpacity
                style={styles.backRow}
                onPress={() => setReciterPicker(false)}
              >
                <Text style={styles.backText} allowFontScaling={false}>
                  رجوع
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <ListenRow
                title="استماع الصفحة"
                subtitle={`الصفحة ${currentPage}`}
                icon="book-outline"
                onPress={() => {
                  onClose();
                  onPlayPage();
                }}
              />
              <View style={styles.divider} />
              <ListenRow
                title="استماع متواصل"
                subtitle={`من سورة ${surahMeta.nameAr} - الآية ${ayah}`}
                icon="list-outline"
                onPress={() => {
                  onClose();
                  onPlayContinuous();
                }}
              />
              <View style={styles.divider} />
              <ListenRow
                title="تغيير القارئ"
                subtitle={reciter.nameAr}
                icon="mic-outline"
                onPress={() => setReciterPicker(true)}
              />
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ListenRow({
  title,
  subtitle,
  icon,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={24} color={AppColors.headerBlue} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} allowFontScaling={false}>
          {title}
        </Text>
        <Text style={styles.rowSubtitle} allowFontScaling={false}>
          {subtitle}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: AppColors.sheetBg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#BDBDBD',
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  closeBtn: {
    padding: 8,
  },
  headerText: {
    flex: 1,
    paddingTop: 10,
    paddingHorizontal: 8,
    alignItems: 'flex-end',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: AppColors.headerBlueDark,
    textAlign: 'right',
  },
  subtitle: {
    fontSize: 14,
    color: AppColors.headerBlue,
    opacity: 0.9,
    marginTop: 4,
    textAlign: 'right',
  },
  pickerWrap: {
    maxHeight: 420,
  },
  pickerList: {
    maxHeight: 340,
  },
  pickerListContent: {
    paddingBottom: 4,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.headerBlueDark,
    textAlign: 'right',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(43,93,182,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 14,
  },
  rowBody: {
    flex: 1,
    alignItems: 'flex-end',
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
  },
  rowTitleSelected: {
    fontWeight: '700',
  },
  rowSubtitle: {
    fontSize: 13,
    color: '#757575',
    marginTop: 3,
    textAlign: 'right',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E0E0E0',
    marginLeft: 56,
  },
  backRow: {
    padding: 16,
    alignItems: 'center',
  },
  backText: {
    fontSize: 16,
    color: AppColors.headerBlue,
    fontWeight: '600',
  },
});
