import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  ayahsOnPage,
  type PageAyahRef,
} from '../audio/pageAyah';
import {
  TALQIN_GAP_OPTIONS,
  TALQIN_REPEAT_OPTIONS,
  type TalqinConfig,
  type TalqinGapId,
  type TalqinRepeatCount,
} from '../audio/talqin';
import { RECITERS, type Reciter } from '../reciters';
import { AppColors } from '../theme/appColors';
import { loadPageLayout } from '../word-data/mushafWordRepository';

type Screen = 'main' | 'reciter' | 'talqin';

type Props = {
  visible: boolean;
  /** Écran affiché à l'ouverture (ex. talqin depuis la barre du bas). */
  initialScreen?: Screen;
  currentPage: number;
  surah: number;
  ayah: number;
  reciter: Reciter;
  onClose: () => void;
  onPlayPage: () => void;
  onPlayContinuous: () => void;
  onPlayTalqin: (config: TalqinConfig) => void;
  onSelectReciter: (id: string) => void;
};

function sameAyah(a: PageAyahRef, b: PageAyahRef) {
  return a.surah === b.surah && a.ayah === b.ayah;
}

function ayahChipLabel(item: PageAyahRef, pageHasMultipleSurahs: boolean) {
  if (!pageHasMultipleSurahs) return String(item.ayah);
  const meta = catalogSurahs.find((s) => s.id === item.surah);
  return `${meta?.nameAr ?? item.surah}:${item.ayah}`;
}

