import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { api, Anime } from '../../src/api';
import { Colors, Spacing, Radius } from '../../src/theme';

export default function Favorites() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Anime[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await api.listFavorites()) as Anime[];
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRemove = async (id: string) => {
    setItems((prev) => prev.filter((a) => a.id !== id));
    try {
      await api.removeFavorite(id);
    } catch {
      load();
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="favorites-screen">
      <View style={styles.header}>
        <Text style={styles.title}>My List</Text>
        <Text style={styles.subtitle}>{items.length} saved anime</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="heart-outline" size={56} color={Colors.textDisabled} />
          <Text style={styles.emptyTitle}>No favorites yet</Text>
          <Text style={styles.emptyTxt}>
            Tap the heart on any anime to save it for later.
          </Text>
          <TouchableOpacity
            style={styles.browseBtn}
            onPress={() => router.push('/(tabs)/home')}
            testID="favorites-browse-btn"
          >
            <Text style={styles.browseBtnTxt}>Browse Anime</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(a) => a.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{
            padding: Spacing.md,
            paddingBottom: 120,
            gap: 14,
          }}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push(`/anime/${item.id}`)}
              style={styles.card}
              testID={`fav-card-${item.id}`}
            >
              <Image source={{ uri: item.poster }} style={styles.img} />
              <TouchableOpacity
                style={styles.remove}
                onPress={() => onRemove(item.id)}
                testID={`fav-remove-${item.id}`}
              >
                <Ionicons name="heart" size={14} color="#fff" />
              </TouchableOpacity>
              <Text numberOfLines={1} style={styles.cardTitle}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={styles.cardMeta}>
                {item.categories.slice(0, 2).join(' • ')}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { padding: Spacing.md },
  title: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { color: Colors.textSecondary, fontSize: 13, marginTop: 4 },
  card: { flex: 1 },
  img: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  cardTitle: { color: '#fff', fontWeight: '700', fontSize: 13, marginTop: 8 },
  cardMeta: { color: Colors.textSecondary, fontSize: 11, marginTop: 2 },
  remove: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, gap: 10 },
  emptyTitle: { color: '#fff', fontWeight: '800', fontSize: 18, marginTop: 8 },
  emptyTxt: { color: Colors.textSecondary, textAlign: 'center', fontSize: 13 },
  browseBtn: {
    marginTop: Spacing.md,
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: Radius.full,
  },
  browseBtnTxt: { color: '#fff', fontWeight: '800' },
});
