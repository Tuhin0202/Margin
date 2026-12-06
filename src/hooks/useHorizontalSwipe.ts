import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
} from 'react';

const AXIS_LOCK_PX = 6;
const VELOCITY_WINDOW_MS = 100;
const PAUSE_RESET_MS = 80;
const SWIPE_VELOCITY_PX_PER_MS = 0.22;

interface Sample {
  x: number;
  t: number;
}

interface ActiveDrag {
  mode: 'touch' | 'pointer';
  id: number;
  startX: number;
  startY: number;
  startProgress: number;
  axis: 'x' | 'y' | null;
  width: number;
  samples: Sample[];
}

export interface HorizontalSwipeEnd {
  cancelled: boolean;
  isFlick: boolean;
  vx: number;
  velocity: number;
}

export interface UseHorizontalSwipeOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  enabled?: boolean;
  getProgress: () => number;
  onGestureDown?: () => void;
  onDragStart?: () => void;
  onDragMove: (rawProgress: number) => void;
  onDragEnd: (result: HorizontalSwipeEnd) => void;
}

export function useHorizontalSwipe({
  containerRef,
  enabled = true,
  getProgress,
  onGestureDown,
  onDragStart,
  onDragMove,
  onDragEnd,
}: UseHorizontalSwipeOptions) {
  const dragRef = useRef<ActiveDrag | null>(null);
  const suppressClickRef = useRef(false);
  const isDraggingRef = useRef(false);

  const callbacksRef = useRef({
    getProgress,
    onGestureDown,
    onDragStart,
    onDragMove,
    onDragEnd,
  });
  callbacksRef.current = {
    getProgress,
    onGestureDown,
    onDragStart,
    onDragMove,
    onDragEnd,
  };

  const lockAxisIfReady = useCallback(
    (
      current: ActiveDrag,
      clientX: number,
      clientY: number,
      timeStamp: number,
      el: HTMLDivElement,
      preventNativeTouchScroll?: () => void
    ): boolean => {
      const dx = clientX - current.startX;
      const dy = clientY - current.startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_PX) {
        return false;
      }
      current.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (current.axis === 'x') {
        preventNativeTouchScroll?.();
        callbacksRef.current.onDragStart?.();
        current.startProgress = callbacksRef.current.getProgress();
        current.startX = clientX;
        current.samples = [{ x: clientX, t: timeStamp }];
        isDraggingRef.current = true;
        el.dataset.dragging = '';
        if (current.mode === 'pointer') {
          try {
            el.setPointerCapture?.(current.id);
          } catch {
            // Ignore capture errors when pointer is no longer active.
          }
        }
        return true;
      }
      return false;
    },
    []
  );

  const pushSampleAndMove = useCallback(
    (current: ActiveDrag, clientX: number, timeStamp: number) => {
      current.samples.push({ x: clientX, t: timeStamp });
      while (
        current.samples.length > 2 &&
        timeStamp - current.samples[0].t > VELOCITY_WINDOW_MS
      ) {
        current.samples.shift();
      }
      const raw = current.startProgress - (clientX - current.startX) / current.width;
      callbacksRef.current.onDragMove(raw);
    },
    []
  );

  const finishGesture = useCallback(
    (endX: number, timeStamp: number, cancelled: boolean, el: HTMLDivElement | null) => {
      const current = dragRef.current;
      if (!current) return;
      dragRef.current = null;
      isDraggingRef.current = false;
      if (el) {
        delete el.dataset.dragging;
      }
      if (current.axis !== 'x') {
        return;
      }

      if (!cancelled) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }

      let vx = 0;
      if (!cancelled && current.samples.length > 0) {
        const last = current.samples[current.samples.length - 1];
        if (timeStamp - last.t <= PAUSE_RESET_MS) {
          const recentStart =
            current.samples.find((s) => timeStamp - s.t <= VELOCITY_WINDOW_MS) ??
            current.samples[0];
          const dt = Math.max(timeStamp - recentStart.t, 1);
          vx = (endX - recentStart.x) / dt;
        }
      }

      callbacksRef.current.onDragEnd({
        cancelled,
        isFlick: !cancelled && Math.abs(vx) > SWIPE_VELOCITY_PX_PER_MS,
        vx,
        velocity: (-vx * 1000) / current.width,
      });
    },
    []
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) {
      dragRef.current = null;
      isDraggingRef.current = false;
      return;
    }

    const measureWidth = () =>
      el.clientWidth || el.getBoundingClientRect().width || 1;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        if (dragRef.current?.mode === 'touch') {
          const touch = e.changedTouches[0];
          finishGesture(
            touch?.clientX ?? dragRef.current.startX,
            e.timeStamp,
            true,
            el
          );
        }
        return;
      }
      const touch = e.touches[0];
      callbacksRef.current.onGestureDown?.();
      dragRef.current = {
        mode: 'touch',
        id: touch.identifier,
        startX: touch.clientX,
        startY: touch.clientY,
        startProgress: callbacksRef.current.getProgress(),
        axis: null,
        width: measureWidth(),
        samples: [{ x: touch.clientX, t: e.timeStamp }],
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const current = dragRef.current;
      if (!current || current.mode !== 'touch') return;
      if (e.touches.length > 1) {
        finishGesture(
          current.samples[current.samples.length - 1]?.x ?? current.startX,
          e.timeStamp,
          true,
          el
        );
        return;
      }

      const touch = Array.from(e.touches).find((t) => t.identifier === current.id);
      if (!touch) return;

      if (current.axis === null) {
        lockAxisIfReady(current, touch.clientX, touch.clientY, e.timeStamp, el, () => {
          if (e.cancelable) e.preventDefault();
        });
      }
      if (current.axis !== 'x') return;

      if (e.cancelable) {
        e.preventDefault();
      }
      pushSampleAndMove(current, touch.clientX, e.timeStamp);
    };

    const handleTouchEndOrCancel = (e: TouchEvent, cancelled: boolean) => {
      const current = dragRef.current;
      if (!current || current.mode !== 'touch') return;
      const touch = Array.from(e.changedTouches).find(
        (t) => t.identifier === current.id
      );
      if (!touch) return;
      finishGesture(touch.clientX, e.timeStamp, cancelled, el);
    };

    const handleTouchEnd = (e: TouchEvent) => handleTouchEndOrCancel(e, false);
    const handleTouchCancel = (e: TouchEvent) => handleTouchEndOrCancel(e, true);

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [containerRef, enabled, finishGesture, lockAxisIfReady, pushSampleAndMove]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled || e.pointerType === 'touch') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    callbacksRef.current.onGestureDown?.();
    dragRef.current = {
      mode: 'pointer',
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startProgress: callbacksRef.current.getProgress(),
      axis: null,
      width: e.currentTarget.clientWidth || e.currentTarget.getBoundingClientRect().width || 1,
      samples: [{ x: e.clientX, t: e.timeStamp }],
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const current = dragRef.current;
    if (!current || current.mode !== 'pointer' || current.id !== e.pointerId) return;
    if (current.axis === null) {
      lockAxisIfReady(current, e.clientX, e.clientY, e.timeStamp, e.currentTarget);
    }
    if (current.axis !== 'x') return;
    pushSampleAndMove(current, e.clientX, e.timeStamp);
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const current = dragRef.current;
    if (!current || current.mode !== 'pointer' || current.id !== e.pointerId) return;
    finishGesture(e.clientX, e.timeStamp, cancelled, e.currentTarget);
  };

  const onClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return {
    isDraggingRef,
    handlers: {
      onClickCapture,
      onLostPointerCapture: (e: ReactPointerEvent<HTMLDivElement>) => endPointer(e, true),
      onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => endPointer(e, true),
      onPointerDown,
      onPointerMove,
      onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => endPointer(e, false),
    },
  };
}
