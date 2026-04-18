import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api, Anime } from '../../src/api';
import { Colors, Spacing, Radius } from '../../src/theme';

export default function Search() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Anime[]>([]);

  // Load popular as initial suggestions
  useEffect(() => {
    api.popular().then((p) => setSuggestions((p as Anime[]).slice(0, 8))).catch(() => {});
  }, []);

  // Debounced search
  useEffect(() => {
    if (!q || q.trim().length < 1) {
      setResults([]);
      return;
    }
    setLoading(true);
    const h = setTimeout(() => {
      api
        .search(q.trim())
        .then((r) => setResults(r as Anime[]))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(h);
  }, [q]);

  const onPick = useCallback(
    (a: Anime) => {
      Keyboard.dismiss();
      router.push(`/anime/${a.id}`);
    },
    [router]
  );

  const data = q.trim() ? results : suggestions;
  const isSuggestions = !q.trim();

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="search-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Search</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.textSecondary} />
          <TextInput
            testID="search-input"
            style={styles.input}
            placeholder="Search anime titles..."
            placeholderTextColor={Colors.textDisabled}
            value={q}
            onChangeText={setQ}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {q ? (
            <TouchableOpacity onPress={() => setQ('')} testID="search-clear">
              <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <Text style={styles.section}>
        {isSuggestions ? 'Suggestions for you' : loading ? 'Searching...' : `${results.length} results`}
      </Text>

      {loading && q ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ padding: Spacing.md, paddingBottom: 120, gap: 10 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`search-result-${item.id}`}
              activeOpacity={0.85}
              onPress={() => onPick(item)}
              style={styles.row}
            >
              <Image source={{ uri: item.poster }} style={styles.rowImg} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {item.title}
                </Text>
                <Text numberOfLines={2} style={styles.rowDesc}>
                  {item.description}
                </Text>
                <View style={styles.metaRow}>
                  <View style={styles.star}>
                    <Ionicons name="star" size={10} color="#F59E0B" />
                    <Text style={styles.starTxt}>{item.rating.toFixed(1)}</Text>
                  </View>
                  <Text style={styles.metaTxt}>{item.year}</Text>
                  <Text style={styles.metaTxt}>{item.categories.slice(0, 2).join(' • ')}</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textDisabled} />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            q && !loading ? (
              <Text style={styles.empty}>No results for “{q}”</Text>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { padding: Spacing.md, gap: 14 },
  title: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.5 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  input: { flex: 1, color: '#fff', paddingVertical: 12, fontSize: 14 },
  section: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingHorizontal: Spacing.md,
    marginTop: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rowImg: { width: 64, height: 90, borderRadius: 8, backgroundColor: Colors.surfaceElevated },
  rowTitle: { color: '#fff', fontWeight: '800', fontSize: 14 },
  rowDesc: { color: Colors.textSecondary, fontSize: 12, marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  metaTxt: { color: Colors.textDisabled, fontSize: 11, fontWeight: '600' },
  star: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starTxt: { color: '#F59E0B', fontSize: 11, fontWeight: '700' },
  empty: { textAlign: 'center', color: Colors.textSecondary, marginTop: 40 },
});
