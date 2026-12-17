import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors } from '../theme/appColors';
import { PageAppearance } from '../theme/pageAppearance';

type Props = {
  visible: boolean;
  onClose: () => void;
  readingReminder: boolean;
  onReadingReminderChange: (v: boolean) => void;
  pageAppearance: PageAppearance;
  onPageAppearanceChange: (v: PageAppearance) => void;
  onOpenAdkar: () => void;
  onOpenHifz: () => void;
  onSoon: (label: string) => void;
};

function AppearanceChip({
  label,
  selected,
  pageColor,
  inkColor,
  onTap,
}: {
  label: string;
  selected: boolean;
  pageColor: string;
  inkColor: string;
  onTap: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onTap}
      activeOpacity={0.8}
    >
      <View style={[styles.chipPreview, { backgroundColor: pageColor }]}>
        <View style={[styles.chipLine, { backgroundColor: inkColor }]} />
        <View style={[styles.chipLine, { backgroundColor: inkColor, width: '70%' }]} />
        <View style={[styles.chipLine, { backgroundColor: inkColor, width: '85%' }]} />
      </View>
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

function MenuRow({
  title,
  subtitle,
  icon,
  onTap,
  showChevron,
}: {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  onTap: () => void;
  showChevron?: boolean;
}) {
  return (
    <TouchableOpacity style={styles.menuRow} onPress={onTap} activeOpacity={0.7}>
      <Ionicons name={icon} size={24} color={AppColors.headerBlue} />
      <View style={styles.menuRowText}>
        <Text style={styles.menuRowTitle}>{title}</Text>
        <Text style={styles.menuRowSubtitle}>{subtitle}</Text>
      </View>
      {showChevron ? (
        <Ionicons name="chevron-back" size={20} color={AppColors.headerBlue} />
      ) : null}
    </TouchableOpacity>
  );
}

export function MenuSheet({
  visible,
  onClose,
  readingReminder,
  onReadingReminderChange,
  pageAppearance,
  onPageAppearanceChange,
  onOpenAdkar,
  onOpenHifz,
  onSoon,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>القائمة</Text>
          <TouchableOpacity onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={26} color={AppColors.headerBlue} />
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.reminderCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.reminderTitle}>تذكير القراءة</Text>
              <Text style={styles.reminderSub}>تنبيه يومي لمتابعة وردك</Text>
            </View>
            <Switch
              value={readingReminder}
              onValueChange={onReadingReminderChange}
              trackColor={{ false: '#ccc', true: AppColors.fahrasTabSelected }}
              thumbColor={readingReminder ? AppColors.headerBlue : '#f4f3f4'}
            />
          </View>

          <View style={styles.sectionHead}>
            <Ionicons name="sunny-outline" size={22} color={AppColors.headerBlue} />
            <Text style={styles.sectionTitle}>مظهر الصفحات</Text>
          </View>

          <View style={styles.chips}>
            <AppearanceChip
              label="عادي"
              selected={pageAppearance === 'normal'}
              pageColor="#FFFFFF"
              inkColor="#222"
              onTap={() => onPageAppearanceChange('normal')}
            />
            <AppearanceChip
              label="دافئ"
              selected={pageAppearance === 'warm'}
              pageColor="#F3E9D1"
              inkColor="#2A2118"
              onTap={() => onPageAppearanceChange('warm')}
            />
            <AppearanceChip
              label="ليلي"
              selected={pageAppearance === 'night'}
              pageColor="#1F1C18"
              inkColor="#F5EFE4"
              onTap={() => onPageAppearanceChange('night')}
            />
          </View>

          <MenuRow
            title="الورد اليومي"
            subtitle="حدّد وردك اليومي"
            icon="locate-outline"
            onTap={() => onSoon('الورد اليومي')}
          />
          <View style={styles.divider} />
          <MenuRow
            title="أذكار وأدعية متنوعة"
            subtitle="أذكار الصباح والمساء والنوم وأدعية كل مناسبة"
            icon="sparkles-outline"
            showChevron
            onTap={onOpenAdkar}
          />
          <View style={styles.divider} />
          <MenuRow
            title="مساعد الحفظ (تجريبي)"
            subtitle="اقرأ من حفظك ودع الجهاز يتابعك"
            icon="bulb-outline"
            showChevron
            onTap={onOpenHifz}
          />
        </ScrollView>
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
    backgroundColor: AppColors.sheetBg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    maxHeight: '85%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#BDBDBD',
    marginTop: 8,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: AppColors.headerBlueDark,
    writingDirection: 'rtl',
  },
  reminderCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    gap: 12,
  },
  reminderTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  reminderSub: {
    fontSize: 12,
    color: '#666',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 2,
  },
  sectionHead: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.headerBlueDark,
    writingDirection: 'rtl',
  },
  chips: {
    flexDirection: 'row-reverse',
    gap: 10,
    marginBottom: 20,
  },
  chip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#DDD',
    backgroundColor: '#fff',
    padding: 8,
    alignItems: 'center',
  },
  chipSelected: {
    borderColor: AppColors.headerBlue,
    backgroundColor: AppColors.fahrasTabSelected,
  },
  chipPreview: {
    width: '100%',
    height: 48,
    borderRadius: 8,
    padding: 8,
    justifyContent: 'space-evenly',
    marginBottom: 6,
  },
  chipLine: {
    height: 3,
    borderRadius: 2,
    width: '100%',
    opacity: 0.7,
  },
  chipLabel: {
    fontSize: 13,
    color: '#444',
    fontWeight: '600',
  },
  chipLabelSelected: {
    color: AppColors.headerBlueDark,
  },
  menuRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  menuRowText: {
    flex: 1,
  },
  menuRowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  menuRowSubtitle: {
    fontSize: 12,
    color: '#666',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: AppColors.fahrasDivider,
  },
});
