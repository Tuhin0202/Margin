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

    expect(
      await screen.findByRole('heading', { name: 'Linear Algebra' })
    ).toBeInTheDocument();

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

    // Add Extra class on Dashboard, confirm Dashboard has no delete button, then delete in Calendar
    fireEvent.click(document.getElementById('nav-dashboard')!);
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Extra Class \(Today\)/i })
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /^Add Extra Class$/i })
    );
    expect(
      await screen.findByRole('heading', { name: 'Linear Algebra' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Delete extra/i })
    ).not.toBeInTheDocument();

    fireEvent.click(document.getElementById('nav-calendar')!);
    const deleteExtraBtn = await screen.findByRole('button', {
      name: /Delete extra Linear Algebra/i,
    });
    fireEvent.click(deleteExtraBtn);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Delete extra Linear Algebra/i })
      ).not.toBeInTheDocument();
    });

    // Add a recurring slot on Today's weekday in Timetable with "Start Today", verify on Dashboard,
    // then Safe Delete it immediately and confirm it is gone from Dashboard and Calendar
    fireEvent.click(document.getElementById('nav-timetable')!);
    const jsDay = new Date().getDay();
    const todayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][jsDay];
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${todayShort}\\b`, 'i') }));
    fireEvent.click(screen.getByRole('button', { name: /Add Slot/i }));
    const startTodayRadio = await screen.findByRole('radio', { name: /Start Today/i });
    expect(startTodayRadio).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Add to Timetable/i }));
    expect(await screen.findByRole('button', { name: /Safe delete Linear Algebra/i })).toBeInTheDocument();

    fireEvent.click(document.getElementById('nav-dashboard')!);
    expect(
      await screen.findByRole('heading', { name: 'Linear Algebra' })
    ).toBeInTheDocument();

    fireEvent.click(document.getElementById('nav-timetable')!);
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${todayShort}\\b`, 'i') }));
    fireEvent.click(await screen.findByRole('button', { name: /Safe delete Linear Algebra/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Safe Delete/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Safe delete Linear Algebra/i })
      ).not.toBeInTheDocument();
    });

    fireEvent.click(document.getElementById('nav-dashboard')!);
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Linear Algebra' })
      ).not.toBeInTheDocument();
    });

    fireEvent.click(document.getElementById('nav-calendar')!);
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Linear Algebra' })
      ).not.toBeInTheDocument();
    });
  });
});
