import type { CSSProperties } from 'react';

export interface TileViewProps {
  letter: string;
  points: number;
  blank?: boolean;
  className?: string;
  style?: CSSProperties;
  selected?: boolean;
  pending?: boolean;
  dim?: boolean;
  label?: string;
}

/** A letter tile with the points in the bottom right corner. */
export function TileView({ letter, points, blank, className = '', style, selected, pending, dim, label }: TileViewProps) {
  const shown = letter === '?' ? '' : letter;
  return (
    <span
      className={`tile ${blank ? 'blank' : ''} ${selected ? 'selected' : ''} ${pending ? 'pending' : ''} ${dim ? 'dim' : ''} ${className}`}
      style={style}
      aria-label={label ?? (blank ? `Blank${shown ? ' as ' + shown : ''}, 0 points` : `${shown}, ${points} points`)}
    >
      <span className="tile-letter">{shown}</span>
      {!blank && <span className="tile-points">{points}</span>}
      {blank && <span className="tile-blank-mark" aria-hidden />}
    </span>
  );
}
