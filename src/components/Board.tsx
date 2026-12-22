import { memo } from 'react';
import type { BoardTile, GameConfig, Placement, SquareType, Tile } from '../game/types';
import { SQUARE_INFO, centerIndex, squareText } from '../game/board/layouts';
import { TileView } from './Tile';
import { Icon } from './Icon';
import { useDrag, startTileDrag, type DropTarget } from './drag';

export interface BoardProps {
  size: number;
  layout: SquareType[];
  board: (BoardTile | null)[];
  multipliers: GameConfig['multipliers'];
  pending?: Placement[];
  tilesById?: Map<number, Tile>;
  ghost?: { index: number; letter: string; blank: boolean; points: number }[];
  flashCells?: number[];
  flashKey?: number;
  invalidCells?: number[];
  hintCells?: number[];
  possible?: number[];
  lastCells?: number[];
  cursor?: { index: number; dir: 'H' | 'V' } | null;
  showNames?: boolean;
  showCoords?: boolean;
  canDrop?: boolean;
  selected?: number | null;
  onCellClick?: (index: number) => void;
  onPendingDrop?: (tileId: number, t: DropTarget) => void;
  onPendingClick?: (tileId: number) => void;
  className?: string;
  floatAt?: { index: number; text: string; key: number; big?: boolean } | null;
}

const COLS = 'ABCDEFGHIJKLMNOPQRS';

function SquareLabel({ t, names, mult }: { t: SquareType; names: boolean; mult: GameConfig['multipliers'] }) {
  if (t === 'N') return null;
  if (!names) return <span className="sq-abbr">{SQUARE_INFO[t].short}</span>;
  const n = mult[t];
  return (
    <span className="sq-name">
      <b>{n}×</b>
      <span>{t === 'DL' || t === 'TL' ? 'LETTER' : 'WORD'}</span>
    </span>
  );
}

export const Board = memo(function Board(p: BoardProps) {
  const { size, layout, board } = p;
  const overCell = useDrag((s) => (s.active ? s.overCell : null));
  const dragging = useDrag((s) => s.active);
  const pendingAt = new Map((p.pending ?? []).map((x) => [x.index, x]));
  const ghostAt = new Map((p.ghost ?? []).map((g) => [g.index, g]));
  const flash = new Set(p.flashCells ?? []);
  const invalid = new Set(p.invalidCells ?? []);
  const hint = new Set(p.hintCells ?? []);
  const possible = new Set(p.possible ?? []);
  const last = new Set(p.lastCells ?? []);
  const center = centerIndex(size);
  const cells = [];
  for (let i = 0; i < size * size; i++) {
    const t = layout[i];
    const b = board[i];
    const pend = pendingAt.get(i);
    const gh = ghostAt.get(i);
    const tip = t !== 'N' ? `${SQUARE_INFO[t].name}${i === center ? ' (Star)' : ''}` : i === center ? 'Star' : '';
    const tipText = t !== 'N' ? squareText(t, p.multipliers) : i === center ? 'Your first word must touch the star.' : '';
    const classes = [
      'sq',
      `sq-${t}`,
      i === center ? 'sq-center' : '',
      overCell === i && !b && !pend ? 'drop-over' : '',
      dragging && !b && !pend && p.canDrop ? 'drop-ok' : '',
      invalid.has(i) ? 'invalid' : '',
      hint.has(i) ? 'hint' : '',
      possible.has(i) && !b && !pend ? 'possible' : '',
      p.cursor?.index === i ? `cursor cursor-${p.cursor.dir}` : '',
      p.selected != null && !b && !pend && p.canDrop ? 'can-place' : '',
    ]
      .filter(Boolean)
      .join(' ');
    let content = null;
    if (b) {
      content = (
        <TileView
          letter={b.letter}
          points={b.tile.blank ? 0 : b.tile.points}
          blank={b.tile.blank}
          className={`on-board ${flash.has(i) ? 'just-played' : ''} ${last.has(i) ? 'last-move' : ''}`}
          style={flash.has(i) ? { animationDelay: `${[...flash].indexOf(i) * 60}ms` } : undefined}
        />
      );
    } else if (pend) {
      const tile = p.tilesById?.get(pend.tileId);
      content = (
        <span
          className="pending-wrap"
          onPointerDown={(e) => {
            if (!tile) return;
            e.stopPropagation();
            startTileDrag(e, { id: tile.id, letter: pend.letter, points: tile.blank ? 0 : tile.points, blank: tile.blank }, {
              onDrop: (t) => p.onPendingDrop?.(tile.id, t),
              onClick: () => p.onPendingClick?.(tile.id),
            });
          }}
        >
          <TileView letter={pend.letter} points={tile?.blank ? 0 : (tile?.points ?? 0)} blank={tile?.blank} pending selected={p.selected === pend.tileId} className="on-board" />
        </span>
      );
    } else if (gh) {
      content = <TileView letter={gh.letter} points={gh.points} blank={gh.blank} className="on-board ghost" />;
    }
    cells.push(
      <div
        key={i}
        className={classes}
        data-cell={i}
        data-tip={tip || undefined}
        data-tip-text={tipText || undefined}
        role="gridcell"
        aria-label={`Row ${Math.floor(i / size) + 1}, column ${COLS[i % size]}${tip ? ', ' + tip : ''}${b ? ', letter ' + b.letter : pend ? ', your letter ' + pend.letter : ''}`}
        onClick={() => p.onCellClick?.(i)}
      >
        {!content && (i === center ? <span className="sq-star"><Icon name="star" size={18} /></span> : <SquareLabel t={t} names={!!p.showNames} mult={p.multipliers} />)}
        {content}
        {p.floatAt && p.floatAt.index === i && (
          <span key={p.floatAt.key} className={`score-float ${p.floatAt.big ? 'big' : ''}`} aria-live="polite">
            {p.floatAt.text}
          </span>
        )}
      </div>,
    );
  }
  return (
    <div className={`board-frame ${p.showCoords ? 'with-coords' : ''} ${p.className ?? ''}`} style={{ ['--n' as string]: size }}>
      {p.showCoords && (
        <>
          <div className="coords coords-top">{Array.from({ length: size }, (_, i) => <span key={i}>{COLS[i]}</span>)}</div>
          <div className="coords coords-left">{Array.from({ length: size }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
        </>
      )}
      <div className="board" role="grid" aria-label="Game board">
        {cells}
      </div>
    </div>
  );
});
