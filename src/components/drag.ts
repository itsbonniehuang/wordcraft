// Pointer-based drag and drop for tiles. Works with mouse, pen and touch.
import { create } from 'zustand';

export interface DropTarget {
  cell?: number;
  rackBefore?: number | null; // tile id to drop before; null = end of rack
}

interface DragState {
  active: boolean;
  tileId: number | null;
  letter: string;
  points: number;
  blank: boolean;
  x: number;
  y: number;
  overCell: number | null;
  overRack: boolean;
}

export const useDrag = create<DragState>(() => ({
  active: false,
  tileId: null,
  letter: '',
  points: 0,
  blank: false,
  x: 0,
  y: 0,
  overCell: null,
  overRack: false,
}));

function targetAt(x: number, y: number): DropTarget | null {
  const els = document.elementsFromPoint(x, y) as HTMLElement[];
  for (const el of els) {
    if (el.dataset?.cell != null) return { cell: Number(el.dataset.cell) };
    if (el.dataset?.rackTile != null) {
      const r = el.getBoundingClientRect();
      const id = Number(el.dataset.rackTile);
      if (x < r.left + r.width / 2) return { rackBefore: id };
      const next = el.nextElementSibling as HTMLElement | null;
      return { rackBefore: next?.dataset?.rackTile != null ? Number(next.dataset.rackTile) : null };
    }
    if (el.dataset?.rackDrop != null) return { rackBefore: null };
  }
  return null;
}

export function startTileDrag(
  e: React.PointerEvent,
  tile: { id: number; letter: string; points: number; blank: boolean },
  handlers: { onDrop: (t: DropTarget) => void; onClick: () => void },
) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const sx = e.clientX;
  const sy = e.clientY;
  let dragging = false;
  const move = (ev: PointerEvent) => {
    if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
      dragging = true;
      useDrag.setState({ active: true, tileId: tile.id, letter: tile.letter, points: tile.points, blank: tile.blank });
    }
    if (dragging) {
      ev.preventDefault();
      const t = targetAt(ev.clientX, ev.clientY);
      useDrag.setState({ x: ev.clientX, y: ev.clientY, overCell: t?.cell ?? null, overRack: t?.rackBefore !== undefined });
    }
  };
  const up = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    if (dragging) {
      const t = targetAt(ev.clientX, ev.clientY);
      useDrag.setState({ active: false, tileId: null, overCell: null, overRack: false });
      if (t) handlers.onDrop(t);
    } else handlers.onClick();
  };
  const cancel = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    useDrag.setState({ active: false, tileId: null, overCell: null, overRack: false });
  };
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
}
