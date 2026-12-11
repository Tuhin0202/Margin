import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../data/local/db';
import {
  setActiveSemesterId,
  setStudentName,
} from '../../data/local/repositories/settingsRepo';
import { createSubject } from '../../data/local/repositories/subjectRepo';
import { SubjectTile } from '../../features/subjects/SubjectTile';
import type { LocalSemester } from '../../domain/types';

const SEMESTER: LocalSemester = {
  id: 'sem-edit-att',
  namespace: 'local',
  name: 'Odd 2026',
  startDate: '2026-08-01',
  endDate: '2026-12-20',
  timezone: 'UTC',
  defaultTargetPct: 75,
  overallTargetPct: null,
  status: 'active',
  archivedAt: null,
  reopenedAt: null,
  sourceSemesterId: null,
  deletedAt: null,
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
};

describe('SubjectTile Edit Attendance', () => {
  beforeEach(async () => {
    await db.semesters.clear();
    await db.subjects.clear();
    await db.recurringSlots.clear();
    await db.occurrences.clear();
    await db.attendanceHistory.clear();
    await db.settings.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('customizes Attended and Missed counts from the Subjects card and saves offsets', async () => {
    await db.semesters.add(SEMESTER);
    await setActiveSemesterId(SEMESTER.id, db);
    await setStudentName('Tuhin', db);

    const created = await createSubject(
      { semesterId: SEMESTER.id, name: 'Computer Networks', code: 'CS-304' },
      db
    );
    if (!created.ok) throw new Error('Failed to create subject');

    const onError = vi.fn();
    const onNotice = vi.fn();

    render(
      <SubjectTile
        subject={created.data}
        semester={SEMESTER}
        occurrences={[]}
        attendanceHistory={[]}
        onError={onError}
        onNotice={onNotice}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Computer Networks/i }));
    fireEvent.click(screen.getByRole('button', { name: /Edit Attendance\s*0A \/ 0M/i }));

    const attendedInput = screen.getByLabelText('Attended') as HTMLInputElement;
    const missedInput = screen.getByLabelText('Missed') as HTMLInputElement;

    fireEvent.focus(attendedInput);
    fireEvent.change(attendedInput, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Increment missed classes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increment missed classes' }));

    expect(attendedInput.value).toBe('12');
    expect(missedInput.value).toBe('2');
    expect(screen.getByText('12/14 counted')).toBeInTheDocument();
    expect(screen.getByText('85.71%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save Attendance/i }));

    await waitFor(async () => {
      const updated = await db.subjects.get(created.data.id);
      expect(updated?.attendedOffset).toBe(12);
      expect(updated?.missedOffset).toBe(2);
    });

    expect(onError).not.toHaveBeenCalled();
    expect(onNotice).toHaveBeenCalledWith('Updated attendance for "Computer Networks"');
  });
});
