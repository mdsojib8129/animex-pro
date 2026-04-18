import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, Anime, Episode } from '../../src/api';
import { Colors, Spacing, Radius } from '../../src/theme';

const { width } = Dimensions.get('window');
const HERO_H = width * 1.1;

export default function AnimeDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [anime, setAnime] = useState<Anime | null>(null);
  const [loading, setLoading] = useState(true);
  const [fav, setFav] = useState(false);
  const [favLoading, setFavLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getAnime(String(id))
      .then((a) => setAnime(a as Anime))
      .catch(() => setAnime(null))
      .finally(() => setLoading(false));
    api
      .checkFavorite(String(id))
      .then((r: any) => setFav(r.favorited))
      .catch(() => {});
  }, [id]);

  const toggleFav = async () => {
    if (!anime) return;
    setFavLoading(true);
    try {
      if (fav) {
        await api.removeFavorite(anime.id);
        setFav(false);
      } else {
        await api.addFavorite(anime.id);
        setFav(true);
      }
    } finally {
      setFavLoading(false);
    }
  };

  const playEpisode = (ep: Episode) => {
    if (!anime) return;
    router.push({
      pathname: '/player',
      params: {
        animeId: anime.id,
        episodeId: ep.id,
        title: anime.title,
        episodeTitle: ep.title,
        videoUrl: ep.video_url,
        subtitleUrl: ep.subtitle_url || '',
      },
    });
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  if (!anime) {
    return (
      <SafeAreaView style={styles.loading}>
        <Text style={{ color: '#fff' }}>Anime not found</Text>
      </SafeAreaView>
    );
  }

  const firstEp = anime.episodes?.[0];

  return (
    <View style={styles.root} testID="anime-detail-screen">
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Image source={{ uri: anime.banner }} style={StyleSheet.absoluteFillObject} />
          <LinearGradient
            colors={['rgba(3,3,5,0.3)', 'rgba(3,3,5,0.3)', Colors.bg]}
            style={StyleSheet.absoluteFillObject}
          />
          <SafeAreaView edges={['top']}>
            <View style={styles.topBar}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => router.back()}
                testID="detail-back"
              >
                <Ionicons name="chevron-back" size={22} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={toggleFav}
                disabled={favLoading}
                testID="detail-fav-btn"
              >
                <Ionicons
                  name={fav ? 'heart' : 'heart-outline'}
                  size={22}
                  color={fav ? Colors.primary : '#fff'}
                />
              </TouchableOpacity>
            </View>
          </SafeAreaView>

          <View style={styles.heroContent}>
            <Text style={styles.title}>{anime.title}</Text>
            <View style={styles.metaRow}>
              <View style={styles.star}>
                <Ionicons name="star" size={12} color="#F59E0B" />
                <Text style={styles.starTxt}>{anime.rating.toFixed(1)}</Text>
              </View>
              <Text style={styles.metaTxt}>{anime.year}</Text>
              <Text style={styles.metaTxt}>
                {anime.episodes.length} EP
              </Text>
              <Text style={[styles.metaTxt, { textTransform: 'capitalize' }]}>
                {anime.status.replace('_', ' ')}
              </Text>
            </View>
            <View style={styles.tags}>
              {anime.categories.map((c) => (
                <View key={c} style={styles.tag}>
                  <Text style={styles.tagTxt}>{c}</Text>
                </View>
              ))}
            </View>
            {firstEp ? (
              <TouchableOpacity
                style={styles.playBtn}
                onPress={() => playEpisode(firstEp)}
                testID="detail-play-btn"
              >
                <Ionicons name="play" size={18} color="#fff" />
                <Text style={styles.playBtnTxt}>Play Episode 1</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Synopsis</Text>
          <Text style={styles.desc}>{anime.description}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Episodes ({anime.episodes.length})</Text>
          <View style={{ gap: 10 }}>
            {anime.episodes.map((ep) => (
              <TouchableOpacity
                key={ep.id}
                style={styles.episode}
                onPress={() => playEpisode(ep)}
                activeOpacity={0.85}
                testID={`episode-${ep.number}`}
              >
                <View style={styles.epThumb}>
                  <Image source={{ uri: anime.banner }} style={StyleSheet.absoluteFillObject} />
                  <View style={styles.epPlay}>
                    <Ionicons name="play" size={16} color="#fff" />
                  </View>
                  <View style={styles.epNum}>
                    <Text style={styles.epNumTxt}>{ep.number}</Text>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.epTitle}>{ep.title}</Text>
                  <Text style={styles.epMeta}>
                    {Math.floor(ep.duration / 60)} min
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.textDisabled} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  loading: { flex: 1, backgroundColor: Colors.bg, alignItems: 'center', justifyContent: 'center' },
  hero: { width, height: HERO_H, justifyContent: 'flex-end' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroContent: { padding: Spacing.lg, gap: 10 },
  title: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.5, lineHeight: 32 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  star: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starTxt: { color: '#F59E0B', fontSize: 12, fontWeight: '800' },
  metaTxt: { color: Colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  tags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  tagTxt: { color: '#fff', fontSize: 11, fontWeight: '700' },
  playBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
  },
  playBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  section: { padding: Spacing.md, gap: 12 },
  sectionTitle: { color: '#fff', fontWeight: '900', fontSize: 18 },
  desc: { color: Colors.textSecondary, fontSize: 13, lineHeight: 20 },
  episode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  epThumb: {
    width: 110,
    height: 66,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceElevated,
    position: 'relative',
  },
  epPlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -14,
    marginTop: -14,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(225,29,72,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  epNum: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  epNumTxt: { color: '#fff', fontSize: 10, fontWeight: '800' },
  epTitle: { color: '#fff', fontWeight: '700', fontSize: 14 },
  epMeta: { color: Colors.textSecondary, fontSize: 11, marginTop: 3 },
});
