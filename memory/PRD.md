# AnimeX Pro — Product Requirements

## Overview
Netflix-style anime streaming mobile app (Android-focused, built with Expo + React Native).

## Stack
- **Backend**: FastAPI + MongoDB (Motor), JWT auth, bcrypt
- **Frontend**: React Native (Expo 54) + Expo Router
- **Video**: expo-av (MP4/HLS playback with custom controls)
- **Data**: Seeded from Jikan (MyAnimeList) API on startup — 24 real anime
- **Videos**: Sample MP4 URLs (Google sample bucket) per episode

## Features Implemented
1. **Authentication**
   - JWT Bearer token (7-day expiry) stored in AsyncStorage
   - Login, Signup, Logout, /me
   - Bcrypt password hashing
   - Brute-force protection: 5 failed attempts → 15 min lockout (MongoDB-backed)
   - Admin seeding (idempotent)

2. **Home screen**
   - Auto-rotating hero carousel (6 second interval)
   - Trending / Popular / Latest rails (horizontal scroll)
   - Category chips (Action, Romance, Comedy, Adventure, Fantasy, Sci-Fi, Drama)
   - Continue Watching rail (sync with watch history)
   - Admin pill (only visible to admin)
   - Pull-to-refresh

3. **Anime details**
   - Hero banner + gradient overlay
   - Rating, year, categories, status
   - Add/Remove favorite toggle
   - Full episode list with thumbnails, Play CTA

4. **Video player**
   - Custom controls: play/pause, 10s rewind, 10s forward, fullscreen (landscape), seek bar (drag)
   - Auto-save watch progress every 5 seconds → Continue Watching
   - Fade-out controls after 3.5s idle

5. **Search**
   - Debounced (250 ms) live search
   - Popular suggestions when empty
   - Empty state

6. **Favorites**
   - 2-col poster grid
   - Quick-remove heart button
   - Empty state → browse CTA

7. **Profile**
   - Avatar (initials fallback)
   - Favorites / Watching / Plan stats
   - Menu (favorites, continue, admin, notifications, settings, help)
   - Sign-out (with Alert confirmation)

8. **Admin dashboard** (role=admin only, /admin)
   - Stats (users, anime, favorites, history entries)
   - Anime catalog list with delete
   - Modal form to create anime (title, description, poster, banner, year, rating, categories, trending/popular/latest flags, episode URL)

## API Endpoints (prefixed `/api`)
- `/auth/register`, `/auth/login`, `/auth/me`, `/auth/logout`
- `/anime/trending`, `/anime/popular`, `/anime/latest`, `/anime/categories`, `/anime/category/{c}`, `/anime/search?q=`, `/anime/{id}`
- `/favorites` (GET/POST/DELETE), `/favorites/check/{id}`
- `/history` (POST), `/history/continue` (GET)
- `/admin/stats`, `/admin/anime` (GET/POST/DELETE)

## Credentials
See `/app/memory/test_credentials.md`.

## Business Enhancement Idea (monetization)
- **Subscription gating** (`Free` vs `Pro` plan) shown on profile. Ready for Stripe/Razorpay hookup — add `plan` field to user, gate 4K/exclusive anime to Pro tier.

## Android export
- `app.json` configured with Android adaptive icon, `INTERNET` permission, portrait orientation.
- Ready for `eas build -p android` (user must connect EAS account).
