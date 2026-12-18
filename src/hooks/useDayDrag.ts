import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

/**
 * Przeciąganie treningu na inny dzień — jedna obsługa dla myszy i dotyku.
 *
 * - Mysz/rysik: przeciąganie startuje po przesunięciu o kilka pikseli.
 * - Dotyk: przytrzymanie (~350 ms), potem przeciągnięcie; zwykły ruch palca przewija stronę.
 *
 * Cele upuszczenia to dowolne elementy z atrybutem `data-drop-date="YYYY-MM-DD"`.
 */
export interface DragState<T> {
  item: T;
  x: number;
  y: number;
  overDate: string | null;
}

const MOUSE_THRESHOLD = 6;
const TOUCH_HOLD_MS = 350;
const TOUCH_CANCEL_PX = 10;

export function useDayDrag<T>(onDrop: (item: T, date: string) => void) {
  const [drag, setDrag] = useState<DragState<T> | null>(null);
  const dragRef = useRef<DragState<T> | null>(null);
  const pending = useRef<{
    item: T;
    startX: number;
    startY: number;
    pointerType: string;
    timer: number | null;
  } | null>(null);
  const suppressClick = useRef(false);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const dateAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return el?.closest<HTMLElement>('[data-drop-date]')?.dataset.dropDate ?? null;
  };

  const begin = useCallback((item: T, x: number, y: number) => {
    const state = { item, x, y, overDate: dateAt(x, y) };
    dragRef.current = state;
    setDrag(state);
    if (navigator.vibrate) navigator.vibrate(15);
  }, []);

  const clearPending = () => {
    if (pending.current?.timer) window.clearTimeout(pending.current.timer);
    pending.current = null;
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = pending.current;
      if (dragRef.current) {
        const next = { ...dragRef.current, x: e.clientX, y: e.clientY, overDate: dateAt(e.clientX, e.clientY) };
        dragRef.current = next;
        setDrag(next);
        return;
      }
      if (!p) return;
      const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
      if (p.pointerType === 'touch') {
        if (dist > TOUCH_CANCEL_PX) clearPending(); // to było przewijanie
      } else if (dist > MOUSE_THRESHOLD) {
        const item = p.item;
        clearPending();
        begin(item, e.clientX, e.clientY);
      }
    };

    const onUp = () => {
      clearPending();
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      setDrag(null);
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
      if (d.overDate) onDropRef.current(d.item, d.overDate);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current) {
        dragRef.current = null;
        setDrag(null);
      }
    };

    // Podczas przeciągania palcem blokujemy przewijanie strony
    const onTouchMove = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('touchmove', onTouchMove);
    };
  }, [begin]);

  /** Podepnij pod onPointerDown kafelka, który można przeciągać. */
  const handlePointerDown = useCallback(
    (item: T) => (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      clearPending();
      const x = e.clientX;
      const y = e.clientY;
      pending.current = {
        item,
        startX: x,
        startY: y,
        pointerType: e.pointerType,
        timer:
          e.pointerType === 'touch'
            ? window.setTimeout(() => {
                pending.current = null;
                begin(item, x, y);
              }, TOUCH_HOLD_MS)
            : null,
      };
    },
    [begin]
  );

  /** true tuż po upuszczeniu — kliknięcie kończące przeciąganie nie otwiera szczegółów. */
  const shouldSuppressClick = () => suppressClick.current;

  return { drag, handlePointerDown, shouldSuppressClick };
}
