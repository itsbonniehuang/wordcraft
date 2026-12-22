import { useState } from 'react';
import { useGame } from '../state/store';
import { Modal, Button } from '../components/ui';
import { TileView } from '../components/Tile';
import { presetConfig, rulesName, effectiveMinLength, totalTiles } from '../game/config';
import type { GameConfig, SquareType } from '../game/types';
import { SQUARE_INFO } from '../game/board/layouts';
import { WORD_LEVEL_INFO } from '../dictionary/dictionary';
import { getCustomList } from '../learning/customLists';
import { timeLabel } from './RulesEditor';
import { getDictionary } from '../dictionary/service';

const TABS: [string, string][] = [
  ['start', 'Getting Started'],
  ['words', 'Making Words'],
  ['points', 'Getting Points'],
  ['squares', 'Special Squares'],
  ['turn', 'Your Turn'],
  ['end', 'Ending the Game'],
  ['rules', 'Game Rules'],
  ['list', 'Word List'],
];

export function HowToPlay() {
  const open = useGame((s) => s.rulesOpen);
  const tab = useGame((s) => s.rulesTab);
  const close = useGame((s) => s.closeRules);
  const screen = useGame((s) => s.screen);
  const game = useGame((s) => s.game);
  const go = useGame((s) => s.go);
  if (!open) return null;
  const inGame = (screen === 'game' || screen === 'over') && game;
  const cfg: GameConfig = inGame ? game!.config : presetConfig('classic');
  const setTab = (t: string) => useGame.setState({ rulesTab: t });
  return (
    <Modal title="How to Play" onClose={close} wide className="howto">
      <div className="howto-layout">
        <nav className="howto-tabs" role="tablist" aria-label="Rules">
          {TABS.map(([id, name]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {name}
            </button>
          ))}
        </nav>
        <div className="howto-body" role="tabpanel">
          {inGame && <p className="note">These rules are for the game you are playing now: <b>{rulesName(cfg)}</b>. Your game is safe. Close this window to keep playing.</p>}
          {tab === 'start' && (
            <>
              <h3>Getting Started</h3>
              <ul className="big-list">
                <li>Make English words with your letters.</li>
                <li>Each letter has points.</li>
                <li>Get more points than the other player to win.</li>
              </ul>
              <div className="demo-row">
                <TileView letter="C" points={cfg.letterPoints.C} />
                <TileView letter="A" points={cfg.letterPoints.A} />
                <TileView letter="T" points={cfg.letterPoints.T} />
                <span className="demo-eq">
                  = {cfg.letterPoints.C + cfg.letterPoints.A + cfg.letterPoints.T} points
                </span>
              </div>
              <p>You have {cfg.rackSize} letters. After your turn, you get new letters from the bag.</p>
              {!inGame && (
                <Button
                  kind="primary"
                  icon="play"
                  onClick={() => {
                    close();
                    go('tutorial');
                  }}
                >
                  Start the Tutorial
                </Button>
              )}
            </>
          )}
          {tab === 'words' && (
            <>
              <h3>Making Words</h3>
              <ul className="big-list">
                <li>Put your first word on the star.</li>
                <li>Make words from left to right or top to bottom.</li>
                <li>Connect your new word to a word on the board.</li>
                <li>All new words must be real words.</li>
              </ul>
              <p>Put all your letters in one line. Don't leave spaces. You can use letters that are already on the board. You can add letters to the front or the end of a word, like CAT → CATS.</p>
              <p>Words need at least {effectiveMinLength(cfg)} letters. Names of people and places, short forms and words with - or ' are not OK.</p>
            </>
          )}
          {tab === 'points' && (
            <>
              <h3>Getting Points</h3>
              <ul className="big-list">
                <li>Each letter gives you points.</li>
                <li>Special squares help you get more points.</li>
                {cfg.bingoEnabled && (
                  <li>
                    Use {cfg.bingoLetters === 7 ? 'all seven' : cfg.bingoLetters} letters to get {cfg.bingoPoints} extra points.
                  </li>
                )}
              </ul>
              <p>If you make two words at the same time, you get points for both words.</p>
              <p>A blank letter can be any letter, but it is always 0 points.</p>
              {cfg.longWordBonus.enabled && (
                <p>
                  Long words get extra points:{' '}
                  {Object.entries(cfg.longWordBonus.table)
                    .filter(([, v]) => v)
                    .map(([k, v]) => `${k} letters +${v}`)
                    .join(', ')}
                  .
                </p>
              )}
              {cfg.hintPenalty > 0 && <p>Each hint costs {cfg.hintPenalty} points.</p>}
            </>
          )}
          {tab === 'squares' && <SquaresDemo cfg={cfg} />}
          {tab === 'turn' && (
            <>
              <h3>Your Turn</h3>
              <ul className="big-list">
                <li>You can play a word, change letters, or skip your turn.</li>
                <li>You can move your letters before you play your word.</li>
              </ul>
              <dl className="defs">
                <dt>Play Word</dt>
                <dd>Play the letters on the board. If the word is not OK, you can try again.</dd>
                <dt>Shuffle</dt>
                <dd>Mix your letters. It does not use your turn.</dd>
                <dt>Recall</dt>
                <dd>Take your letters back from the board.</dd>
                <dt>Undo</dt>
                <dd>Go back one step.</dd>
                <dt>Change</dt>
                <dd>Change some letters for new ones. You get no points this turn. The bag needs at least {cfg.exchangeMinBag} letters.</dd>
                <dt>Skip</dt>
                <dd>Skip your turn. You get no points.</dd>
                {cfg.hintMode !== 'none' && (
                  <>
                    <dt>Hint</dt>
                    <dd>Get help, step by step: a letter, the word length{cfg.hintAllowMeaning ? ', the meaning' : ''}, where to play{cfg.hintAllowShowWord ? ', and the word' : ''}.</dd>
                  </>
                )}
              </dl>
              <p>
                Move letters: drag them, or click a letter and then click a square. Keyboard: click a square or use the arrow keys, type letters, press Space to change direction and Enter to play.
              </p>
            </>
          )}
          {tab === 'end' && <Ending cfg={cfg} />}
          {tab === 'rules' && <RulesSummary cfg={cfg} />}
          {tab === 'list' && <WordListInfo cfg={cfg} />}
        </div>
      </div>
    </Modal>
  );
}

