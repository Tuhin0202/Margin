import React from 'react';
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

  it('starts clean on onboarding and lets user create a semester, add subject, and navigate views', async () => {
    render(<App />);

    // Clean start: Create Your First Semester screen
    expect(
      await screen.findByText(/Create Your First Semester/i)
    ).toBeInTheDocument();

    // Create semester with default preset values
    fireEvent.click(screen.getByRole('button', { name: /Create Semester/i }));

    // Should land on Dashboard with empty state (no invented attendance)
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByText(/No counted classes yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/Local only/i)).not.toBeInTheDocument();

    // Navigate to Subjects and add a subject manually
    fireEvent.click(document.getElementById('nav-subjects')!);
    fireEvent.click(screen.getByRole('button', { name: /Add Subject/i }));
    fireEvent.change(screen.getByLabelText(/Subject Name/i), {
      target: { value: 'Linear Algebra' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Subject/i }));

    expect(await screen.findByText('Linear Algebra')).toBeInTheDocument();
  });
});
