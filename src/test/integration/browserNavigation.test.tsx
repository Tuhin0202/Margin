import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';
import { db } from '../../data/local/db';
import {
  setActiveSemesterId,
  setStudentName,
} from '../../data/local/repositories/settingsRepo';
import { pathToTab, tabToPath } from '../../lib/navigation';

async function seedMinimalSemester() {
  const now = new Date().toISOString();
  await db.semesters.add({
    id: 'sem-nav',
    namespace: 'local',
    name: 'Nav Test Term',
    startDate: '2026-08-01',
    endDate: '2026-12-20',
    timezone: 'UTC',
    status: 'active',
    archivedAt: null,
    reopenedAt: null,
    defaultTargetPct: 75,
    overallTargetPct: null,
    sourceSemesterId: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  });
  await setActiveSemesterId('sem-nav', db);
  await setStudentName('Tuhin', db);
}

describe('Browser History navigation', () => {
  beforeEach(async () => {
    window.history.replaceState(null, '', '/');
    await db.semesters.clear();
    await db.subjects.clear();
    await db.recurringSlots.clear();
    await db.occurrences.clear();
    await db.attendanceHistory.clear();
    await db.settings.clear();
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('maps NavTab values and URL paths cleanly', () => {
    expect(tabToPath('dashboard')).toBe('/');
    expect(tabToPath('calendar')).toBe('/calendar');
    expect(tabToPath('what-if')).toBe('/what-if');
    expect(pathToTab('/')).toBe('dashboard');
    expect(pathToTab('/dashboard/')).toBe('dashboard');
    expect(pathToTab('/Calendar/')).toBe('calendar');
    expect(pathToTab('/subjects')).toBe('subjects');
    expect(pathToTab('/unknown-route')).toBe('dashboard');
  });

  it('opens directly on a deep URL path like /calendar', async () => {
    await seedMinimalSemester();
    window.history.replaceState(null, '', '/calendar');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Calendar' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/calendar');
    expect(document.title).toBe('Margin — Calendar');
  });

  it('pushes history entries on navigation and steps through Back and Forward', async () => {
    await seedMinimalSemester();
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Dashboard' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    const initialHistoryLength = window.history.length;

    // Navigate Dashboard -> Subjects -> Timetable -> Settings
    fireEvent.click(document.getElementById('nav-subjects')!);
    expect(
      await screen.findByRole('heading', { name: 'Subjects' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/subjects');

    // Clicking active tab again must not push a duplicate history entry
    const lenOnSubjects = window.history.length;
    fireEvent.click(document.getElementById('nav-subjects')!);
    expect(window.history.length).toBe(lenOnSubjects);

    fireEvent.click(document.getElementById('nav-timetable')!);
    expect(
      await screen.findByRole('heading', { name: 'Timetable' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/timetable');

    fireEvent.click(document.getElementById('nav-settings')!);
    expect(
      await screen.findByRole('heading', { name: 'Settings' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/settings');
    expect(window.history.length).toBe(initialHistoryLength + 3);

    // Step backward through Settings -> Timetable -> Subjects -> Dashboard
    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/timetable');
      expect(screen.getByRole('heading', { name: 'Timetable' })).toBeInTheDocument();
    });

    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/subjects');
      expect(screen.getByRole('heading', { name: 'Subjects' })).toBeInTheDocument();
    });

    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });

    // Step forward cleanly: Dashboard -> Subjects
    window.history.forward();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/subjects');
      expect(screen.getByRole('heading', { name: 'Subjects' })).toBeInTheDocument();
    });
  });
});
