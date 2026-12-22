import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { Avatar, Icon } from '../components/Icon';
import { Button, formatTime } from '../components/ui';
import { WordCard } from '../components/WordCard';
import { ACHIEVEMENTS } from '../storage/stats';
import { AchievementToast } from './GameScreen';

const REASONS: Record<string, string> = {
  out: 'A player used all the letters.',
  zero: 'Too many turns with no points.',
  score: 'A player reached the goal score.',
  turns: 'All turns are done.',
  time: "Time's up!",
  quit: 'The game was ended.',
};

export function GameOver() {
  const game = useGame((s) => s.game)!;
  const info = useGame((s) => s.overInfo);
  const last = useGame((s) => s.lastSetup);
  const startGame = useGame((s) => s.startGame);
  const go = useGame((s) => s.go);
  const setSetupMode = useGame((s) => s.setSetupMode);
  const saveWords = useGame((s) => s.saveWordsToBook);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(false);
  const r = game.result!;
  const tie = r.winners.length > 1;
  const winner = game.players[r.winners[0]];

  const stats = useMemo(() => {
    const plays = game.history.filter((h) => h.type === 'play');
    const words = plays.flatMap((h) => h.words.map((w) => ({ ...w, player: h.player })));
    const longest = words.reduce((a, w) => (w.word.length > a.length ? w.word : a), '');
    const best = words.reduce<{ word: string; score: number; player: number } | null>((a, w) => (!a || w.score > a.score ? w : a), null);
    const bestTurn = plays.reduce<(typeof plays)[number] | null>((a, h) => (!a || h.score > a.score ? h : a), null);
    return { words, longest, best, bestTurn };
  }, [game]);

  const allWords = [...new Set(stats.words.map((w) => w.word))];
  const humanWords = [...new Set(stats.words.filter((w) => game.players[w.player].kind === 'human').map((w) => w.word))];

  return (
    <div className="page over">
      <div className="over-hero">
        <Icon name="trophy" size={56} className="trophy" />
        {tie ? (
          <h1>It's a tie!</h1>
        ) : (
          <>
            <h1>{winner.kind === 'human' && game.mode === 'computer' ? 'You win!' : `${winner.name} wins!`}</h1>
          </>
        )}
        <p className="muted">{REASONS[r.reason]}</p>
      </div>
      <div className="over-players">
        {game.players.map((p, i) => (
          <div key={i} className={`over-player ${r.winners.includes(i) ? 'winner' : ''}`}>
            <Avatar icon={p.icon} color={p.color} size={56} />
            <h2>{p.name}</h2>
            <div className="final-score">{p.score}</div>
            <dl>
              <dt>Points from Words</dt>
              <dd>{p.wordPoints}</dd>
              <dt>Bonus Points</dt>
              <dd>{p.bonusPoints}</dd>
              <dt>Points from Letters Left</dt>
              <dd>{p.lettersLeftPoints > 0 ? '+' : ''}{p.lettersLeftPoints}</dd>
              {p.hintPointsLost > 0 && (
                <>
                  <dt>Points for Hints</dt>
                  <dd>−{p.hintPointsLost}</dd>
                </>
              )}
            </dl>
          </div>
        ))}
      </div>
      <div className="over-stats">
        <div>
          <small>Total Words</small>
          <b>{stats.words.length}</b>
        </div>
        <div>
          <small>Longest Word</small>
          <b>{stats.longest || '—'}</b>
        </div>
        <div>
          <small>Best Word</small>
          <b>{stats.best ? `${stats.best.word} (${stats.best.score})` : '—'}</b>
        </div>
        <div>
          <small>Best Turn</small>
          <b>{stats.bestTurn ? `${stats.bestTurn.score} points` : '—'}</b>
        </div>
        <div>
          <small>Game Time</small>
          <b>{formatTime(game.elapsed)}</b>
        </div>
        <div>
          <small>Words Learned</small>
          <b>{info?.newWords.length ?? 0}</b>
        </div>
      </div>
      {info && info.achievements.length > 0 && (
        <div className="over-awards">
          {info.achievements.map((id) => {
            const a = ACHIEVEMENTS.find((x) => x.id === id)!;
            return (
              <span key={id} className="award">
                <Icon name="trophy" size={16} /> {a.name}
              </span>
            );
          })}
        </div>
      )}
      <div className="over-actions">
        <Button kind="primary" icon="play" onClick={() => last && startGame(last)} disabled={!last}>
          Play Again
        </Button>
        <Button
          icon="gear"
          onClick={() => {
            setSetupMode(game.mode);
            go('setup');
          }}
        >
          Change Settings
        </Button>
        <Button icon="list" onClick={() => setReview(!review)}>
          Review Words
        </Button>
        <Button
          icon="book"
          disabled={saved || !humanWords.length}
          onClick={() => {
            saveWords(humanWords);
            setSaved(true);
          }}
        >
          {saved ? 'Saved!' : 'Save to Word Book'}
        </Button>
        <Button kind="ghost" icon="back" onClick={() => go('menu')}>
          Main Menu
        </Button>
      </div>
      <section className="card-section">
        <h2>Words in This Game</h2>
        <ul className="over-words">
          {stats.words.map((w, i) => (
            <li key={i}>
              <span className="dot" style={{ background: game.players[w.player].color }} />
              <b>{w.word}</b>
              <span>{w.score}</span>
              {info?.newWords.includes(w.word) && <em className="new-chip">New</em>}
            </li>
          ))}
          {!stats.words.length && <li className="muted">No words were played.</li>}
        </ul>
      </section>
      {review && (
        <section className="card-section review">
          <h2>Review Words</h2>
          <div className="review-grid">
            {allWords.map((w) => (
              <WordCard key={w} word={w} onSave />
            ))}
          </div>
        </section>
      )}
      <AchievementToast />
    </div>
  );
}
