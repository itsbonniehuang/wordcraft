import type { Tile } from '../game/types';
import { TileView } from './Tile';
import { startTileDrag, useDrag, type DropTarget } from './drag';

export interface RackProps {
  tiles: Tile[]; // in display order, not including tiles on the board
  selected: number | null;
  disabled?: boolean;
  chosen?: Set<number>; // exchange selection
  onTileClick: (id: number) => void;
  onDrop: (id: number, t: DropTarget) => void;
  slots?: number;
  shuffleKey?: number;
}

export function Rack({ tiles, selected, disabled, chosen, onTileClick, onDrop, slots = 7, shuffleKey }: RackProps) {
  const dragId = useDrag((s) => (s.active ? s.tileId : null));
  const overRack = useDrag((s) => s.active && s.overRack);
  return (
    <div className={`rack ${overRack ? 'drop-over' : ''} ${disabled ? 'disabled' : ''}`} data-rack-drop="" role="list" aria-label="Your letters">
      {tiles.map((t, i) => (
        <span
          key={t.id + ':' + (shuffleKey ?? 0)}
          role="listitem"
          className={`rack-slot ${dragId === t.id ? 'dragging' : ''}`}
          data-rack-tile={t.id}
          style={{ animationDelay: `${i * 40}ms` }}
          onPointerDown={(e) => {
            if (disabled) return;
            startTileDrag(e, t, { onDrop: (d) => onDrop(t.id, d), onClick: () => onTileClick(t.id) });
          }}
          tabIndex={disabled ? -1 : 0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onTileClick(t.id);
            }
          }}
        >
          <TileView letter={t.letter} points={t.points} blank={t.blank} selected={selected === t.id || chosen?.has(t.id)} />
        </span>
      ))}
      {Array.from({ length: Math.max(0, slots - tiles.length) }, (_, i) => (
        <span key={'e' + i} className="rack-slot empty" aria-hidden />
      ))}
    </div>
  );
}

export function DragGhost() {
  const d = useDrag();
  if (!d.active) return null;
  return (
    <div className="drag-ghost" style={{ left: d.x, top: d.y }}>
      <TileView letter={d.letter} points={d.points} blank={d.blank} />
    </div>
  );
}
