import { useRef } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type HorizontalSwipeEnd,
  useHorizontalSwipe,
} from '../../hooks/useHorizontalSwipe';
import SmoothTab from '../../components/ui/SmoothTab';

afterEach(() => {
  cleanup();
});

function makeTouchEvent(
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  points: { identifier: number; clientX: number; clientY: number }[],
  timeStamp: number
): Event {
  const evt = new Event(type, { bubbles: true, cancelable: true });
  const list = type === 'touchend' || type === 'touchcancel' ? [] : points;
  Object.defineProperty(evt, 'touches', { value: list });
  Object.defineProperty(evt, 'changedTouches', { value: points });
  Object.defineProperty(evt, 'timeStamp', { value: timeStamp });
  return evt;
}

function Harness({
  onMove,
  onEnd,
  initialProgress = 1,
}: {
  onMove: (p: number) => void;
  onEnd: (res: HorizontalSwipeEnd) => void;
  initialProgress?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const progressRef = useRef(initialProgress);
  const { handlers } = useHorizontalSwipe({
    containerRef: ref,
    getProgress: () => progressRef.current,
    onDragMove: (raw) => {
      progressRef.current = raw;
      onMove(raw);
    },
    onDragEnd: onEnd,
  });

  return (
    <div
      ref={ref}
      data-testid="swipe-surface"
      {...handlers}
    />
  );
}

describe('useHorizontalSwipe', () => {
  it('locks horizontal touch drag, calls preventDefault on touchmove, and tracks 1:1', () => {
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const { getByTestId } = render(<Harness onMove={onMove} onEnd={onEnd} />);
    const el = getByTestId('swipe-surface') as HTMLDivElement;
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });

    el.dispatchEvent(
      makeTouchEvent('touchstart', [{ identifier: 1, clientX: 150, clientY: 100 }], 10)
    );
    const moveLock = makeTouchEvent(
      'touchmove',
      [{ identifier: 1, clientX: 140, clientY: 101 }],
      26
    );
    el.dispatchEvent(moveLock);
    expect(moveLock.defaultPrevented).toBe(true);
    expect('dragging' in el.dataset).toBe(true);
    expect(onMove).toHaveBeenLastCalledWith(1);

    const moveHalf = makeTouchEvent(
      'touchmove',
      [{ identifier: 1, clientX: 40, clientY: 104 }],
      150
    );
    el.dispatchEvent(moveHalf);
    expect(moveHalf.defaultPrevented).toBe(true);
    expect(onMove).toHaveBeenLastCalledWith(1.5);

    // Pause > 80ms before lifting finger -> no accidental flick
    el.dispatchEvent(
      makeTouchEvent('touchend', [{ identifier: 1, clientX: 40, clientY: 104 }], 260)
    );
    expect('dragging' in el.dataset).toBe(false);
    expect(onEnd).toHaveBeenCalledWith(
      expect.objectContaining({ cancelled: false, isFlick: false, vx: 0 })
    );
  });

  it('registers fast touch flick when lifted right after movement', () => {
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const { getByTestId } = render(<Harness onMove={onMove} onEnd={onEnd} />);
    const el = getByTestId('swipe-surface') as HTMLDivElement;
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });

    el.dispatchEvent(
      makeTouchEvent('touchstart', [{ identifier: 2, clientX: 180, clientY: 80 }], 100)
    );
    el.dispatchEvent(
      makeTouchEvent('touchmove', [{ identifier: 2, clientX: 170, clientY: 81 }], 116)
    );
    el.dispatchEvent(
      makeTouchEvent('touchmove', [{ identifier: 2, clientX: 120, clientY: 82 }], 146)
    );
    el.dispatchEvent(
      makeTouchEvent('touchend', [{ identifier: 2, clientX: 110, clientY: 82 }], 160)
    );

    expect(onEnd).toHaveBeenCalledTimes(1);
    const result = onEnd.mock.calls[0][0] as HorizontalSwipeEnd;
    expect(result.cancelled).toBe(false);
    expect(result.isFlick).toBe(true);
    expect(result.vx).toBeLessThan(-0.22);
  });

  it('leaves vertical touch scrolling native without calling preventDefault', () => {
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const { getByTestId } = render(<Harness onMove={onMove} onEnd={onEnd} />);
    const el = getByTestId('swipe-surface') as HTMLDivElement;
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });

    el.dispatchEvent(
      makeTouchEvent('touchstart', [{ identifier: 3, clientX: 100, clientY: 100 }], 10)
    );
    const verticalMove = makeTouchEvent(
      'touchmove',
      [{ identifier: 3, clientX: 102, clientY: 120 }],
      26
    );
    el.dispatchEvent(verticalMove);
    expect(verticalMove.defaultPrevented).toBe(false);
    expect('dragging' in el.dataset).toBe(false);
    expect(onMove).not.toHaveBeenCalled();

    el.dispatchEvent(
      makeTouchEvent('touchend', [{ identifier: 3, clientX: 102, clientY: 120 }], 50)
    );
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('updates SmoothTab track continuously under touch movement', () => {
    const onChange = vi.fn();
    const { container } = render(
      <SmoothTab
        value="mon"
        onChange={onChange}
        items={[
          { id: 'mon', title: 'Mon', content: <div>Monday panel</div> },
          { id: 'tue', title: 'Tue', content: <div>Tuesday panel</div> },
          { id: 'wed', title: 'Wed', content: <div>Wednesday panel</div> },
        ]}
      />
    );

    const panel = container.querySelector('.touch-pan-y') as HTMLDivElement;
    expect(panel).toBeTruthy();
    Object.defineProperty(panel, 'clientWidth', { value: 300, configurable: true });
    const track = panel.firstElementChild as HTMLDivElement;

    panel.dispatchEvent(
      makeTouchEvent('touchstart', [{ identifier: 4, clientX: 250, clientY: 50 }], 10)
    );
    panel.dispatchEvent(
      makeTouchEvent('touchmove', [{ identifier: 4, clientX: 240, clientY: 51 }], 26)
    );
    panel.dispatchEvent(
      makeTouchEvent('touchmove', [{ identifier: 4, clientX: 90, clientY: 51 }], 120)
    );

    expect(track.style.transform).toContain('translate3d(');
    expect(track.style.transform).not.toContain('translate3d(0%');

    // Held briefly then released at 50% (150px / 300px) -> snaps to Tue (index 1)
    panel.dispatchEvent(
      makeTouchEvent('touchend', [{ identifier: 4, clientX: 90, clientY: 51 }], 240)
    );
    expect(onChange).toHaveBeenCalledWith('tue');
  });

  it('cancels cleanly when lostpointercapture fires mid-pointer drag without flicking', () => {
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const { getByTestId } = render(<Harness onMove={onMove} onEnd={onEnd} />);
    const el = getByTestId('swipe-surface') as HTMLDivElement;
    Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });

    fireEvent.pointerDown(el, { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 150, clientY: 80 });
    fireEvent.pointerMove(el, { pointerId: 7, pointerType: 'mouse', clientX: 140, clientY: 81 });
    fireEvent.lostPointerCapture(el, { pointerId: 7, pointerType: 'mouse', clientX: 135, clientY: 81 });

    expect(onEnd).toHaveBeenCalledWith(
      expect.objectContaining({ cancelled: true, isFlick: false })
    );
  });
});
