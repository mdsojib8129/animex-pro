import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/auth';
import { api } from '../../src/api';
import { Colors, Spacing, Radius } from '../../src/theme';

export default function Profile() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [stats, setStats] = useState({ favorites: 0, watching: 0 });

  useEffect(() => {
    (async () => {
      try {
        const [favs, cw]: any = await Promise.all([
          api.listFavorites(),
          api.continueWatching(),
        ]);
        setStats({ favorites: favs.length, watching: cw.length });
      } catch {}
    })();
  }, []);

  const confirmLogout = () => {
    Alert.alert('Sign out?', 'You will be returned to the login screen.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/auth/login');
        },
      },
    ]);
  };

  if (!user) return null;

  const initials = user.name
    .split(' ')
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="profile-screen">
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.header}>
          <Text style={styles.title}>Profile</Text>
        </View>

        <View style={styles.card} testID="profile-card">
          <View style={styles.avatarWrap}>
            {user.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarInitials}>{initials || 'U'}</Text>
              </View>
            )}
            {user.role === 'admin' ? (
              <View style={styles.badge}>
                <Ionicons name="shield-checkmark" size={12} color="#fff" />
              </View>
            ) : null}
          </View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.email}>{user.email}</Text>
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{stats.favorites}</Text>
              <Text style={styles.statLbl}>Favorites</Text>
            </View>
            <View style={styles.statDiv} />
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{stats.watching}</Text>
              <Text style={styles.statLbl}>Watching</Text>
            </View>
            <View style={styles.statDiv} />
            <View style={styles.statBox}>
              <Text style={styles.statVal}>{user.role === 'admin' ? 'PRO' : 'FREE'}</Text>
              <Text style={styles.statLbl}>Plan</Text>
            </View>
          </View>
        </View>

        <View style={styles.menu}>
          <MenuItem
            icon="heart"
            label="My Favorites"
            onPress={() => router.push('/(tabs)/favorites')}
            testID="menu-favorites"
          />
          <MenuItem
            icon="time"
            label="Continue Watching"
            onPress={() => router.push('/(tabs)/home')}
            testID="menu-continue"
          />
          {user.role === 'admin' ? (
            <MenuItem
              icon="shield-checkmark"
              label="Admin Dashboard"
              onPress={() => router.push('/admin')}
              testID="menu-admin"
            />
          ) : null}
          <MenuItem icon="notifications" label="Notifications" onPress={() => {}} testID="menu-notifications" />
          <MenuItem icon="settings" label="Settings" onPress={() => {}} testID="menu-settings" />
          <MenuItem icon="help-circle" label="Help & Support" onPress={() => {}} testID="menu-help" />
        </View>

        <TouchableOpacity style={styles.logout} onPress={confirmLogout} testID="logout-btn">
          <Ionicons name="log-out-outline" size={18} color={Colors.error} />
          <Text style={styles.logoutTxt}>Sign out</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>AnimeX Pro v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuItem({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} testID={testID}>
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={18} color={Colors.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={Colors.textDisabled} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { padding: Spacing.md },
  title: { color: '#fff', fontSize: 28, fontWeight: '900' },
  card: {
    margin: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatarWrap: { position: 'relative' },
  avatar: { width: 88, height: 88, borderRadius: 44 },
  avatarFallback: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { color: '#fff', fontSize: 28, fontWeight: '900' },
  badge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.surface,
  },
  name: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: 12 },
  email: { color: Colors.textSecondary, marginTop: 2, fontSize: 13 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.lg,
    alignSelf: 'stretch',
  },
  statBox: { flex: 1, alignItems: 'center' },
  statDiv: { width: 1, height: 30, backgroundColor: Colors.border },
  statVal: { color: '#fff', fontSize: 18, fontWeight: '900' },
  statLbl: { color: Colors.textSecondary, fontSize: 11, marginTop: 2, letterSpacing: 0.5, textTransform: 'uppercase' },
  menu: {
    marginHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(225,29,72,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600' },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    margin: Spacing.md,
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  logoutTxt: { color: Colors.error, fontWeight: '800' },
  footer: { textAlign: 'center', color: Colors.textDisabled, fontSize: 11, marginTop: Spacing.md },
});
