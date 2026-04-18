import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

export const TOKEN_KEY = 'animex_token';

async function getToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function request<T = any>(
  path: string,
  opts: { method?: string; body?: any; auth?: boolean } = {}
): Promise<T> {
  const { method = 'GET', body, auth = false } = opts;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail =
      (data && (data.detail || data.message)) ||
      (typeof data === 'string' ? data : 'Request failed');
    throw new Error(
      Array.isArray(detail)
        ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(' ')
        : String(detail)
    );
  }
  return data as T;
}

export const api = {
  // Auth
  register: (email: string, password: string, name: string) =>
    request('/auth/register', { method: 'POST', body: { email, password, name } }),
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),
  me: () => request('/auth/me', { auth: true }),
  logout: () => request('/auth/logout', { method: 'POST', auth: true }),
  // Anime
  trending: (skip = 0, limit = 20) =>
    request(`/anime/trending?skip=${skip}&limit=${limit}`),
  popular: (skip = 0, limit = 20) =>
    request(`/anime/popular?skip=${skip}&limit=${limit}`),
  latest: (skip = 0, limit = 20) =>
    request(`/anime/latest?skip=${skip}&limit=${limit}`),
  all: (skip = 0, limit = 20, sort = 'rating') =>
    request(`/anime/all?skip=${skip}&limit=${limit}&sort=${sort}`),
  categories: () => request<string[]>('/anime/categories'),
  byCategory: (c: string, skip = 0, limit = 20) =>
    request(`/anime/category/${encodeURIComponent(c)}?skip=${skip}&limit=${limit}`),
  search: (q: string) => request(`/anime/search?q=${encodeURIComponent(q)}`),
  getAnime: (id: string) => request(`/anime/${id}`),
  // Favorites
  listFavorites: () => request('/favorites', { auth: true }),
  addFavorite: (anime_id: string) =>
    request('/favorites', { method: 'POST', body: { anime_id }, auth: true }),
  removeFavorite: (id: string) => request(`/favorites/${id}`, { method: 'DELETE', auth: true }),
  checkFavorite: (id: string) => request(`/favorites/check/${id}`, { auth: true }),
  // History
  updateHistory: (anime_id: string, episode_id: string, progress: number, duration: number) =>
    request('/history', {
      method: 'POST',
      body: { anime_id, episode_id, progress, duration },
      auth: true,
    }),
  continueWatching: () => request('/history/continue', { auth: true }),
  // Admin
  adminListAnime: () => request('/admin/anime', { auth: true }),
  adminCreateAnime: (payload: any) =>
    request('/admin/anime', { method: 'POST', body: payload, auth: true }),
  adminDeleteAnime: (id: string) => request(`/admin/anime/${id}`, { method: 'DELETE', auth: true }),
  adminStats: () => request('/admin/stats', { auth: true }),
  adminBroadcast: (title: string, body: string, anime_id?: string) =>
    request('/admin/push/broadcast', {
      method: 'POST',
      body: { title, body, anime_id },
      auth: true,
    }),
  // Push
  registerPushToken: (token: string, platform = 'android') =>
    request('/push/register', { method: 'POST', body: { token, platform }, auth: true }),
  unregisterPushToken: (token: string) =>
    request('/push/unregister', { method: 'POST', body: { token }, auth: true }),
  sendTestPush: () => request('/push/test', { method: 'POST', auth: true }),
};

export type Episode = {
  id: string;
  number: number;
  title: string;
  duration: number;
  video_url: string;
  subtitle_url?: string | null;
  thumbnail?: string | null;
};

export type Anime = {
  id: string;
  title: string;
  description: string;
  banner: string;
  poster: string;
  categories: string[];
  rating: number;
  year: number;
  status: string;
  trending: boolean;
  popular: boolean;
  latest: boolean;
  episodes: Episode[];
};

export type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  avatar?: string | null;
};
