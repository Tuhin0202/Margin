# Margin

An offline-first, local-only college semester attendance tracker built as an installable Progressive Web App (PWA).

All semesters, subjects, timetables, and attendance history stay on your device in IndexedDB — no account, login, or backend server required.

---

## Features

- **Dashboard**: Overall attendance status, safe-skip / catch-up margin counts, today's scheduled classes for quick marking, and unresolved pending classes.
- **Calendar**: Monthly attendance view with continuous horizontal swipe navigation (`Motion` + touch physics), per-day class status toggling, and one-time extra class logging for today.
- **Subjects**: Per-subject attendance percentages, configurable target thresholds, margin calculations (classes you can safely miss or must attend), and per-subject attendance history.
- **Timetable**: Weekly recurring class schedule organized by weekday with swipeable day tabs, ordered slot management, and automatic occurrence generation across the semester date range.
- **What-If Simulator**: Interactive scenario planner to preview how attending or skipping upcoming classes impacts individual subjects and overall semester attendance before you commit.
- **Multi-Semester & Settings**: Create, switch, duplicate, archive, reopen, or reconcile semester date ranges, customize default targets and timezones, load a sample semester, or export RFC-4180 CSV reports with spreadsheet formula sanitization.
- **Trash & Undo Safety**: Soft-delete protection for semesters and subjects with recovery from Trash before expiration, plus hold-to-delete confirmation for destructive actions.
- **Offline-First & Installable PWA**: Pre-cached static assets and fonts via Workbox (`vite-plugin-pwa`) for offline use and standalone installation on Android Chrome and desktop browsers.
- **Responsive Mobile + Desktop UX**: Bottom navigation bar and gesture-driven drawers on mobile, paired with a morphic top navbar, command palette (`Ctrl+K` / `Cmd+K`), browser history routing, and an in-app 404 screen on unknown routes.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | React 19 + TypeScript (~5.8) |
| Build Tool | Vite 6 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Animations | `motion` (`motion/react`) |
| Local Storage | Dexie 4 + `dexie-react-hooks` (IndexedDB) |
| PWA / Offline | `vite-plugin-pwa` + Workbox (`generateSW`) |
| Icons & Typography | `lucide-react`, Archivo Variable & Bungee (`@fontsource`) |
| Testing | Vitest 5, Testing Library, `jsdom`, `fake-indexeddb` |

---

## Local Development

### Prerequisites

- Node.js 20+ and `npm`

### Setup

```bash
npm install
npm run dev
```

The dev server starts at `http://localhost:3000` (`--host 0.0.0.0`).

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `3000` |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit and integration test suites with Vitest |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run build` | Build production bundle and PWA service worker into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |

---

## Project Structure

```text
├── public/                 # Static assets, PWA icons, offline fallback
├── src/
│   ├── components/         # Shared UI primitives, drawers, navbar, attendance cards
│   ├── data/local/         # Dexie database schema & repositories (semesters, subjects, slots, etc.)
│   ├── domain/             # Pure attendance math, recurrence rules, semester lifecycle, types
│   ├── features/           # Feature views (onboarding, dashboard, calendar, subjects,
│   │                       # timetable, what-if, settings, trash, notifications, profile, 404)
│   ├── hooks/              # Live Dexie query hooks & continuous horizontal swipe hook
│   ├── lib/                # Browser history route mapping and className helpers
│   ├── services/           # CSV exporter, daily catch-up reminders, sample semester loader
│   └── test/               # Unit and integration tests
├── index.html
├── vite.config.ts          # Vite, Tailwind CSS v4, and VitePWA configuration
└── vitest.config.ts        # Vitest and jsdom test configuration
```
