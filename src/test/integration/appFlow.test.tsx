import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';
import { db } from '../../data/local/db';

describe('Margin v1 App flow', () => {
  beforeEach(async () => {
    await db.semesters.clear();
    await db.subjects.clear();
    await db.recurringSlots.clear();
    await db.occurrences.clear();
    await db.attendanceHistory.clear();
    await db.settings.clear();
  });

  it('starts clean on onboarding, navigates top/bottom nav, adds subject, and updates Profile & Notifications', async () => {
    render(<App />);

    // Clean start: Create Your First Semester screen
    expect(
      await screen.findByText(/Create Your First Semester/i)
    ).toBeInTheDocument();

    // Create semester with default preset values
    fireEvent.click(screen.getByRole('button', { name: /Create Semester/i }));

    // Should land on Dashboard with empty state and compact mobile bottom nav
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByText(/No counted classes yet/i)).toBeInTheDocument();
    expect(document.getElementById('desktop-topbar')).toBeInTheDocument();
    expect(document.getElementById('mobile-nav')).toBeInTheDocument();

    // Navigate to Subjects via top navigation and add a subject manually
    fireEvent.click(document.getElementById('nav-subjects')!);
    fireEvent.click(screen.getByRole('button', { name: /Add Subject/i }));
    fireEvent.change(screen.getByLabelText(/Subject Name/i), {
      target: { value: 'Linear Algebra' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Subject/i }));

    expect(await screen.findByText('Linear Algebra')).toBeInTheDocument();

    // Click subject tile to expand morphing panel and open Edit page
    fireEvent.click(screen.getByRole('button', { name: /Linear Algebra/i }));
    fireEvent.click(
      await screen.findByRole('button', { name: /Edit Subject & Target/i })
    );
    expect(await screen.findByRole('button', { name: /Save Changes/i })).toBeInTheDocument();

    // Open Profile page and save student name
    fireEvent.click(document.getElementById('nav-profile')!);
    expect(
      await screen.findByRole('heading', { name: 'Profile' })
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Display Name/i), {
      target: { value: 'Tuhin' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Name/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Tuhin').length).toBeGreaterThanOrEqual(1);
    });

    // Open Notifications page
    fireEvent.click(document.getElementById('nav-notifications')!);
    expect(
      await screen.findByRole('heading', { name: 'Notifications' })
    ).toBeInTheDocument();

    // Open Settings page and verify DetentDial target selector works via keyboard
    fireEvent.click(document.getElementById('nav-settings')!);
    expect(
      await screen.findByRole('heading', { name: 'Settings' })
    ).toBeInTheDocument();
    const defaultDial = screen.getByRole('slider', { name: 'Default' });
    expect(defaultDial).toHaveAttribute('aria-valuenow', '75');
    fireEvent.keyDown(defaultDial, { key: 'ArrowUp' });
    expect(defaultDial).toHaveAttribute('aria-valuenow', '76');

    // Open Timetable page and verify SmoothTab weekday switcher works
    fireEvent.click(document.getElementById('nav-timetable')!);
    const weekdayTabs = await screen.findByRole('tablist', { name: 'Weekdays' });
    expect(weekdayTabs).toBeInTheDocument();
    const tueTab = screen.getByRole('tab', { name: /^Tue\b/i });
    fireEvent.click(tueTab);
    expect(
      await screen.findByText('No recurring classes scheduled on Tuesday.')
    ).toBeInTheDocument();
  });
});
