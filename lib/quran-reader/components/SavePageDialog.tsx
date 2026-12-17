import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { surahForPage } from '@/data/catalog';
import { AppColors } from '../theme/appColors';
import { SavedPage } from '../storage/savedPages';

const MAX_NAME = 40;

type Props = {
  visible: boolean;
  page: number;
  editing?: SavedPage | null;
  onClose: () => void;
  onSave: (name: string) => void;
};

export function SavePageDialog({ visible, page, editing, onClose, onSave }: Props) {
  const [name, setName] = useState(editing?.name ?? '');
  const surah = surahForPage(page);
  const tags = ['للحفظ', 'للمراجعة', 'ورد اليوم', `سورة ${surah.nameAr}`];

  React.useEffect(() => {
    if (visible) setName(editing?.name ?? '');
  }, [visible, editing]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <View style={styles.bookmarkCircle}>
              <Ionicons name="bookmark" size={22} color={AppColors.headerBlue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{editing ? 'تعديل الحفظ' : 'حفظ الصفحة'}</Text>
              <Text style={styles.meta}>
                الصفحة {page} · سورة {surah.nameAr}
              </Text>
            </View>
          </View>

          <TextInput
            value={name}
            onChangeText={(t) => setName(t.slice(0, MAX_NAME))}
            placeholder="مثال: مراجعة سورة الكهف"
            placeholderTextColor="#888"
            style={styles.input}
            textAlign="right"
            maxLength={MAX_NAME}
            onSubmitEditing={() => onSave(name)}
          />
          <Text style={styles.counter}>
            {name.length}/{MAX_NAME}
          </Text>

          <View style={styles.tags}>
            {tags.map((tag) => (
              <TouchableOpacity
                key={tag}
                style={styles.tag}
                onPress={() => setName(tag.slice(0, MAX_NAME))}
              >
                <Text style={styles.tagText}>{tag}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.saveBtn} onPress={() => onSave(name)}>
              <Ionicons name="checkmark" size={20} color="#fff" />
              <Text style={styles.saveBtnText}>{editing ? 'تحديث' : 'حفظ'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>إلغاء</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.54)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  dialog: {
    backgroundColor: AppColors.fahrasBackground,
    borderRadius: 18,
    padding: 18,
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 12,
  },
  bookmarkCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(43,93,182,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: AppColors.headerBlue,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  meta: {
    fontSize: 13,
    color: 'rgba(43,93,182,0.85)',
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 4,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(43,93,182,0.55)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#1A1A1A',
  },
  counter: {
    alignSelf: 'flex-start',
    fontSize: 11,
    color: '#888',
    marginTop: 4,
    marginBottom: 10,
  },
  tags: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  tag: {
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(43,93,182,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagText: {
    color: AppColors.headerBlue,
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: AppColors.headerBlue,
    borderRadius: 24,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row-reverse',
    gap: 6,
  },
  saveBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cancelText: {
    color: AppColors.headerBlue,
    fontSize: 16,
    fontWeight: '600',
  },
});
