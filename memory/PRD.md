# TaskFit — Product Requirements

**Product**: TaskFit — Productivity × Fitness command-center mobile app (Expo React Native + FastAPI + MongoDB).
**Theme**: Dark-first utility with Ember orange (#FF6B00) accent, data-forward dashboard.

## Core Features
1. **Dual Auth**: Email/Password (JWT/bcrypt) + Emergent-managed Google OAuth
2. **Tasks**: CRUD, subtasks, checklists, priority (low/medium/high/urgent), status (todo/in_progress/done), due date, recurring (daily/weekly/monthly), tags
3. **Multiple Views**: List, Kanban board, Calendar month view with day drilldown, Timeline
4. **Analytics**: KPIs, 7-day & 4-week completion bar charts, priority breakdown, improvement suggestions
5. **Gamification**: XP, levels, streaks (based on daily completions), badges (8 unlockable badges)
6. **Smart Prioritization**: `/api/tasks/smart/today` sorts by priority + due-date urgency
7. **Groups**: Create private/public, join public groups, member list, group-scoped tasks
8. **Comments**: On any task, threaded by user
9. **Fitness**: Live pedometer (expo-sensors), manual step entry, kcal/distance/active-mins derived, 7-day history

## Screens (Expo Router)
- `/login` — Auth (email/password + Google)
- `/(tabs)/dashboard` — Hero with rings, top 5 smart tasks, XP/streak, suggestion
- `/(tabs)/tasks` — List/Kanban/Calendar/Timeline segmented, FAB new-task modal
- `/(tabs)/analytics` — KPIs, charts, priority breakdown, badges grid
- `/(tabs)/fitness` — Pedometer ring, 4 KPIs, sync button, manual entry, history bar
- `/groups` — My groups + Discover public
- `/group/[id]` — Members + group tasks
- `/task/[id]` — Full detail: status control, subtasks, checklist, comments

## Tech Stack
- **Frontend**: Expo SDK 54, Expo Router, react-native-svg, expo-sensors (Pedometer), expo-secure-store
- **Backend**: FastAPI, Motor (MongoDB), PyJWT, bcrypt, httpx (Emergent OAuth verify)

## Non-goals for MVP
- File uploads/sharing (deferred to v2 — endpoints are placeholder-ready)
- Downloadable PDF reports (deferred to v2)
- Real-time notifications (deferred)
