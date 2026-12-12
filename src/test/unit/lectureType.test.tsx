import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../data/local/db';
import { createSubject } from '../../data/local/repositories/subjectRepo';
import { OccurrenceCard } from '../../components/attendance/OccurrenceCard';
import SubjectsView from '../../features/subjects/SubjectsView';
import { SubjectTile } from '../../features/subjects/SubjectTile';
import type { LocalOccurrence, LocalSemester } from '../../domain/types';

const SEMESTER: LocalSemester = {
  id: 'sem-lec',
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

describe('Subject Lecture Type (Lec / Lab)', () => {
  beforeEach(async () => {
    await db.semesters.clear();
    await db.subjects.clear();
    await db.recurringSlots.clear();
    await db.occurrences.clear();
    await db.attendanceHistory.clear();
    await db.settings.clear();
    await db.semesters.add(SEMESTER);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows LEC/LAB instead of Added and Pending badges in Calendar OccurrenceCard', () => {
    const occ: LocalOccurrence = {
      id: 'occ-1',
      namespace: 'local',
      semesterId: SEMESTER.id,
      subjectId: 'sub-lab',
      recurringSlotId: 'slot-1',
      classDate: '2026-09-01',
      status: 'Pending',
      origin: 'recurring',
      provenanceTag: 'Added',
      orderSnapshot: 0,
      isUserModified: false,
      deletedAt: null,
      createdAt: '2026-08-01T00:00:00.000Z',
      updatedAt: '2026-08-01T00:00:00.000Z',
    };

    render(
      <OccurrenceCard
        occurrence={occ}
        subject={{
          id: 'sub-lab',
          namespace: 'local',
          semesterId: SEMESTER.id,
          name: 'Networks Lab',
          code: 'CS-309',
          teacher: null,
          room: 'Lab 2',
          notes: null,
          targetPct: null,
          lectureType: 'lab',
          deletedAt: null,
          createdAt: '2026-08-01T00:00:00.000Z',
          updatedAt: '2026-08-01T00:00:00.000Z',
        }}
        orderNumber={1}
        onToggleStatus={vi.fn()}
      />
    );

    expect(screen.getByText('LAB')).toBeInTheDocument();
    expect(screen.queryByText('Added')).not.toBeInTheDocument();
    expect(screen.queryByText('Pending')).not.toBeInTheDocument();
  });

  it('creates a subject with selected lecture type and allows editing it later', async () => {
    const onNotice = vi.fn();
    render(
      <SubjectsView
        semester={SEMESTER}
        subjects={[]}
        occurrences={[]}
        attendanceHistory={[]}
        onError={vi.fn()}
        onNotice={onNotice}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Add Subject/i }));
    fireEvent.change(screen.getByLabelText(/Subject Name/i), {
      target: { value: 'Compiler Lab' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lab' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Subject/i }));

    await waitFor(async () => {
      const saved = await db.subjects.toArray();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe('Compiler Lab');
      expect(saved[0].lectureType).toBe('lab');
    });

    cleanup();

    const existing = await createSubject(
      { semesterId: SEMESTER.id, name: 'Physics Lab', lectureType: 'lab' },
      db
    );
    if (!existing.ok) throw new Error('Failed to create subject');

    render(
      <SubjectTile
        subject={existing.data}
        semester={SEMESTER}
        occurrences={[]}
        attendanceHistory={[]}
        onError={vi.fn()}
        onNotice={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Physics Lab/i }));
    fireEvent.click(screen.getByRole('button', { name: /Edit Subject & Target/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Lec' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(async () => {
      const updated = await db.subjects.get(existing.data.id);
      expect(updated?.lectureType).toBe('lec');
    });
  });
});
