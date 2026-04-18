# AnimeX Pro — Product Requirements (v1.1)

## Stack
- **Backend**: FastAPI + MongoDB (Motor), JWT auth, bcrypt
- **Frontend**: React Native (Expo 54) + Expo Router
- **Video**: expo-av (custom controls)
- **Push**: expo-notifications + Expo Push Service
- **Data**: 125 real anime auto-seeded from Jikan (MyAnimeList) API

## Features
### v1.0 (shipped)
- JWT auth (login/signup/logout/me), bcrypt, brute-force lockout (email-based identifier)
- Home (hero carousel, rails, categories, continue watching)
- Anime detail + built-in video player (play/pause, rewind/forward 10s, fullscreen, seek)
- Favorites, Search, Profile, Admin dashboard

### v1.1 (new)
- **100+ anime**: seed now pulls 5 pages from Jikan (125 titles with real posters & synopses)
- **Pagination API**: all list endpoints accept `skip` + `limit`; `/api/anime/all` also returns `total`
- **Infinite horizontal scroll** on home rails (`onEndReached` → next page)
- **Browse screen** (`/browse?type=trending|popular|latest|all|category:X`) — 2-col grid with infinite scroll
- **Push notifications**:
  - Toggle on Profile → requests permission, registers Expo Push Token with backend
  - "Send test" button on Profile (sends via `/api/push/test`)
  - Admin endpoint `/api/admin/push/broadcast` → `exp.host/--/api/v2/push/send` in batches of 100
  - Admin creating a new anime auto-broadcasts to all users ("New anime available!")
- **Lockout hardening**: identifier is email-only so cluster IP changes don't defeat the lockout

## API (new in v1.1)
- `GET /api/anime/all?skip=N&limit=M&sort=rating|year|title`
- `GET /api/anime/category/{c}?skip=N&limit=M` → `{items,total,skip,limit}`
- `POST /api/push/register` (auth) `{token, platform}`
- `POST /api/push/unregister` (auth) `{token}`
- `POST /api/push/test` (auth)
- `POST /api/admin/push/broadcast` (admin) `{title, body, anime_id?}`

## Tests
- Backend: 27/27 v1.0 regression + 17/18 v1.1 = **44/45 passed**
- Brute force fix verified (`429` after 5 attempts)
- Frontend critical flows verified

## Android export
`app.json`: name `AnimeX Pro`, slug `animex-pro`, `INTERNET` permission, `expo-notifications` plugin with brand color, dark splash. Ready for `eas build -p android`.

## Business lever
Profile card surfaces `FREE` vs `PRO` plan → ready for Stripe/Razorpay subscription gating of premium tier.
