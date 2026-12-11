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

    // Clean start: Profile name step precedes Create Your First Semester
    const nameInput = await screen.findByLabelText(/Your Name/i);
    fireEvent.change(nameInput, { target: { value: 'Alex' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    expect(
      await screen.findByText(/Create Your First Semester/i)
    ).toBeInTheDocument();

    // Create semester with default preset values (waits 500ms ParticleButton pending delay)
    fireEvent.click(screen.getByRole('button', { name: /Create Semester/i }));

    // Should land on Dashboard with empty state and compact mobile bottom nav
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
    expect(screen.getByText(/No counted classes yet/i)).toBeInTheDocument();
    expect(document.getElementById('desktop-topbar')).toBeInTheDocument();
    expect(document.getElementById('mobile-nav')).toBeInTheDocument();

    // Navigate to Subjects via top navigation and add a subject manually (desktop uses Modal)
    fireEvent.click(document.getElementById('nav-subjects')!);
    fireEvent.click(screen.getByRole('button', { name: /Add Subject/i }));
    expect(document.querySelector('[data-drawer-mode="mobile"]')).toBeNull();
    fireEvent.change(screen.getByLabelText(/Subject Name/i), {
      target: { value: 'Linear Algebra' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Optional details/i }));
    fireEvent.change(await screen.findByLabelText(/Subject Code/i), {
      target: { value: 'MATH-201' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Subject/i }));

    expect(
      await screen.findByRole('heading', { name: 'Linear Algebra' }, { timeout: 3000 })
    ).toBeInTheDocument();

    // Click subject tile to expand morphing panel and open Edit page
    fireEvent.click(screen.getByRole('button', { name: /Linear Algebra/i }));
    fireEvent.click(
      await screen.findByRole('button', { name: /Edit Subject & Target/i })
    );
    expect(await screen.findByRole('button', { name: /Save Changes/i })).toBeInTheDocument();

    // Open Command Palette with Ctrl+K, fuzzy-search What-If, and navigate via Enter
    const commandInput = screen.getByRole('combobox', {
      name: /Search commands, subjects, or YYYY-MM-DD/i,
    });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(commandInput).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(commandInput, { target: { value: 'What-If' } });
    expect(
      await screen.findByRole('option', { name: /What-If/i })
    ).toBeInTheDocument();
    fireEvent.keyDown(commandInput, { key: 'Enter' });
    expect(
      await screen.findByRole('heading', { name: /What-If/i })
    ).toBeInTheDocument();
    await waitFor(
      () => {
        expect(commandInput).toHaveAttribute('aria-expanded', 'false');
      },
      { timeout: 1500 }
    );

    // Open Command Palette again, jump to nested Subject match, and confirm Subjects view opens
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(commandInput).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(commandInput, { target: { value: 'Linear' } });
    const subjectOption = await screen.findByRole('option', {
      name: /Linear Algebra/i,
    });
    fireEvent.click(subjectOption);
    expect(
      (await screen.findAllByRole('heading', { name: 'Linear Algebra' })).length
    ).toBeGreaterThanOrEqual(1);
    await waitFor(
      () => {
        expect(commandInput).toHaveAttribute('aria-expanded', 'false');
      },
      { timeout: 1500 }
    );

    // Verify Escape closes an open Command Palette
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(commandInput).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(commandInput, { key: 'Escape' });
    expect(commandInput).toHaveAttribute('aria-expanded', 'false');

    // Open Profile page and save student name
    fireEvent.click(document.getElementById('nav-profile')!);
    expect(
      await screen.findByRole('heading', { name: 'Profile' })
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Display Name/i), {
      target: { value: 'Tuhin' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Name/i }));
    await waitFor(
      () => {
        expect(screen.getAllByText('Tuhin').length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 3000 }
    );

    // Open Notifications page
    fireEvent.click(document.getElementById('nav-notifications')!);
    expect(
      await screen.findByRole('heading', { name: 'Notifications' })
    ).toBeInTheDocument();

    // Open Settings page and verify SwitchButton toggles system-wide dark/light theme and DetentDial works
    fireEvent.click(document.getElementById('nav-settings')!);
    expect(
      await screen.findByRole('heading', { name: 'Settings' })
    ).toBeInTheDocument();

    const themeSwitch = screen.getByRole('button', { name: /Dark theme/i });
    expect(themeSwitch).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    fireEvent.click(themeSwitch);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(themeSwitch).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('margin-theme')).toBe('dark');
    fireEvent.click(themeSwitch);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(themeSwitch).toHaveAttribute('aria-pressed', 'false');
    expect(localStorage.getItem('margin-theme')).toBe('light');

    const defaultDial = screen.getByRole('slider', { name: 'Default' });
    expect(defaultDial).toHaveAttribute('aria-valuenow', '75');
    fireEvent.keyDown(defaultDial, { key: 'ArrowUp' });
    expect(defaultDial).toHaveAttribute('aria-valuenow', '76');

    // Change App Default Timezone via searchable TimezoneSelect and save
    const appTzTrigger = screen.getByRole('combobox', {
      name: /App default timezone/i,
    });
    fireEvent.click(appTzTrigger);
    const tzFilter = await screen.findByRole('textbox', {
      name: /Filter timezones/i,
    });
    fireEvent.change(tzFilter, { target: { value: 'Tokyo' } });
    fireEvent.click(
      await screen.findByRole('option', { name: /Osaka, Sapporo, Tokyo/i })
    );
    expect(appTzTrigger).toHaveTextContent(/Osaka, Sapporo, Tokyo/);
    fireEvent.click(
      screen.getByRole('button', { name: /Update Default Timezone/i })
    );
    expect(
      await screen.findByText(
        /Default timezone set to Asia\/Tokyo/i,
        {},
        { timeout: 3000 }
      )
    ).toBeInTheDocument();

    // Select India by searching "Mumbai" and confirm "Chennai, Kolkata, Mumbai, New Delhi" works in Active Semester Timezone selector
    const semTzTrigger = screen.getByRole('combobox', {
      name: /Semester Timezone/i,
    });
    fireEvent.click(semTzTrigger);
    const semTzFilter = await screen.findByRole('textbox', {
      name: /Filter timezones/i,
    });
    fireEvent.change(semTzFilter, { target: { value: 'Mumbai' } });
    fireEvent.click(
      await screen.findByRole('option', {
        name: /Chennai, Kolkata, Mumbai, New Delhi/i,
      })
    );
    expect(semTzTrigger).toHaveTextContent(
      /Chennai, Kolkata, Mumbai, New Delhi/
    );

    // Verify Archive UndoButton enters pending undo window and cancels on click
    const archiveBtn = screen.getByRole('button', { name: 'Archive' });
    fireEvent.click(archiveBtn);
    expect(archiveBtn).toHaveAttribute('data-phase', 'pending');
    fireEvent.click(archiveBtn);
    expect(archiveBtn).toHaveAttribute('data-phase', 'idle');
    expect(await screen.findByText('Archive cancelled')).toBeInTheDocument();

    // Verify Trash Semester opens an in-app themed Modal instead of window.confirm
    fireEvent.click(screen.getByRole('button', { name: /Trash semester/i }));
    expect(
      await screen.findByRole('dialog', { name: /Move Semester to Trash/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(
      screen.queryByRole('dialog', { name: /Move Semester to Trash/i })
    ).not.toBeInTheDocument();

    // Open Timetable page and verify SmoothTab weekday switcher works
    fireEvent.click(document.getElementById('nav-timetable')!);
    const weekdayTabs = await screen.findByRole('tablist', { name: 'Weekdays' });
    expect(weekdayTabs).toBeInTheDocument();
    const tueTab = screen.getByRole('tab', { name: /^Tue\b/i });
    fireEvent.click(tueTab);
    expect(
      await screen.findByText('No recurring classes scheduled on Tuesday.')
    ).toBeInTheDocument();

    // Add Extra class on Dashboard using custom Select dropdown, confirm Dashboard has no delete button, then delete in Calendar
    fireEvent.click(document.getElementById('nav-dashboard')!);
    fireEvent.click(
      await screen.findByRole('button', { name: /Add Extra Class \(Today\)/i })
    );
    fireEvent.click(await screen.findByRole('button', { name: /Initial Status/i }));
    const statusTrigger = await screen.findByRole('combobox', {
      name: /Initial Status/i,
    });
    fireEvent.click(statusTrigger);
    fireEvent.click(await screen.findByRole('option', { name: 'Attended' }));
    expect(statusTrigger).toHaveTextContent('Attended');
    fireEvent.click(
      await screen.findByRole('button', { name: /^Add Extra Class$/i })
    );
    expect(
      await screen.findByRole('heading', { name: 'Linear Algebra' }, { timeout: 3000 })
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

    // Open Timetable cleanly -> lands on Today's weekday by default; add a recurring slot with "Start Today",
    // verify immediate reflection on Dashboard Today's Classes & absence of Subject Attendance Summary,
    // then Safe Delete it and verify What-If zero-overwrite inputs
    fireEvent.click(document.getElementById('nav-timetable')!);
    const jsDay = new Date().getDay();
    const todayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][jsDay];
    const todayTab = screen.getByRole('tab', {
      name: new RegExp(`^${todayShort}\\b`, 'i'),
    });
    expect(todayTab).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Add Slot/i }));
    const startTodayRadio = await screen.findByRole('radio', { name: /Start Today/i });
    expect(startTodayRadio).toHaveAttribute('aria-checked', 'true');
    const addToTimetableBtn = screen.getByRole('button', { name: /Add to Timetable/i });
    fireEvent.click(addToTimetableBtn);
    expect(addToTimetableBtn).toHaveAttribute('data-status', 'pending');
    expect(
      await screen.findByRole(
        'button',
        { name: /Safe delete Linear Algebra/i },
        { timeout: 3000 }
      )
    ).toBeInTheDocument();

    fireEvent.click(document.getElementById('nav-dashboard')!);
    expect(
      screen.queryByRole('heading', { name: /Subject Attendance Summary/i })
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Linear Algebra' }, { timeout: 3000 })
    ).toBeInTheDocument();

    fireEvent.click(document.getElementById('nav-what-if')!);
    const futureAttendedInput = (await screen.findByLabelText(
      /Future Attended/i
    )) as HTMLInputElement;
    expect(futureAttendedInput.value).toBe('0');
    fireEvent.focus(futureAttendedInput);
    fireEvent.change(futureAttendedInput, { target: { value: '05' } });
    expect(futureAttendedInput.value).toBe('5');
    fireEvent.change(futureAttendedInput, { target: { value: '50' } });
    expect(futureAttendedInput.value).toBe('50');
    fireEvent.change(futureAttendedInput, { target: { value: '' } });
    fireEvent.blur(futureAttendedInput);
    expect(futureAttendedInput.value).toBe('0');

    fireEvent.click(document.getElementById('nav-timetable')!);
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${todayShort}\\b`, 'i') }));
    fireEvent.click(await screen.findByRole('button', { name: /Safe delete Linear Algebra/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Safe Delete/i }));
    await waitFor(
      () => {
        expect(
          screen.queryByRole('button', { name: /Safe delete Linear Algebra/i })
        ).not.toBeInTheDocument();
      },
      { timeout: 3000 }
    );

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

    // Verify mobile viewport (< 1024px) activates SmoothDrawer for Subjects Add Subject & Timetable Add Slot / Add Extra
    const prevWidth = window.innerWidth;
    try {
      window.innerWidth = 390;
      fireEvent(window, new Event('resize'));

      fireEvent.click(document.getElementById('nav-subjects')!);
      fireEvent.click(await screen.findByRole('button', { name: /Add Subject/i }));
      expect(document.querySelector('[data-drawer-mode="mobile"]')).not.toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

      fireEvent.click(document.getElementById('nav-timetable')!);
      fireEvent.click(await screen.findByRole('button', { name: /Add Slot/i }));
      await waitFor(() => {
        expect(document.querySelector('[data-drawer-mode="mobile"]')).not.toBeNull();
      });
      fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

      fireEvent.click(await screen.findByRole('button', { name: /Add Extra Class \(Today\)/i }));
      await waitFor(() => {
        expect(document.querySelector('[data-drawer-mode="mobile"]')).not.toBeNull();
      });
      const cancelButtons = screen.getAllByRole('button', { name: /Cancel/i });
      fireEvent.click(cancelButtons[cancelButtons.length - 1]);

      fireEvent.click(document.getElementById('nav-dashboard')!);
      fireEvent.click(await screen.findByRole('button', { name: /Add Extra Class \(Today\)/i }));
      await waitFor(() => {
        expect(
          screen.getByRole('dialog', { name: /Add Extra Class \(Today Only\)/i })
        ).toBeInTheDocument();
        expect(document.querySelector('[data-drawer-mode="mobile"]')).not.toBeNull();
      });
      const dashCancelButtons = screen.getAllByRole('button', { name: /Cancel/i });
      fireEvent.click(dashCancelButtons[dashCancelButtons.length - 1]);

      fireEvent.click(document.getElementById('nav-calendar')!);
      fireEvent.click(await screen.findByRole('button', { name: /Add Extra/i }));
      await waitFor(() => {
        expect(document.querySelector('[data-drawer-mode="mobile"]')).not.toBeNull();
      });
      const calCancelButtons = screen.getAllByRole('button', { name: /Cancel/i });
      fireEvent.click(calCancelButtons[calCancelButtons.length - 1]);
    } finally {
      window.innerWidth = prevWidth;
      fireEvent(window, new Event('resize'));
    }

    // Settings Reset All Data: desktop uses default Modal, mobile uses drawer, requires typing student name + 1s hold
    fireEvent.click(document.getElementById('nav-settings')!);
    expect(
      await screen.findByRole('heading', { name: 'Settings' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset All Data/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('dialog', { name: /Reset All Data/i })
      ).toBeInTheDocument();
      expect(document.querySelector('[data-drawer-mode="mobile"]')).toBeNull();
    });
    const desktopHoldBtn = screen.getByRole('button', {
      name: /Hold to Reset All Data/i,
    });
    expect(desktopHoldBtn).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    try {
      window.innerWidth = 390;
      fireEvent(window, new Event('resize'));

      fireEvent.click(screen.getByRole('button', { name: /Reset All Data/i }));
      await waitFor(() => {
        expect(document.querySelector('[data-drawer-mode="mobile"]')).not.toBeNull();
      });

      const nameInput = screen.getByLabelText(/Type your name/i);
      const mobileHoldBtn = screen.getByRole('button', {
        name: /Hold to Reset All Data/i,
      });
      expect(mobileHoldBtn).toBeDisabled();

      fireEvent.change(nameInput, { target: { value: 'Wrong' } });
      expect(mobileHoldBtn).toBeDisabled();

      fireEvent.change(nameInput, { target: { value: 'Tuhin' } });
      expect(mobileHoldBtn).not.toBeDisabled();

      fireEvent.keyDown(mobileHoldBtn, { key: ' ' });
      await new Promise((resolve) => setTimeout(resolve, 1150));

      expect(
        await screen.findByText(/What's Your Name\?/i, {}, { timeout: 3000 })
      ).toBeInTheDocument();
      expect(await db.semesters.count()).toBe(0);
      expect(await db.settings.count()).toBe(0);
    } finally {
      window.innerWidth = prevWidth;
      fireEvent(window, new Event('resize'));
    }
  }, 20000);
});
