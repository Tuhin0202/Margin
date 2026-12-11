import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import WhatIfView from '../../features/what-if/WhatIfView';
import type { LocalOccurrence, LocalSemester, LocalSubject } from '../../domain/types';

afterEach(() => {
  cleanup();
});

const SEMESTER: LocalSemester = {
  id: 'sem-1',
  namespace: 'local',
  name: 'Odd 2026',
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
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
};

const SUBJECTS: LocalSubject[] = [
  {
    id: 'sub-1',
    namespace: 'local',
    semesterId: 'sem-1',
    name: 'Linear Algebra',
    code: 'MATH-201',
    teacher: null,
    room: null,
    notes: null,
    targetPct: null,
    deletedAt: null,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
  {
    id: 'sub-2',
    namespace: 'local',
    semesterId: 'sem-1',
    name: 'Systems',
    code: 'CS-301',
    teacher: null,
    room: null,
    notes: null,
    targetPct: 80,
    deletedAt: null,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
];

function occ(
  id: string,
  subjectId: string,
  status: LocalOccurrence['status']
): LocalOccurrence {
  return {
    id,
    namespace: 'local',
    semesterId: 'sem-1',
    subjectId,
    recurringSlotId: null,
    classDate: '2026-09-01',
    origin: 'recurring',
    orderSnapshot: 0,
    status,
    provenanceTag: null,
    isUserModified: false,
    deletedAt: null,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  };
}

describe('WhatIfView intuitive simulator', () => {
  it('switches scope via Select, updates via steppers and smart presets, and toggles sequence', () => {
    // sub-1: 3 attended, 2 missed => 60.00% (below 75%, needs 3 consecutive)
    // sub-2: 4 attended, 0 missed => 100.00% (above 80%, can miss 1)
    // overall: 7 attended, 2 missed => 77.78%
    const occurrences: LocalOccurrence[] = [
      occ('o1', 'sub-1', 'Attended'),
      occ('o2', 'sub-1', 'Attended'),
      occ('o3', 'sub-1', 'Attended'),
      occ('o4', 'sub-1', 'Missed'),
      occ('o5', 'sub-1', 'Missed'),
      occ('o6', 'sub-2', 'Attended'),
      occ('o7', 'sub-2', 'Attended'),
      occ('o8', 'sub-2', 'Attended'),
      occ('o9', 'sub-2', 'Attended'),
    ];

    render(
      <WhatIfView
        semester={SEMESTER}
        subjects={SUBJECTS}
        occurrences={occurrences}
      />
    );

    // Overall standing starts on Current Standing with Max I can miss chip
    expect(screen.getByText('Current Standing')).toBeInTheDocument();
    expect(screen.getByText('7 Attended / 9 Total')).toBeInTheDocument();

    // Switch scope via dropdown to Linear Algebra (60.00%, below 75%)
    const scopeTrigger = screen.getByRole('combobox', { name: /Calculation Scope/i });
    fireEvent.click(scopeTrigger);
    const listbox = screen.getByRole('listbox');
    fireEvent.click(within(listbox).getByRole('option', { name: /Linear Algebra/i }));

    expect(screen.getByText('3 Attended / 5 Total')).toBeInTheDocument();
    const reachTargetBtn = screen.getByRole('button', {
      name: /To reach target \(\+3 Attended\)/i,
    });
    fireEvent.click(reachTargetBtn);

    expect(screen.getByText('Projected Outcome')).toBeInTheDocument();
    expect(screen.getByText('6 Attended / 8 Total')).toBeInTheDocument();
    expect(screen.getByText('+15.00%')).toBeInTheDocument();

    // Stepper -/+ adjusts Future Missed cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Increment missed count' }));
    const missedInput = screen.getByLabelText(/Future Missed/i) as HTMLInputElement;
    expect(missedInput.value).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Decrement missed count' }));
    expect(missedInput.value).toBe('0');

    // Expand step-by-step sequence, add an item, verify badge count, then Reset
    fireEvent.click(screen.getByRole('button', { name: /Step-by-step sequence/i }));
    fireEvent.click(screen.getByRole('button', { name: '+ Attended' }));
    expect(screen.getByRole('button', { name: 'Attended ×' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(screen.getByText('Current Standing')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Attended ×' })).not.toBeInTheDocument();
  });

  it('evaluates Current Standing and quick recovery against custom Target % override', () => {
    // overall: 7 attended, 2 missed => 77.78% (meets 75% default, below 90% custom target)
    // To reach 90% from 7/9: (7 + x)/(9 + x) >= 0.9 => 7 + x >= 8.1 + 0.9x => 0.1x >= 1.1 => x = 11
    const occurrences: LocalOccurrence[] = [
      occ('o1', 'sub-1', 'Attended'),
      occ('o2', 'sub-1', 'Attended'),
      occ('o3', 'sub-1', 'Attended'),
      occ('o4', 'sub-1', 'Missed'),
      occ('o5', 'sub-1', 'Missed'),
      occ('o6', 'sub-2', 'Attended'),
      occ('o7', 'sub-2', 'Attended'),
      occ('o8', 'sub-2', 'Attended'),
      occ('o9', 'sub-2', 'Attended'),
    ];

    render(
      <WhatIfView
        semester={SEMESTER}
        subjects={SUBJECTS}
        occurrences={occurrences}
      />
    );

    const targetInput = screen.getByLabelText(/Target %/i);
    fireEvent.change(targetInput, { target: { value: '90' } });

    expect(
      screen.getByText(/Below 90\.00% · attend 11 consecutive class\(es\) to recover\./i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Meets 90\.00% target\./i)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /To reach target \(\+11 Attended\)/i })
    ).toBeInTheDocument();
  });
});