function SquaresDemo({ cfg }: { cfg: GameConfig }) {
  const [sq, setSq] = useState<SquareType>('DL');
  const m = cfg.multipliers;
  const c = cfg.letterPoints.C;
  const a = cfg.letterPoints.A;
  const t = cfg.letterPoints.T;
  const letterMult = sq === 'DL' ? m.DL : sq === 'TL' ? m.TL : 1;
  const wordMult = sq === 'DW' ? m.DW : sq === 'TW' ? m.TW : 1;
  const sum = c * letterMult + a + t;
  return (
    <>
      <h3>Special Squares</h3>
      <p>Choose a square. See what happens when C is on it.</p>
      <div className="sq-choose">
        {(['DL', 'TL', 'DW', 'TW'] as SquareType[]).map((x) => (
          <button key={x} className={`sq sq-${x} demo-sq ${sq === x ? 'on' : ''}`} onClick={() => setSq(x)}>
            <span className="sq-abbr">{x}</span>
          </button>
        ))}
      </div>
      <div className="demo-board" key={sq}>
        <div className={`sq sq-${sq} demo-cell glow`}>
          <TileView letter="C" points={c} className="drop-in" />
        </div>
        <div className="sq sq-N demo-cell">
          <TileView letter="A" points={a} className="drop-in d2" />
        </div>
        <div className="sq sq-N demo-cell">
          <TileView letter="T" points={t} className="drop-in d3" />
        </div>
      </div>
      <p className="demo-math">
        <b>{SQUARE_INFO[sq].name}:</b> {SQUARE_INFO[sq].text}
        <br />
        {letterMult > 1 ? `C = ${c} × ${letterMult} = ${c * letterMult}. ` : ''}
        {`CAT = ${sum}`}
        {wordMult > 1 ? ` × ${wordMult} = ${sum * wordMult}` : ''} points
      </p>
      <p className="note">Bonus squares work only on the turn you cover them. The star in the middle is a {SQUARE_INFO[cfg.centerBonus].name === 'Normal' ? 'normal square' : SQUARE_INFO[cfg.centerBonus].name} in this game. Two word squares in one word multiply: Double + Double = ×{m.DW * m.DW}, Double + Triple = ×{m.DW * m.TW}.</p>
    </>
  );
}