/** Aligné sur quran_app ListeningSheet — استماع + تكرار الآيات للحفظ. */
export function ListeningSheet({
  visible,
  initialScreen = 'main',
  currentPage,
  surah,
  ayah,
  reciter,
  onClose,
  onPlayPage,
  onPlayContinuous,
  onPlayTalqin,
  onSelectReciter,
}: Props) {
  const insets = useSafeAreaInsets();
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [reciterBack, setReciterBack] = useState<Screen>('main');
  const [gapId, setGapId] = useState<TalqinGapId>('1x');
  const [repeatCount, setRepeatCount] = useState<TalqinRepeatCount>(3);
  const [openAyahPicker, setOpenAyahPicker] = useState<'start' | 'end' | null>(
    null
  );
  const [pageAyahs, setPageAyahs] = useState<PageAyahRef[]>([]);
  const [startRef, setStartRef] = useState<PageAyahRef>({ surah, ayah });
  const [endRef, setEndRef] = useState<PageAyahRef>({ surah, ayah });
  const [selectionPage, setSelectionPage] = useState(currentPage);
  const readerPosition = useRef({ page: currentPage, surah, ayah });
  readerPosition.current = { page: currentPage, surah, ayah };

  const surahMeta = catalogSurahs.find((s) => s.id === surah) ?? catalogSurahs[0];
  const pageHasMultipleSurahs = useMemo(() => {
    const ids = new Set(pageAyahs.map((a) => a.surah));
    return ids.size > 1;
  }, [pageAyahs]);

  const startIndex = useMemo(
    () => pageAyahs.findIndex((a) => sameAyah(a, startRef)),
    [pageAyahs, startRef]
  );
  const endIndex = useMemo(
    () => pageAyahs.findIndex((a) => sameAyah(a, endRef)),
    [pageAyahs, endRef]
  );

  const passageHint = useMemo(() => {
    if (pageAyahs.length === 0) {
      return `سورة ${surahMeta.nameAr} · الآية ${ayah}`;
    }
    if (sameAyah(startRef, endRef)) {
      return pageHasMultipleSurahs
        ? `${ayahChipLabel(startRef, true)}`
        : `الآية ${startRef.ayah}`;
    }
    const count = Math.max(1, endIndex - startIndex + 1);
    if (pageHasMultipleSurahs) {
      return `من ${ayahChipLabel(startRef, true)} إلى ${ayahChipLabel(endRef, true)} · ${count} آيات`;
    }
    return `من ${startRef.ayah} إلى ${endRef.ayah} · ${count} آيات`;
  }, [
    pageAyahs.length,
    surahMeta.nameAr,
    ayah,
    startRef,
    endRef,
    pageHasMultipleSurahs,
    startIndex,
    endIndex,
  ]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    // Le suivi audio peut changer de verset ou de page pendant le choix.
    // Figer la page à l'ouverture pour garder le passage choisi intact.
    const opening = readerPosition.current;
    setPageAyahs([]);
    setSelectionPage(opening.page);
    setOpenAyahPicker(null);
    (async () => {
      const layout = await loadPageLayout(opening.page);
      if (cancelled) return;
      const list = ayahsOnPage(layout);
      setPageAyahs(list);
      const currentIdx = list.findIndex(
        (a) => sameAyah(a, opening)
      );
      const start = list[currentIdx >= 0 ? currentIdx : 0] ?? opening;
      setStartRef(start);
      setEndRef(start);
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const resetAndClose = () => {
    setScreen('main');
    setReciterBack('main');
    onClose();
  };

  const openReciter = (back: Screen) => {
    setReciterBack(back);
    setScreen('reciter');
  };

  const selectStart = (item: PageAyahRef, index: number) => {
    setStartRef(item);
    setEndRef((prev) => {
      const prevIdx = pageAyahs.findIndex((a) => sameAyah(a, prev));
      return prevIdx < index ? item : prev;
    });
  };

  const selectEnd = (item: PageAyahRef, index: number) => {
    setEndRef(item);
    setStartRef((prev) => {
      const prevIdx = pageAyahs.findIndex((a) => sameAyah(a, prev));
      return prevIdx < 0 || prevIdx > index ? item : prev;
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={resetAndClose}
      onShow={() => setScreen(initialScreen)}
    >
      <Pressable style={styles.overlay} onPress={resetAndClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <TouchableOpacity
              onPress={resetAndClose}
              hitSlop={12}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={24} color={AppColors.brand} />
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.title} allowFontScaling={false}>
                {screen === 'talqin'
                  ? 'تكرار الآيات للحفظ'
                  : screen === 'reciter'
                    ? 'تغيير القارئ'
                    : 'الاستماع إلى التلاوة'}
              </Text>
              <Text style={styles.subtitle} allowFontScaling={false}>
                {screen === 'talqin'
                  ? `الصفحة ${selectionPage} · ${passageHint}`
                  : `القارئ: ${reciter.nameAr}`}
              </Text>
            </View>
          </View>

          {screen === 'reciter' ? (
            <View style={styles.pickerWrap}>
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
                          setScreen(reciterBack);
                        }}
                      >
                        <View style={styles.rowIcon}>
                          <Ionicons
                            name={
                              selected ? 'checkmark-circle' : 'person-outline'
                            }
                            size={24}
                            color={AppColors.brand}
                          />
                        </View>
                        <View style={styles.rowBody}>
                          <Text
                            style={[
                              styles.rowTitle,
                              selected && styles.rowTitleSelected,
                            ]}
                            allowFontScaling={false}
                          >
                            {r.nameAr}
                          </Text>
                          <Text
                            style={styles.rowSubtitle}
                            allowFontScaling={false}
                          >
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
                onPress={() => setScreen(reciterBack)}
              >
                <Text style={styles.backText} allowFontScaling={false}>
                  رجوع
                </Text>
              </TouchableOpacity>
            </View>
          ) : screen === 'talqin' ? (
            <ScrollView
              style={styles.talqinScroll}
              contentContainerStyle={styles.talqinWrap}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <TouchableOpacity
                style={styles.reciterPickRow}
                activeOpacity={0.75}
                onPress={() => openReciter('talqin')}
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={AppColors.brand}
                />
                <View style={styles.reciterPickBody}>
                  <Text style={styles.reciterPickLabel} allowFontScaling={false}>
                    القارئ
                  </Text>
                  <Text style={styles.reciterPickValue} allowFontScaling={false}>
                    {reciter.nameAr}
                  </Text>
                </View>
                <View style={styles.rowIconSmall}>
                  <Ionicons
                    name="mic-outline"
                    size={20}
                    color={AppColors.brand}
                  />
                </View>
              </TouchableOpacity>

              <Text style={styles.sectionLabel} allowFontScaling={false}>
                من آية إلى آية (صفحة {currentPage})
              </Text>
              <View style={styles.pickers}>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  activeOpacity={0.8}
                  onPress={() =>
                    setOpenAyahPicker((cur) => (cur === 'start' ? null : 'start'))
                  }
                >
                  <Text style={styles.pickerLabel} allowFontScaling={false}>
                    آية البداية
                  </Text>
                  <View style={styles.pickerValueRow}>
                    <Text style={styles.pickerValue} allowFontScaling={false}>
                      {ayahChipLabel(startRef, pageHasMultipleSurahs)}
                    </Text>
                    <Ionicons
                      name={
                        openAyahPicker === 'start'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={16}
                      color={AppColors.brand}
                    />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  activeOpacity={0.8}
                  onPress={() =>
                    setOpenAyahPicker((cur) => (cur === 'end' ? null : 'end'))
                  }
                >
                  <Text style={styles.pickerLabel} allowFontScaling={false}>
                    آية النهاية
                  </Text>
                  <View style={styles.pickerValueRow}>
                    <Text style={styles.pickerValue} allowFontScaling={false}>
                      {ayahChipLabel(endRef, pageHasMultipleSurahs)}
                    </Text>
                    <Ionicons
                      name={
                        openAyahPicker === 'end' ? 'chevron-up' : 'chevron-down'
                      }
                      size={16}
                      color={AppColors.brand}
                    />
                  </View>
                </TouchableOpacity>
              </View>

              {openAyahPicker === 'start' ? (
                <AyahSelectList
                  items={pageAyahs}
                  selected={startRef}
                  pageHasMultipleSurahs={pageHasMultipleSurahs}
                  onSelect={(item, index) => {
                    selectStart(item, index);
                    setOpenAyahPicker(null);
                  }}
                />
              ) : null}
              {openAyahPicker === 'end' ? (
                <AyahSelectList
                  items={
                    startIndex >= 0 ? pageAyahs.slice(startIndex) : pageAyahs
                  }
                  selected={endRef}
                  pageHasMultipleSurahs={pageHasMultipleSurahs}
                  indexOffset={startIndex >= 0 ? startIndex : 0}
                  onSelect={(item, index) => {
                    selectEnd(item, index);
                    setOpenAyahPicker(null);
                  }}
                />
              ) : null}

              <Text style={styles.hint} allowFontScaling={false}>
                {passageHint}
              </Text>

              <Text
                style={[styles.sectionLabel, { marginTop: 18 }]}
                allowFontScaling={false}
              >
                عدد مرات التكرار
              </Text>
              <View style={styles.chipRow}>
                {TALQIN_REPEAT_OPTIONS.map((opt) => {
                  const selected = repeatCount === opt.count;
                  return (
                    <TouchableOpacity
                      key={opt.count}
                      style={[
                        styles.chipWide,
                        opt.count === 0 && styles.chipRepeatWide,
                        selected && styles.chipSelected,
                      ]}
                      onPress={() => setRepeatCount(opt.count)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                        allowFontScaling={false}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text
                style={[styles.sectionLabel, { marginTop: 18 }]}
                allowFontScaling={false}
              >
                وقت التكرار بعد السماع
              </Text>
              <View style={styles.chipRow}>
                {TALQIN_GAP_OPTIONS.map((g) => {
                  const selected = gapId === g.id;
                  return (
                    <TouchableOpacity
                      key={g.id}
                      style={[styles.chipWide, selected && styles.chipSelected]}
                      onPress={() => setGapId(g.id)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                        allowFontScaling={false}
                      >
                        {g.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.hint} allowFontScaling={false}>
                يُسمع المقطع بعدد المرات المختار، ثم صمت لتكرر خلف القارئ.
                «نصف المدة» لحفظ أسرع، و«مستمر» يبقي التكرار بلا حد.
              </Text>

              <TouchableOpacity
                style={[styles.startBtn, (startIndex < 0 || endIndex < startIndex) && { opacity: 0.5 }]}
                disabled={startIndex < 0 || endIndex < startIndex}
                activeOpacity={0.85}
                onPress={() => {
                  onPlayTalqin({
                    startSurah: startRef.surah,
                    startAyah: startRef.ayah,
                    endSurah: endRef.surah,
                    endAyah: endRef.ayah,
                    gapId,
                    repeatCount,
                  });
                  resetAndClose();
                }}
              >
                <Ionicons name="school-outline" size={20} color="#fff" />
                <Text style={styles.startBtnText} allowFontScaling={false}>
                  ابدأ التكرار
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.backRow}
                onPress={() => setScreen('main')}
              >
                <Text style={styles.backText} allowFontScaling={false}>
                  رجوع
                </Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <View>
              <ListenRow
                title="استماع الصفحة"
                subtitle={`الصفحة ${currentPage}`}
                icon="book-outline"
                onPress={() => {
                  resetAndClose();
                  onPlayPage();
                }}
              />
              <View style={styles.divider} />
              <ListenRow
                title="استماع متواصل"
                subtitle={`من سورة ${surahMeta.nameAr} - الآية ${ayah}`}
                icon="list-outline"
                onPress={() => {
                  resetAndClose();
                  onPlayContinuous();
                }}
              />
              <View style={styles.divider} />
              <ListenRow
                title="تكرار الآيات للحفظ"
                subtitle="اختر البداية والنهاية وعدد المرات"
                icon="repeat-outline"
                onPress={() => setScreen('talqin')}
              />
              <View style={styles.divider} />
              <ListenRow
                title="تغيير القارئ"
                subtitle={reciter.nameAr}
                icon="mic-outline"
                onPress={() => openReciter('main')}
              />
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function AyahSelectList({
  items,
  selected,
  pageHasMultipleSurahs,
  indexOffset = 0,
  onSelect,
}: {
  items: PageAyahRef[];
  selected: PageAyahRef;
  pageHasMultipleSurahs: boolean;
  indexOffset?: number;
  onSelect: (item: PageAyahRef, index: number) => void;
}) {
  if (items.length === 0) {
    return (
      <Text style={styles.hint} allowFontScaling={false}>
        لا توجد آيات محمّلة لهذه الصفحة
      </Text>
    );
  }
  return (
    <View style={styles.listBox}>
      <ScrollView
        style={styles.listScroll}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
      >
        {items.map((item, index) => {
          const absoluteIndex = index + indexOffset;
          const isSelected = sameAyah(item, selected);
          return (
            <TouchableOpacity
              key={`${item.surah}:${item.ayah}`}
              style={styles.listRow}
              onPress={() => onSelect(item, absoluteIndex)}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.listRowText, isSelected && styles.listRowSelected]}
                allowFontScaling={false}
              >
                {ayahChipLabel(item, pageHasMultipleSurahs)}
              </Text>
              {isSelected ? (
                <Ionicons
                  name="checkmark"
                  size={18}
                  color={AppColors.brand}
                />
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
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
        <Ionicons name={icon} size={24} color={AppColors.brand} />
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
    maxHeight: '92%',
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
    color: AppColors.brandDark,
    textAlign: 'right',
  },
  subtitle: {
    fontSize: 14,
    color: AppColors.brand,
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
  talqinScroll: {
    maxHeight: 620,
  },
  talqinWrap: {
    paddingHorizontal: 8,
    paddingBottom: 4,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  chipRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-start',
  },
  chipWide: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  chipRepeatWide: {
    paddingHorizontal: 16,
  },
  chipSelected: {
    backgroundColor: AppColors.fahrasTabSelected,
    borderColor: AppColors.brand,
  },
  chipText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#555',
  },
  chipTextSelected: {
    color: AppColors.brandDark,
    fontWeight: '700',
  },
  pickers: {
    flexDirection: 'row-reverse',
    gap: 10,
  },
  pickerBtn: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pickerLabel: {
    fontSize: 12,
    color: '#777',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  pickerValueRow: {
    marginTop: 4,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerValue: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.brandDark,
    textAlign: 'right',
  },
  listBox: {
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    overflow: 'hidden',
  },
  listScroll: {
    maxHeight: 180,
  },
  listRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EEE',
  },
  listRowText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222',
    textAlign: 'right',
  },
  listRowSelected: {
    color: AppColors.brandDark,
    fontWeight: '700',
  },
  hint: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 19,
    color: '#616161',
    textAlign: 'right',
    writingDirection: 'rtl',
    paddingHorizontal: 4,
  },
  reciterPickRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 16,
  },
  reciterPickBody: {
    flex: 1,
    alignItems: 'flex-end',
    marginHorizontal: 10,
  },
  reciterPickLabel: {
    fontSize: 12,
    color: '#757575',
    textAlign: 'right',
  },
  reciterPickValue: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.brandDark,
    textAlign: 'right',
    marginTop: 2,
  },
  rowIconSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: AppColors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtn: {
    marginTop: 20,
    height: 48,
    borderRadius: 12,
    backgroundColor: AppColors.brand,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startBtnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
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
    backgroundColor: AppColors.brandWash,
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
    color: AppColors.brand,
    fontWeight: '600',
  },
});
