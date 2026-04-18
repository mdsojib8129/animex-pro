import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  FlatList,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, Anime } from '../../src/api';
import { Colors, Spacing, Radius } from '../../src/theme';
import { useAuth } from '../../src/auth';

const { width } = Dimensions.get('window');
const HERO_HEIGHT = Math.min(width * 1.25, 560);
const POSTER_W = 130;
const POSTER_H = 190;
const PAGE_SIZE = 12;

type RailKind = 'trending' | 'popular' | 'latest';

function useRailPagination(kind: RailKind) {
  const [items, setItems] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const skipRef = useRef(0);

  const load = useCallback(
    async (reset = false) => {
      if (loading || (!hasMore && !reset)) return;
      setLoading(true);
      const skip = reset ? 0 : skipRef.current;
      try {
        const fn =
          kind === 'trending' ? api.trending : kind === 'popular' ? api.popular : api.latest;
        const page = (await fn(skip, PAGE_SIZE)) as Anime[];
        if (reset) {
          setItems(page);
          skipRef.current = page.length;
        } else {
          setItems((prev) => [...prev, ...page]);
          skipRef.current = skip + page.length;
        }
        setHasMore(page.length === PAGE_SIZE);
      } finally {
        setLoading(false);
      }
    },
    [kind, loading, hasMore]
  );

  const reset = useCallback(() => {
    skipRef.current = 0;
    setHasMore(true);
    load(true);
  }, [load]);

  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { items, loading, hasMore, loadMore: () => load(false), reset };
}

