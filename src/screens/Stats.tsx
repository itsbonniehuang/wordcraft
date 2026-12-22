import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { ScreenHeader, Segmented, Select, formatTime } from '../components/ui';
import { ACHIEVEMENTS, emptyBlock, getProfiles, getUnlocked, mergeBlocks, type StatBlock } from '../storage/stats';
import { Icon } from '../components/Icon';

export function Stats() {
  const go = useGame((s) => s.go);
  const profiles = useMemo(() => getProfiles(), []);
  const unlocked = useMemo(() => getUnlocked(), []);
  const names = Object.keys(profiles);
  const [who, setWho] = useState<string>('__all');
  const [kind, setKind] = useState<'all' | 'classic' | 'custom'>('all');
  const pick = (p: (typeof profiles)[string]) => (kind === 'classic' ? p.classic : kind === 'custom' ? p.custom : mergeBlocks(p.classic, p.custom));
  const block: StatBlock =
    who === '__all' ? Object.values(profiles).map(pick).reduce(mergeBlocks, emptyBlock()) : profiles[who] ? pick(profiles[who]) : emptyBlock();
  const avg = block.played ? Math.round(block.totalScore / block.played) : 0;
  const rows: [string, string | number][] = [
    ['Games Played', block.played],
    ['Games Won', block.won],
    ['Games Lost', block.lost],
    ['Ties', block.ties],
    ['Best Score', block.bestScore],
    ['Average Score', avg],
    ['Best Word', block.bestWord ? `${block.bestWord.word} (${block.bestWord.score})` : '—'],
    ['Longest Word', block.longestWord || '—'],
    ['Total Words Played', block.totalWords],
    ['Different Words Played', block.differentWords.length],
    ['New Words Learned', block.newWords],
    ['Bingo Count', block.bingos],
    ['Total Play Time', formatTime(block.playTime)],
  ];
  return (
    <div className="page">
      <ScreenHeader title="My Stats" onBack={() => go('menu')} />
      <div className="toolbar">
        <Select label="Player" value={who} options={[{ value: '__all', label: 'All players' }, ...names.map((n) => ({ value: n, label: n }))]} onChange={setWho} />
        <Segmented
          value={kind}
          options={[
            { value: 'all', label: 'All Games' },
            { value: 'classic', label: 'Classic Rules' },
            { value: 'custom', label: 'Other Rules' },
          ]}
          onChange={setKind}
        />
      </div>
      <div className="setup-grid">
        <section className="card-section">
          <h2>Stats</h2>
          {!names.length && <p className="muted">Finish a game to see your stats.</p>}
          <dl className="stat-grid">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3 className="sub">Wins by Difficulty</h3>
          <dl className="stat-grid four">
            {[
              ['easy', 'Buddy (Easy)'],
              ['normal', 'Sunny (Normal)'],
              ['hard', 'Clever (Hard)'],
              ['expert', 'Ace (Expert)'],
            ].map(([d, n]) => (
              <div key={d}>
                <dt>{n}</dt>
                <dd>{block.winsByDifficulty[d] ?? 0}</dd>
              </div>
            ))}
          </dl>
          <p className="note">Classic Rules counts only games with the Classic rules (not changed). Other rules are counted apart.</p>
        </section>
        <section className="card-section">
          <h2>Awards</h2>
          <ul className="awards">
            {ACHIEVEMENTS.map((a) => (
              <li key={a.id} className={unlocked[a.id] ? 'got' : ''}>
                <Icon name="trophy" size={26} />
                <div>
                  <b>{a.name}</b>
                  <small>
                    {a.text}
                    {a.classicOnly ? ' (Classic rules)' : ''}
                  </small>
                </div>
                <span>{unlocked[a.id] ? new Date(unlocked[a.id]).toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'Locked'}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
