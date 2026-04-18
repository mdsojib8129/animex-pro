import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, Anime } from '../src/api';
import { Colors, Spacing, Radius } from '../src/theme';

const { width } = Dimensions.get('window');
const PAGE_SIZE = 20;
const TILE_W = (width - Spacing.md * 3) / 2;

export default function Browse() {
  const router = useRouter();
  const { type, label } = useLocalSearchParams<{ type: string; label: string }>();
  const [items, setItems] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [total, setTotal] = useState<number | null>(null);
  const skipRef = useRef(0);

  const fetchPage = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    const skip = skipRef.current;
    try {
      let newItems: Anime[] = [];
      if (type === 'trending' || type === 'popular' || type === 'latest') {
        const fn = type === 'trending' ? api.trending : type === 'popular' ? api.popular : api.latest;
        newItems = (await fn(skip, PAGE_SIZE)) as Anime[];
      } else if (typeof type === 'string' && type.startsWith('category:')) {
        const cat = type.replace('category:', '');
        const res = (await api.byCategory(cat, skip, PAGE_SIZE)) as any;
        newItems = res.items || [];
        if (res.total != null) setTotal(res.total);
      } else {
        const res = (await api.all(skip, PAGE_SIZE, 'rating')) as any;
        newItems = res.items || [];
        if (res.total != null) setTotal(res.total);
      }
      setItems((prev) => [...prev, ...newItems]);
      skipRef.current = skip + newItems.length;
      setHasMore(newItems.length === PAGE_SIZE);
    } finally {
      setLoading(false);
    }
  }, [type, loading, hasMore]);

  useEffect(() => {
    // reset & initial load
    skipRef.current = 0;
    setItems([]);
    setHasMore(true);
    setTotal(null);
    fetchPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="browse-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} testID="browse-back">
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.title}>
            {label || 'Browse'}
          </Text>
          {total != null ? <Text style={styles.count}>{total} anime</Text> : null}
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(a, i) => a.id + '_' + i}
        numColumns={2}
        columnWrapperStyle={{ gap: Spacing.md, paddingHorizontal: Spacing.md }}
        contentContainerStyle={{ paddingBottom: 80, gap: 14, paddingTop: 10 }}
        onEndReachedThreshold={0.5}
        onEndReached={fetchPage}
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
          ) : !hasMore && items.length ? (
            <Text style={styles.footer}>— End of list —</Text>
          ) : null
        }
        ListEmptyComponent={
          !loading ? <Text style={styles.empty}>No anime found.</Text> : null
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`browse-card-${item.id}`}
            activeOpacity={0.85}
            onPress={() => router.push(`/anime/${item.id}`)}
            style={{ width: TILE_W }}
          >
            <Image source={{ uri: item.poster }} style={styles.poster} />
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={10} color="#F59E0B" />
              <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
            </View>
            <Text numberOfLines={1} style={styles.cardTitle}>
              {item.title}
            </Text>
            <Text numberOfLines={1} style={styles.cardMeta}>
              {item.categories.slice(0, 2).join(' • ')}
            </Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Spacing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '900' },
  count: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  poster: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  cardTitle: { color: '#fff', fontWeight: '700', fontSize: 13, marginTop: 8 },
  cardMeta: { color: Colors.textSecondary, fontSize: 11, marginTop: 2 },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.8)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  ratingText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  footer: {
    textAlign: 'center',
    color: Colors.textDisabled,
    fontSize: 12,
    marginTop: 20,
  },
  empty: {
    textAlign: 'center',
    color: Colors.textSecondary,
    marginTop: 40,
  },
});