function Rail({
  title,
  kind,
  filter,
  onSeeAll,
  onPress,
  testID,
}: {
  title: string;
  kind: RailKind;
  filter: string | null;
  onSeeAll: () => void;
  onPress: (a: Anime) => void;
  testID?: string;
}) {
  const { items, loading, hasMore, loadMore } = useRailPagination(kind);
  const filtered = filter ? items.filter((a) => a.categories.includes(filter)) : items;
  if (!items.length && loading) {
    return (
      <View style={styles.rail}>
        <Text style={styles.railTitle}>{title}</Text>
        <ActivityIndicator color={Colors.primary} style={{ marginVertical: 20 }} />
      </View>
    );
  }
  if (!filtered.length) return null;
  return (
    <View style={styles.rail} testID={testID}>
      <View style={styles.railHeader}>
        <Text style={styles.railTitle}>{title}</Text>
        <TouchableOpacity onPress={onSeeAll} testID={`see-all-${kind}`}>
          <Text style={styles.seeAll}>See all ›</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(a) => a.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: Spacing.md, gap: 12 }}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (!filter && hasMore && !loading) loadMore();
        }}
        ListFooterComponent={
          !filter && loading && items.length > 0 ? (
            <View style={styles.loadMore}>
              <ActivityIndicator color={Colors.primary} />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`anime-card-${item.id}`}
            activeOpacity={0.85}
            onPress={() => onPress(item)}
            style={styles.posterCard}
          >
            <Image source={{ uri: item.poster }} style={styles.posterImg} />
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={10} color="#F59E0B" />
              <Text style={styles.ratingText}>{item.rating.toFixed(1)}</Text>
            </View>
            <Text numberOfLines={1} style={styles.posterTitle}>
              {item.title}
            </Text>
            <Text numberOfLines={1} style={styles.posterMeta}>
              {item.categories.slice(0, 2).join(' • ')}
            </Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [trendingHero, setTrendingHero] = useState<Anime[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [cont, setCont] = useState<any[]>([]);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [heroIdx, setHeroIdx] = useState(0);

  const loadMeta = useCallback(async () => {
    try {
      const [hero, cats, cw] = await Promise.all([
        api.trending(0, 6),
        api.categories(),
        api.continueWatching().catch(() => []),
      ]);
      setTrendingHero(hero as Anime[]);
      setCategories(cats);
      setCont(cw as any[]);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useFocusEffect(
    useCallback(() => {
      api
        .continueWatching()
        .then((cw) => setCont(cw as any[]))
        .catch(() => {});
    }, [])
  );

  useEffect(() => {
    if (trendingHero.length <= 1) return;
    const t = setInterval(() => setHeroIdx((i) => (i + 1) % trendingHero.length), 6000);
    return () => clearInterval(t);
  }, [trendingHero.length]);

  const hero = trendingHero[heroIdx];

  const openBrowse = (type: string, label: string) =>
    router.push({ pathname: '/browse', params: { type, label } });

  return (
    <View style={styles.root} testID="home-screen">
      <SafeAreaView edges={['top']} style={{ backgroundColor: 'transparent' }}>
        <View />
      </SafeAreaView>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadMeta();
            }}
            tintColor={Colors.primary}
          />
        }
      >
        {hero ? (
          <TouchableOpacity
            activeOpacity={0.95}
            onPress={() => router.push(`/anime/${hero.id}`)}
            style={styles.hero}
            testID="home-hero"
          >
            <Image source={{ uri: hero.banner }} style={StyleSheet.absoluteFillObject} />
            <LinearGradient
              colors={['transparent', 'rgba(3,3,5,0.4)', Colors.bg]}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.heroTop}>
              <View style={styles.brandRow}>
                <View style={styles.logoDot}>
                  <Ionicons name="play" size={14} color="#fff" />
                </View>
                <Text style={styles.brandTxt}>AnimeX</Text>
                {user?.role === 'admin' ? (
                  <TouchableOpacity
                    testID="home-admin-btn"
                    onPress={() => router.push('/admin')}
                    style={styles.adminPill}
                  >
                    <Ionicons name="shield-checkmark" size={12} color={Colors.primary} />
                    <Text style={styles.adminPillTxt}>Admin</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <TouchableOpacity
                style={styles.searchShortcut}
                onPress={() => router.push('/(tabs)/search')}
                testID="home-search-shortcut"
              >
                <Ionicons name="search" size={18} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.heroContent}>
              <Text style={styles.heroBadge}>#{heroIdx + 1} TRENDING NOW</Text>
              <Text numberOfLines={2} style={styles.heroTitle}>
                {hero.title}
              </Text>
              <View style={styles.heroMeta}>
                <Text style={styles.heroMetaTxt}>{hero.year}</Text>
                <View style={styles.dot} />
                <Text style={styles.heroMetaTxt}>
                  {hero.categories.slice(0, 2).join(' • ')}
                </Text>
                <View style={styles.dot} />
                <View style={styles.heroRating}>
                  <Ionicons name="star" size={12} color="#F59E0B" />
                  <Text style={styles.heroMetaTxt}> {hero.rating.toFixed(1)}</Text>
                </View>
              </View>
              <View style={styles.heroActions}>
                <TouchableOpacity
                  testID="hero-play"
                  style={styles.playBtn}
                  onPress={() => router.push(`/anime/${hero.id}`)}
                >
                  <Ionicons name="play" size={16} color="#fff" />
                  <Text style={styles.playBtnTxt}>Play</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="hero-info"
                  style={styles.infoBtn}
                  onPress={() => router.push(`/anime/${hero.id}`)}
                >
                  <Ionicons name="information-circle-outline" size={16} color="#fff" />
                  <Text style={styles.infoBtnTxt}>More Info</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.dots}>
                {trendingHero.slice(0, 5).map((_, i) => (
                  <View
                    key={i}
                    style={[styles.dotIndicator, i === heroIdx && styles.dotIndicatorActive]}
                  />
                ))}
              </View>
            </View>
          </TouchableOpacity>
        ) : null}

        {cont.length > 0 ? (
          <View style={styles.rail} testID="continue-watching-rail">
            <Text style={styles.railTitle}>Continue Watching</Text>
            <FlatList
              data={cont}
              keyExtractor={(x) => x.anime.id + x.episode_id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: Spacing.md, gap: 12 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => router.push(`/anime/${item.anime.id}`)}
                  style={styles.cwCard}
                >
                  <Image source={{ uri: item.anime.banner }} style={styles.cwImg} />
                  <LinearGradient
                    colors={['transparent', 'rgba(3,3,5,0.9)']}
                    style={styles.cwOverlay}
                  />
                  <View style={styles.cwPlay}>
                    <Ionicons name="play" size={18} color="#fff" />
                  </View>
                  <View style={styles.cwInfo}>
                    <Text numberOfLines={1} style={styles.cwTitle}>
                      {item.anime.title}
                    </Text>
                    <View style={styles.cwProgressWrap}>
                      <View
                        style={[
                          styles.cwProgressBar,
                          {
                            width: `${Math.max(5, Math.min(100, item.progress * 100))}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        ) : null}

        <View style={styles.rail}>
          <View style={styles.railHeader}>
            <Text style={styles.railTitle}>Categories</Text>
            <TouchableOpacity onPress={() => openBrowse('all', 'All Anime')} testID="see-all-all">
              <Text style={styles.seeAll}>See all ›</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: Spacing.md, gap: 8 }}
          >
            {categories.map((c) => (
              <TouchableOpacity
                key={c}
                testID={`category-chip-${c}`}
                style={[styles.chip, activeCat === c && styles.chipActive]}
                onPress={() => openBrowse(`category:${c}`, c)}
                onLongPress={() => setActiveCat(activeCat === c ? null : c)}
              >
                <Text style={[styles.chipTxt, activeCat === c && styles.chipTxtActive]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <Rail
          testID="rail-trending"
          title="Trending Now"
          kind="trending"
          filter={activeCat}
          onSeeAll={() => openBrowse('trending', 'Trending Now')}
          onPress={(a) => router.push(`/anime/${a.id}`)}
        />
        <Rail
          testID="rail-popular"
          title="Popular This Season"
          kind="popular"
          filter={activeCat}
          onSeeAll={() => openBrowse('popular', 'Popular This Season')}
          onPress={(a) => router.push(`/anime/${a.id}`)}
        />
        <Rail
          testID="rail-latest"
          title="Latest Releases"
          kind="latest"
          filter={activeCat}
          onSeeAll={() => openBrowse('latest', 'Latest Releases')}
          onPress={(a) => router.push(`/anime/${a.id}`)}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  hero: { width, height: HERO_HEIGHT, backgroundColor: Colors.surface, justifyContent: 'flex-end' },
  heroTop: {
    position: 'absolute',
    top: 50,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoDot: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTxt: { color: '#fff', fontWeight: '900', fontSize: 18, letterSpacing: -0.5 },
  adminPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(225,29,72,0.15)',
    borderWidth: 1,
    borderColor: Colors.primary,
    marginLeft: 8,
  },
  adminPillTxt: { color: Colors.primary, fontWeight: '700', fontSize: 11 },
  searchShortcut: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroContent: { padding: Spacing.lg, gap: 8 },
  heroBadge: { color: Colors.primary, fontWeight: '800', fontSize: 11, letterSpacing: 1.5 },
  heroTitle: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.8,
    lineHeight: 32,
  },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  heroMetaTxt: { color: Colors.textSecondary, fontSize: 12, fontWeight: '600' },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: Colors.textDisabled },
  heroRating: { flexDirection: 'row', alignItems: 'center' },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  playBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 14 },
  infoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  infoBtnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 12 },
  dotIndicator: { width: 18, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotIndicatorActive: { backgroundColor: Colors.primary, width: 28 },
  rail: { marginTop: Spacing.lg },
  railHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  railTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  seeAll: { color: Colors.primary, fontSize: 13, fontWeight: '700' },
  posterCard: { width: POSTER_W },
  posterImg: {
    width: POSTER_W,
    height: POSTER_H,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  posterTitle: { color: '#fff', fontSize: 13, fontWeight: '700', marginTop: 8 },
  posterMeta: { color: Colors.textSecondary, fontSize: 11, marginTop: 2 },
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
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.glass,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipTxt: { color: Colors.textPrimary, fontSize: 12, fontWeight: '600' },
  chipTxtActive: { color: '#fff', fontWeight: '800' },
  cwCard: { width: 240, height: 140, borderRadius: Radius.md, overflow: 'hidden' },
  cwImg: { width: '100%', height: '100%' },
  cwOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  cwPlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -18,
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(225,29,72,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cwInfo: { position: 'absolute', left: 10, right: 10, bottom: 10, gap: 6 },
  cwTitle: { color: '#fff', fontWeight: '700', fontSize: 13 },
  cwProgressWrap: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  cwProgressBar: { height: 3, borderRadius: 2, backgroundColor: Colors.primary },
  loadMore: { width: 60, justifyContent: 'center', alignItems: 'center' },
});