function Ending({ cfg }: { cfg: GameConfig }) {
  return (
    <>
      <h3>Ending the Game</h3>
      <p>The game ends when one of these happens:</p>
      <ul className="big-list">
        <li>The bag is empty and one player uses all their letters.</li>
        <li>{cfg.classicEnding ? cfg.zeroTurnLimit : cfg.zeroTurnLimit * 2} turns in a row get no points (skip, change, or 0 points).</li>
        {cfg.goalScore > 0 && <li>A player gets {cfg.goalScore} points.</li>}
        {cfg.goalTurns > 0 && <li>Each player has played {cfg.goalTurns} turns.</li>}
        {cfg.gameTime > 0 && <li>The game time ({timeLabel(cfg.gameTime)}) is over.</li>}
      </ul>
      {cfg.lettersLeftPenalty ? (
        <p>At the end, you lose the points of the letters you still have. If you used all your letters, you get the other player's letter points.</p>
      ) : (
        <p>In this game, letters left at the end don't change your score.</p>
      )}
      <p>The player with the most points wins. If the points are the same, it's a tie!</p>
    </>
  );
}

function RulesSummary({ cfg }: { cfg: GameConfig }) {
  const list = getCustomList(cfg.customListId);
  const rows: [string, string][] = [
    ['Rules', rulesName(cfg)],
    ['Word Level', cfg.wordLevel === 'custom' ? `Custom: ${list?.name ?? 'word list'}` : `${WORD_LEVEL_INFO[cfg.wordLevel].name} — ${WORD_LEVEL_INFO[cfg.wordLevel].text}`],
    ['Board Size', `${cfg.boardSize} × ${cfg.boardSize}${cfg.bonusStyle !== 'standard' ? ` (${cfg.bonusStyle} bonus squares)` : ''}`],
    ['Letters', `${cfg.rackSize} per player, ${totalTiles(cfg)} in the bag, ${cfg.blanks} blank`],
    ['Time Limit', cfg.turnTime ? `${timeLabel(cfg.turnTime)} per turn` : 'No time limit'],
    ['Game Time', cfg.gameTime ? timeLabel(cfg.gameTime) : 'No limit'],
    ['Hints', cfg.hintMode === 'none' ? 'No hints' : cfg.hintMode === 'unlimited' ? 'Unlimited' : cfg.hintMode === 'perTurn' ? '1 per turn' : `${cfg.hintLimit} per game`],
    ['Bonus Points', cfg.bingoEnabled ? `Bingo +${cfg.bingoPoints} for ${cfg.bingoLetters} letters` : 'No Bingo bonus'],
    ['Square Points', `DL ×${cfg.multipliers.DL}, TL ×${cfg.multipliers.TL}, DW ×${cfg.multipliers.DW}, TW ×${cfg.multipliers.TW}`],
    ['Game Goal', [cfg.classicEnding ? 'Classic ending' : '', cfg.goalScore ? `first to ${cfg.goalScore} points` : '', cfg.goalTurns ? `${cfg.goalTurns} turns each` : ''].filter(Boolean).join(', ') || 'Classic ending'],
    ['Word Forms', [cfg.allowPlural ? 'plurals' : 'no plurals', cfg.allowVerbForms ? 'verb forms' : 'no verb forms', cfg.allowPast ? 'past tense' : 'no past tense', cfg.allowShortWords ? '2-letter words OK' : 'no 2-letter words'].join(', ')],
  ];
  return (
    <>
      <h3>Game Rules</h3>
      <table className="rules-table">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th>{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function WordListInfo({ cfg }: { cfg: GameConfig }) {
  const d = getDictionary();
  const list = getCustomList(cfg.customListId);
  return (
    <>
      <h3>Word List</h3>
      <p>
        We check every word with a real word list (about {d ? Math.round(d.size / 1000) * 1000 : 100000} English words). It is based on SCOWL and WordNet. It is not an official tournament word list.
      </p>
      {cfg.wordLevel === 'custom' ? (
        <p>
          This game uses your word list <b>{list?.name ?? '(missing)'}</b>
          {cfg.customListMode === 'only' ? ': only words in this list are OK.' : cfg.customListMode === 'plusEasy' ? ' and easy words (A1–A2).' : cfg.customListMode === 'plusAll' ? ' and all words.' : '. Lesson words give extra points.'}
        </p>
      ) : (
        <p>
          Word level: <b>{WORD_LEVEL_INFO[cfg.wordLevel].name}</b> — {WORD_LEVEL_INFO[cfg.wordLevel].text}. Word levels are our best guess from how common a word is. They are not an official CEFR list.
        </p>
      )}
      {cfg.customListMode === 'bonus' && list && cfg.wordLevel !== 'custom' && <p>Words from "{list.name}" give +{cfg.targetWordBonus} points.</p>}
      <p>OK: normal words, plurals, verb forms, past tense and words like BIGGER or BIGGEST (if they are on in this game).</p>
      <p>Not OK: names of people or places, brand names, short forms, single letters, words with numbers, spaces, - or '.</p>
    </>
  );
}
