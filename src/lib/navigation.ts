export const NAV_TABS = [
  'dashboard',
  'calendar',
  'subjects',
  'timetable',
  'what-if',
  'settings',
  'trash',
  'notifications',
  'profile',
] as const;

export type NavTab = (typeof NAV_TABS)[number];

export type AppRoute = NavTab | 'not-found';

export interface NavigationHistoryState {
  tab: AppRoute;
  subjectId?: string | null;
  date?: string | null;
}

const TAB_SET = new Set<string>(NAV_TABS);

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Margin — College Attendance Tracker',
  calendar: 'Margin — Calendar',
  subjects: 'Margin — Subjects',
  timetable: 'Margin — Timetable',
  'what-if': 'Margin — What-If',
  settings: 'Margin — Settings',
  trash: 'Margin — Trash',
  notifications: 'Margin — Notifications',
  profile: 'Margin — Profile',
};

export function isNavTab(value: unknown): value is NavTab {
  return typeof value === 'string' && TAB_SET.has(value);
}

export function isAppRoute(value: unknown): value is AppRoute {
  return value === 'not-found' || isNavTab(value);
}

export function tabToPath(tab: NavTab): string {
  return tab === 'dashboard' ? '/' : `/${tab}`;
}

export function pathToTab(pathname: string): NavTab {
  const normalized = (pathname.replace(/\/+$/, '') || '/').toLowerCase();
  if (normalized === '/' || normalized === '/dashboard') {
    return 'dashboard';
  }
  const segment = normalized.slice(1);
  return isNavTab(segment) ? segment : 'dashboard';
}

export function pathToRoute(pathname: string): AppRoute {
  const normalized = (pathname.replace(/\/+$/, '') || '/').toLowerCase();
  if (normalized === '/' || normalized === '/dashboard') {
    return 'dashboard';
  }
  const segment = normalized.slice(1);
  return isNavTab(segment) ? segment : 'not-found';
}

export function getTabDocumentTitle(tab: NavTab): string {
  return TAB_TITLES[tab];
}

export function getRouteDocumentTitle(route: AppRoute): string {
  return route === 'not-found'
    ? 'Margin — Page Not Found'
    : TAB_TITLES[route];
}
