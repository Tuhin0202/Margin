import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SubjectsView from '../../features/subjects/SubjectsView';
import { SubjectTile } from '../../features/subjects/SubjectTile';
import type { LocalSemester, LocalSubject } from '../../domain/types';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SEMESTER: LocalSemester = {
  id: 'sem-1',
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

const SUBJECT: LocalSubject = {
  id: 'sub-1',
  namespace: 'local',
  semesterId: 'sem-1',
  name: 'Distributed Systems',
  code: 'CS401',
  teacher: null,
  room: null,
  notes: null,
  targetPct: null,
  deletedAt: null,
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
};

describe('SubjectTile mobile scroll preservation', () => {
  it('preserves scrollY on mobile when opening and closing a subject card', () => {
    const prevWidth = window.innerWidth;
    const prevScrollY = window.scrollY;
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    let currentScrollY = 420;
    Object.defineProperty(window, 'innerWidth', {
      value: 390,
      configurable: true,
    });
    Object.defineProperty(window, 'scrollY', {
      get: () => currentScrollY,
      configurable: true,
    });
    const scrollToSpy = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation((_x, y) => {
        if (typeof y === 'number') {
          currentScrollY = y;
        }
      });

    try {
      const { container } = render(
        <SubjectTile
          subject={SUBJECT}
          semester={SEMESTER}
          occurrences={[]}
          attendanceHistory={[]}
          onError={vi.fn()}
          onNotice={vi.fn()}
        />
      );

      const wrapper = container.firstElementChild as HTMLElement;
      expect(wrapper.className).toContain('[overflow-anchor:none]');

      const trigger = screen.getByRole('button', { name: /Distributed Systems/i });
      fireEvent.click(trigger, { detail: 1 });

      const clippedPanel = container.querySelector('.overflow-hidden');
      expect(clippedPanel).toBeTruthy();

      // Simulate browser jumping scrollY to 0 when opening
      currentScrollY = 0;
      const openCb = rafQueue.shift();
      openCb?.(performance.now());
      expect(scrollToSpy).toHaveBeenCalledWith(0, 420);
      expect(currentScrollY).toBe(420);

      // Closing via close button should not refocus trigger on mobile and should guard scroll
      const focusSpy = vi.spyOn(trigger, 'focus');
      const closeBtn = screen.getAllByRole('button', {
        name: 'Close subject details',
      })[0];
      fireEvent.click(closeBtn, { detail: 1 });
      expect(focusSpy).not.toHaveBeenCalled();

      currentScrollY = 0;
      const closeCb = rafQueue.pop();
      closeCb?.(performance.now());
      expect(currentScrollY).toBe(420);
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        value: prevWidth,
        configurable: true,
      });
      Object.defineProperty(window, 'scrollY', {
        value: prevScrollY,
        configurable: true,
      });
    }
  });

  it('cancels scroll guard immediately when user scrolls with touchmove', () => {
    const prevWidth = window.innerWidth;
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    let currentScrollY = 300;
    Object.defineProperty(window, 'innerWidth', {
      value: 390,
      configurable: true,
    });
    Object.defineProperty(window, 'scrollY', {
      get: () => currentScrollY,
      configurable: true,
    });
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    try {
      render(
        <SubjectTile
          subject={SUBJECT}
          semester={SEMESTER}
          occurrences={[]}
          attendanceHistory={[]}
          onError={vi.fn()}
          onNotice={vi.fn()}
        />
      );

      const trigger = screen.getByRole('button', { name: /Distributed Systems/i });
      fireEvent.click(trigger, { detail: 1 });

      window.dispatchEvent(new Event('touchmove', { bubbles: true }));
      currentScrollY = 180;
      rafQueue.forEach((cb) => cb(performance.now()));
      expect(scrollToSpy).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        value: prevWidth,
        configurable: true,
      });
    }
  });

  it('adds bottom scroll clearance in SubjectsView when a bottom expanded panel overflows the grid', async () => {
    const getBCRSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.className.includes('grid')) {
          return {
            top: 140,
            bottom: 450,
            left: 0,
            right: 390,
            width: 390,
            height: 310,
            x: 0,
            y: 140,
            toJSON: () => ({}),
          };
        }
        if (this.className.includes('[overflow-anchor:none]')) {
          return {
            top: 330,
            bottom: 450,
            left: 0,
            right: 390,
            width: 390,
            height: 120,
            x: 0,
            y: 330,
            toJSON: () => ({}),
          };
        }
        return {
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          width: 0,
          height: 0,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        };
      });

    const originalOffsetHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'offsetHeight'
    );
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        return this.className.includes('shrink-0 p-5') ? 430 : 120;
      },
    });

    try {
      const { container } = render(
        <SubjectsView
          semester={SEMESTER}
          subjects={[SUBJECT]}
          occurrences={[]}
          attendanceHistory={[]}
          onError={vi.fn()}
          onNotice={vi.fn()}
        />
      );

      expect(
        container.querySelector('[data-subjects-bottom-spacer="true"]')
      ).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Distributed Systems/i }), {
        detail: 1,
      });

      const spacer = container.querySelector(
        '[data-subjects-bottom-spacer="true"]'
      ) as HTMLElement | null;
      expect(spacer).toBeTruthy();
      expect(spacer?.style.height).toBe('310px');

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Close subject details' })[0],
        { detail: 0 }
      );

      await waitFor(() => {
        expect(
          container.querySelector('[data-subjects-bottom-spacer="true"]')
        ).toBeNull();
      });
    } finally {
      getBCRSpy.mockRestore();
      if (originalOffsetHeight) {
        Object.defineProperty(
          HTMLElement.prototype,
          'offsetHeight',
          originalOffsetHeight
        );
      }
    }
  });
});
