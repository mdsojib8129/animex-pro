# AnimeX Pro — Product Requirements (v1.2)

## Stack
- Backend: FastAPI + MongoDB (Motor), JWT auth, bcrypt
- Frontend: React Native (Expo 54) + Expo Router
- Video: expo-av (HLS + MP4) with custom controls
- Subtitles: custom WebVTT parser (src/vtt.ts) + overlay
- Push: expo-notifications + Expo Push Service
- Data: 125 real anime auto-seeded from Jikan (MyAnimeList)

## Feature evolution
### v1.0 — MVP (shipped)
Auth, home, anime detail, video player, favorites, search, profile, admin dashboard.

### v1.1 — Scale + reach
- 125 anime seeded (Jikan, 5 pages)
- Pagination (`skip`/`limit`) on every list endpoint
- Infinite horizontal scroll in home rails
- `/browse` screen with 2-col grid + infinite scroll
- Push notifications (toggle, test, admin broadcast, auto-broadcast on create)
- Brute-force lockout uses email-only identifier

### v1.2 — Rich content pipeline (new)
- **Per-episode video URL** in admin dashboard (dynamic add/remove)
- **Per-episode subtitle URL** (.vtt) in admin dashboard
- **HLS (.m3u8)** and **MP4** both supported by the player (expo-av handles HLS natively; `overrideFileExtensionAndroid: "m3u8"` hint set when needed)
- **WebVTT captions overlay**: custom parser in `src/vtt.ts` fetches `.vtt`, parses cues, displays the active cue over the video. Cross-platform (iOS/Android/web) since rendering uses React Native `<Text>`.
- **CC toggle** appears only when the episode has a subtitle URL
- **Format pill** in player top bar shows HLS/MP4 based on URL
- **Admin UX**: each episode row shows HLS/MP4 + CC badges live as user types

## API
- Episode model now includes `subtitle_url: Optional[str]`
- All other endpoints unchanged from v1.1

## Test status
- Backend: 37/37 passing (31 v1.0/v1.1 regression + 6 v1.2 HLS/VTT tests)
- Frontend: all v1.2 features confirmed working by testing agent

## Credentials
See `/app/memory/test_credentials.md`.

## Android export
Ready for `eas build -p android`. `app.json`: `animex-pro`, dark splash, `INTERNET` permission, `expo-notifications` plugin.
