import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api, Anime } from '../src/api';
import { useAuth } from '../src/auth';
import { Colors, Spacing, Radius } from '../src/theme';

const CATEGORIES = ['Action', 'Romance', 'Comedy', 'Adventure', 'Fantasy', 'Sci-Fi', 'Drama'];

export default function AdminDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [stats, setStats] = useState<any>({ users: 0, anime: 0, favorites: 0, history_entries: 0 });
  const [list, setList] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    title: '',
    description: '',
    banner: 'https://images.unsplash.com/photo-1766285511125-cc64f94347d0?w=1200',
    poster: 'https://images.unsplash.com/photo-1746960854615-d99ee8e55b96?w=600',
    year: '2024',
    rating: '8.5',
    trending: true,
    popular: true,
    latest: true,
    categories: [] as string[],
    videoUrls: [
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    ],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([api.adminStats(), api.adminListAnime()]);
      setStats(s);
      setList(l as Anime[]);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (user?.role !== 'admin') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Ionicons name="lock-closed" size={48} color={Colors.textDisabled} />
          <Text style={styles.denyTxt}>Admin access required</Text>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backBtnTxt}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const toggleCat = (c: string) =>
    setForm((f) => ({
      ...f,
      categories: f.categories.includes(c)
        ? f.categories.filter((x) => x !== c)
        : [...f.categories, c],
    }));

  const submit = async () => {
    if (!form.title || !form.description) {
      Alert.alert('Missing fields', 'Please fill title and description');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        banner: form.banner,
        poster: form.poster,
        categories: form.categories.length ? form.categories : ['Action'],
        rating: parseFloat(form.rating) || 8.0,
        year: parseInt(form.year) || 2024,
        status: 'ongoing',
        trending: form.trending,
        popular: form.popular,
        latest: form.latest,
        episodes: form.videoUrls.filter(Boolean).map((url, i) => ({
          number: i + 1,
          title: `Episode ${i + 1}`,
          duration: 1200,
          video_url: url,
        })),
      };
      await api.adminCreateAnime(payload);
      // Fire-and-forget broadcast so existing users are notified
      api
        .adminBroadcast(
          'New anime available!',
          `${payload.title} just dropped on AnimeX Pro — tap to watch.`
        )
        .catch(() => {});
      setModal(false);
      setForm((f) => ({ ...f, title: '', description: '', categories: [] }));
      load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to create');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = (a: Anime) => {
    Alert.alert('Delete anime?', `This will permanently remove "${a.title}".`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.adminDeleteAnime(a.id);
            setList((prev) => prev.filter((x) => x.id !== a.id));
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Delete failed');
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="admin-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} testID="admin-back">
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.title}>Admin</Text>
        <TouchableOpacity
          onPress={() => setModal(true)}
          style={styles.addBtn}
          testID="admin-add-btn"
        >
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.addBtnTxt}>Add</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 80 }}>
          <View style={styles.stats}>
            <StatCard icon="people" label="Users" value={stats.users} />
            <StatCard icon="film" label="Anime" value={stats.anime} />
            <StatCard icon="heart" label="Favs" value={stats.favorites} />
            <StatCard icon="time" label="Views" value={stats.history_entries} />
          </View>

          <Text style={styles.sectionTitle}>Catalog ({list.length})</Text>
          {list.map((a) => (
            <View key={a.id} style={styles.row} testID={`admin-row-${a.id}`}>
              <Image source={{ uri: a.poster }} style={styles.rowImg} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {a.title}
                </Text>
                <Text numberOfLines={1} style={styles.rowMeta}>
                  {a.categories.slice(0, 2).join(' • ')} • {a.episodes.length} EP
                </Text>
                <View style={styles.flags}>
                  {a.trending ? <Flag label="TRENDING" /> : null}
                  {a.popular ? <Flag label="POPULAR" /> : null}
                  {a.latest ? <Flag label="LATEST" /> : null}
                </View>
              </View>
              <TouchableOpacity
                onPress={() => onDelete(a)}
                style={styles.delBtn}
                testID={`admin-delete-${a.id}`}
              >
                <Ionicons name="trash" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={modal} animationType="slide" transparent onRequestClose={() => setModal(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalWrap}
        >
          <View style={styles.modal}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Add Anime</Text>
              <TouchableOpacity onPress={() => setModal(false)}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: 10, paddingBottom: 40 }}>
              <FormField
                label="Title"
                value={form.title}
                onChangeText={(t) => setForm((f) => ({ ...f, title: t }))}
                testID="admin-form-title"
              />
              <FormField
                label="Description"
                value={form.description}
                onChangeText={(t) => setForm((f) => ({ ...f, description: t }))}
                multiline
                testID="admin-form-desc"
              />
              <FormField
                label="Poster URL"
                value={form.poster}
                onChangeText={(t) => setForm((f) => ({ ...f, poster: t }))}
                testID="admin-form-poster"
              />
              <FormField
                label="Banner URL"
                value={form.banner}
                onChangeText={(t) => setForm((f) => ({ ...f, banner: t }))}
                testID="admin-form-banner"
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <FormField
                    label="Year"
                    value={form.year}
                    onChangeText={(t) => setForm((f) => ({ ...f, year: t }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FormField
                    label="Rating"
                    value={form.rating}
                    onChangeText={(t) => setForm((f) => ({ ...f, rating: t }))}
                  />
                </View>
              </View>
              <Text style={styles.flbl}>Categories</Text>
              <View style={styles.cats}>
                {CATEGORIES.map((c) => {
                  const active = form.categories.includes(c);
                  return (
                    <TouchableOpacity
                      key={c}
                      onPress={() => toggleCat(c)}
                      style={[styles.chip, active && styles.chipA]}
                    >
                      <Text style={[styles.chipT, active && styles.chipTA]}>{c}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <FormField
                label="Episode Video URL"
                value={form.videoUrls[0]}
                onChangeText={(t) => setForm((f) => ({ ...f, videoUrls: [t] }))}
                testID="admin-form-video"
              />
              <View style={styles.switches}>
                <SwitchRow
                  label="Trending"
                  value={form.trending}
                  onToggle={() => setForm((f) => ({ ...f, trending: !f.trending }))}
                />
                <SwitchRow
                  label="Popular"
                  value={form.popular}
                  onToggle={() => setForm((f) => ({ ...f, popular: !f.popular }))}
                />
                <SwitchRow
                  label="Latest"
                  value={form.latest}
                  onToggle={() => setForm((f) => ({ ...f, latest: !f.latest }))}
                />
              </View>

              <TouchableOpacity
                style={styles.saveBtn}
                onPress={submit}
                disabled={saving}
                testID="admin-save-btn"
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveBtnTxt}>Publish Anime</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function StatCard({ icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={20} color={Colors.primary} />
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );
}

function Flag({ label }: { label: string }) {
  return (
    <View style={styles.flag}>
      <Text style={styles.flagTxt}>{label}</Text>
    </View>
  );
}

function FormField(props: any) {
  return (
    <View>
      <Text style={styles.flbl}>{props.label}</Text>
      <TextInput
        {...props}
        style={[styles.finput, props.multiline && { height: 80, textAlignVertical: 'top' }]}
        placeholderTextColor={Colors.textDisabled}
      />
    </View>
  );
}

function SwitchRow({ label, value, onToggle }: any) {
  return (
    <TouchableOpacity style={styles.swRow} onPress={onToggle}>
      <Text style={styles.swLbl}>{label}</Text>
      <View style={[styles.sw, value && styles.swOn]}>
        <View style={[styles.swDot, value && styles.swDotOn]} />
      </View>
    </TouchableOpacity>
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
  title: { flex: 1, color: '#fff', fontSize: 22, fontWeight: '900' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  addBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: Spacing.md },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statVal: { color: '#fff', fontWeight: '900', fontSize: 20 },
  statLbl: {
    color: Colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '900', marginBottom: 10 },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  rowImg: { width: 50, height: 70, borderRadius: 6, backgroundColor: Colors.surfaceElevated },
  rowTitle: { color: '#fff', fontWeight: '800', fontSize: 14 },
  rowMeta: { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  flags: { flexDirection: 'row', gap: 4, marginTop: 6, flexWrap: 'wrap' },
  flag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(225,29,72,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(225,29,72,0.5)',
  },
  flagTxt: { color: Colors.primary, fontSize: 9, fontWeight: '800' },
  delBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  denyTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  backBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  backBtnTxt: { color: '#fff', fontWeight: '800' },
  modalWrap: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: Colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  flbl: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginTop: 6,
  },
  finput: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: 12,
    color: '#fff',
    borderWidth: 1,
    borderColor: Colors.border,
    fontSize: 14,
  },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipA: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipT: { color: '#fff', fontSize: 12, fontWeight: '600' },
  chipTA: { fontWeight: '800' },
  switches: { gap: 8, marginTop: 4 },
  swRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  swLbl: { color: '#fff', fontSize: 14, fontWeight: '600' },
  sw: {
    width: 44,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 2,
  },
  swOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  swDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#555' },
  swDotOn: { backgroundColor: '#fff', alignSelf: 'flex-end' },
  saveBtn: {
    marginTop: Spacing.md,
    padding: 14,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  saveBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
