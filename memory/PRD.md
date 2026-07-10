# Momentum — Product Requirements

**Product**: Momentum — Premium habit-tracking + collaboration mobile app (Expo React Native + FastAPI + MongoDB).
**Theme**: Dark-first premium with Ember-orange (#FF6B00) accent, soft gradient hero cards, rounded-2xl surfaces.

## Core Features (v1)
1. **Dual Auth** — Email/Password (JWT/bcrypt) + Emergent-managed Google OAuth (with session_id URL handler + module-scoped dedup)
2. **Habits** — CRUD with categories (8), custom icons (20+), custom colors (10), day-based streaks, best_streak, total_completions, freeze tokens (3 on signup), optimistic UI toggle, confetti burst + haptic on completion
3. **28-Day Heatmap** — GitHub-style contribution grid on home
4. **Activity Feed** — habit_complete + task_done posts, visible to friends in shared groups; emoji reactions (🔥👏💪❤️🎉) + comments
5. **Groups** — public/private, join/leave, group-scoped tasks, challenges (target/current/contributors)
6. **Leaderboard** — Global (top 50 by XP) + per-group (weekly completions). Podium top-3 view.
7. **Weekly Recap** — Shareable gradient card with big habit_wins number, stat boxes, highlights
8. **Notifications** — In-app: comments + reactions on your activity
9. **Legacy tools kept** — Tasks (Kanban/Calendar/Timeline), Analytics, Fitness (pedometer). Accessible via Profile → Tools.
10. **XP/Levels/Badges** — 100 XP per level, 9 unlockable badges

## Screens (Expo Router)
- `/login` — Momentum-branded email+Google auth
- `/(tabs)/home` — Sticky nav + gradient hero + habits + activity + heatmap + top-3 leaderboard
- `/(tabs)/habits` — Category filter chips + habit cards + new-habit modal
- `/(tabs)/groups` — Mine/Discover + create/join
- `/(tabs)/leaderboard` — Global/Group scope + podium + row list
- `/(tabs)/profile` — Hero + stats + tools + badges + logout
- `/notifications` — In-app notifications
- `/recap` — Weekly recap shareable card
- `/task/[id]`, `/group/[id]` — Detail screens (preserved from v0)

## Tech Stack
- Backend: FastAPI + Motor, PyJWT, bcrypt, httpx (Emergent OAuth verify), upsert idempotency
- Frontend: Expo SDK 54, expo-router, react-native-reanimated (confetti/scale/pulse), react-native-svg (rings/heatmap), expo-linear-gradient, expo-haptics, expo-sensors (Pedometer), expo-secure-store

## Design Language
- Palette: obsidian `#0B0B0F` base, `#15151C` cards, ember `#FF6B00` accent + purple/pink/green/blue for category accents
- Micro-animations: HabitCheck (scale + checkmark draw), StreakFlame (pulse on increment), Confetti (24 particles, physics), FadeInDown/FadeInUp per row
- Rounded-2xl (`radius.lg = 20`, `radius.xl = 28`), 1px borders, no glass blur
- Empty states use brand-tint icon circle + CTA button

## Freeze Tokens
Users start with 3 freeze tokens. When completing a habit after missing days, freezes automatically cover the gap (1 token = 1 missed day). Prevents streak loss.

## Not in v1 (deferred)
- Native push notifications (requires user's Firebase key + deployment)
- File uploads in tasks
- PDF report export
- Dark/light mode toggle (currently dark only)
