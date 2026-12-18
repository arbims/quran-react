import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLastReadPage } from '@/utils/storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Button, StyleSheet, View } from 'react-native';

import { FIRST_PAGE, LAST_PAGE, LAST_READ_KEY } from '@/lib/quran-reader/constants';
import { AppColors } from '@/lib/quran-reader/theme/appColors';

function isReadingPage(page: number) {
  return Number.isInteger(page) && page >= FIRST_PAGE && page <= LAST_PAGE;
}

export default function SavedPagesScreen() {
  const [lastPage, setLastPage] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    async function fetchLastPage() {
      const current = await AsyncStorage.getItem(LAST_READ_KEY).catch(() => null);
      const page = Number(current);
      if (isReadingPage(page)) {
        setLastPage(page);
        return;
      }

      const legacyIndex = await getLastReadPage();
      if (Number.isInteger(legacyIndex) && legacyIndex !== null && isReadingPage(legacyIndex + 1)) {
        setLastPage(legacyIndex + 1);
      }
    }
    void fetchLastPage();
  }, []);

  const goToLastSavedPage = () => {
    if (lastPage !== null) {
      router.push({ pathname: '/quran-reader', params: { page: String(lastPage) } });
    } else {
      Alert.alert('Aucune page enregistrée.', 'Veuillez sauvegarder une page avant.');
    }
  };

  return (
    <View style={styles.container}>
      <Button
        title={lastPage !== null ? `Aller à la page ${lastPage}` : 'Aucune page sauvegardée'}
        onPress={goToLastSavedPage}
        color={AppColors.brand}
        disabled={lastPage === null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF',
  },
});