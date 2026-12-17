import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { catalogSurahs } from '@/data/catalog';
import type { HifzStartMode, HifzState } from '../hifz/hifzTypes';
import { HifzSpeechSession } from '../hifz/hifzSpeech';
import { AppColors } from '../theme/appColors';

type Props = {
  visible: boolean;
  state: HifzState;
  onClose: () => void;
  onStartModeChange: (mode: HifzStartMode) => void;
  onHideAyahNumbersChange: (value: boolean) => void;
  onStartSurahAyahChange: (surah: number, ayah: number) => void;
  onStart: () => void;
};

export function HifzSetupSheet({
  visible,
  state,
  onClose,
  onStartModeChange,
  onHideAyahNumbersChange,
  onStartSurahAyahChange,
  onStart,
}: Props) {
  const insets = useSafeAreaInsets();
  const [surahPicker, setSurahPicker] = useState(false);
  const [ayahPicker, setAyahPicker] = useState(false);
  const hifzEnabled = useMemo(() => {
    if (Platform.OS === 'web') return false;
    try {
      return HifzSpeechSession.isAvailable;
    } catch {
      return false;
    }
  }, []);

  const surahMeta =
    catalogSurahs.find((s) => s.id === state.startSurah) ?? catalogSurahs[0];
  const ayahOptions = useMemo(
    () => Array.from({ length: surahMeta.ayahCount }, (_, i) => i + 1),
    [surahMeta.ayahCount]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 12), maxHeight: '92%' },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={26} color={AppColors.headerBlue} />
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.title}>مساعد الحفظ (تجريبي)</Text>
              <Text style={styles.subtitle}>
                اقرأ من حفظك ودع الجهاز يتابعك
              </Text>
            </View>
            <Ionicons
              name="bulb-outline"
              size={28}
              color={AppColors.headerBlue}
            />
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.disclaimer}>
              <Ionicons name="school-outline" size={22} color="#2E7D32" />
              <Text style={styles.disclaimerText}>
                هذا المساعد يعينك على المراجعة، ولا يغني عن العرض على شيخ لتصحيح
                التجويد والنطق.
              </Text>
            </View>

            <Text style={styles.sectionTitle}>من أين تبدأ؟</Text>
            <View style={styles.toggleRow}>
              <Seg
                label="الصفحة الحالية"
                selected={state.startMode === 'currentPage'}
                onTap={() => onStartModeChange('currentPage')}
              />
              <Seg
                label="سورة وآية"
                selected={state.startMode === 'surahAyah'}
                onTap={() => onStartModeChange('surahAyah')}
              />
            </View>
            <Text style={styles.hint}>
              {state.startMode === 'currentPage'
                ? 'تبدأ من أول الصفحة المفتوحة أمامك'
                : 'اختر السورة والآية للبداية'}
            </Text>

            {state.startMode === 'surahAyah' ? (
              <View style={styles.pickers}>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => {
                    setAyahPicker(false);
                    setSurahPicker((v) => !v);
                  }}
                >
                  <Text style={styles.pickerLabel}>السورة</Text>
                  <Text style={styles.pickerValue}>{surahMeta.nameAr}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => {
                    setSurahPicker(false);
                    setAyahPicker((v) => !v);
                  }}
                >
                  <Text style={styles.pickerLabel}>الآية</Text>
                  <Text style={styles.pickerValue}>{state.startAyah}</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {surahPicker ? (
              <View style={styles.listBox}>
                <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                  {catalogSurahs.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={styles.listRow}
                      onPress={() => {
                        onStartSurahAyahChange(s.id, 1);
                        setSurahPicker(false);
                      }}
                    >
                      <Text style={styles.listRowText}>
                        {s.id}. {s.nameAr}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {ayahPicker ? (
              <View style={styles.listBox}>
                <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                  {ayahOptions.map((a) => (
                    <TouchableOpacity
                      key={a}
                      style={styles.listRow}
                      onPress={() => {
                        onStartSurahAyahChange(state.startSurah, a);
                        setAyahPicker(false);
                      }}
                    >
                      <Text style={styles.listRowText}>{a}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
              خيارات العرض
            </Text>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchTitle}>إخفاء أرقام الآيات</Text>
                <Text style={styles.switchSub}>تبقى البسملة ظاهرة دائماً</Text>
              </View>
              <Switch
                value={state.hideAyahNumbers}
                onValueChange={onHideAyahNumbersChange}
                trackColor={{
                  false: '#ccc',
                  true: AppColors.fahrasTabSelected,
                }}
                thumbColor={
                  state.hideAyahNumbers ? AppColors.headerBlue : '#f4f3f4'
                }
              />
            </View>

            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
              كيف يعمل؟
            </Text>
            <HowRow
              icon="eye-off-outline"
              text="تُخفى كلمات المقطع. اقرأ بصوت واضح، فتظهر الكلمة عندما يتعرّف عليها الجهاز بثبات، والأخطاء تُسطَّر بالأحمر."
            />
            <HowRow
              icon="book-outline"
              text="تابع القراءة كما تشاء؛ تُقلب الصفحات تلقائياً مع تقدّمك، ويمكنك الضغط على «إنهاء» في أي وقت."
            />
            <HowRow
              icon="information-circle-outline"
              text="قد يخطئ التعرّف الآلي؛ الاختلاف وحده ليس بالضرورة خطأً منك، ولا يقيّم التشكيل أو التجويد أو جودة النطق."
            />
          </ScrollView>

          <TouchableOpacity
            style={[styles.startBtn, !hifzEnabled && styles.startBtnDisabled]}
            disabled={!hifzEnabled}
            onPress={onStart}
            activeOpacity={0.85}
          >
            <Ionicons name="mic" size={20} color="#fff" />
            <Text style={styles.startBtnText}>
              {hifzEnabled ? 'ابدأ' : 'غير متاح على الويب'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function Seg({
  label,
  selected,
  onTap,
}: {
  label: string;
  selected: boolean;
  onTap: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.seg, selected && styles.segSelected]}
      onPress={onTap}
      activeOpacity={0.8}
    >
      <Text style={[styles.segText, selected && styles.segTextSelected]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function HowRow({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}) {
  return (
    <View style={styles.howRow}>
      <Ionicons name={icon} size={20} color={AppColors.headerBlue} />
      <Text style={styles.howText}>{text}</Text>
    </View>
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
    backgroundColor: '#FDF8EE',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#BDBDBD',
    marginTop: 8,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  headerText: {
    flex: 1,
    paddingTop: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: AppColors.headerBlueDark,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: '#5A5A5A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  scrollContent: {
    paddingBottom: 12,
  },
  disclaimer: {
    flexDirection: 'row-reverse',
    gap: 10,
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#1B5E20',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 10,
  },
  toggleRow: {
    flexDirection: 'row-reverse',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    padding: 4,
    gap: 4,
  },
  seg: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segSelected: {
    backgroundColor: AppColors.fahrasTabSelected,
  },
  segText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#555',
  },
  segTextSelected: {
    color: AppColors.headerBlueDark,
  },
  hint: {
    marginTop: 8,
    fontSize: 12,
    color: '#616161',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  pickers: {
    flexDirection: 'row-reverse',
    gap: 10,
    marginTop: 10,
  },
  pickerBtn: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    padding: 12,
  },
  pickerLabel: {
    fontSize: 12,
    color: '#777',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  pickerValue: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: '700',
    color: AppColors.headerBlueDark,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  listBox: {
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    overflow: 'hidden',
  },
  listRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EEE',
  },
  listRowText: {
    fontSize: 14,
    color: '#222',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  switchRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  switchSub: {
    fontSize: 12,
    color: '#666',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 2,
  },
  howRow: {
    flexDirection: 'row-reverse',
    gap: 10,
    marginBottom: 12,
  },
  howText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#444',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  startBtn: {
    marginTop: 4,
    height: 48,
    borderRadius: 12,
    backgroundColor: AppColors.headerBlue,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startBtnDisabled: {
    opacity: 0.5,
  },
  startBtnText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
});
