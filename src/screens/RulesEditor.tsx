import { useMemo, useState } from 'react';
import type { GameConfig, SquareType, WordLevel, PlayerSetup, Difficulty } from '../game/types';
import { LETTERS } from '../game/types';
import { applyBagStyle, applyPointStyle, effectiveCounts, totalTiles, validateConfig } from '../game/config';
import { buildLayout } from '../game/board/layouts';
import { Board } from '../components/Board';
import { Segmented, Select, Stepper, Toggle, Button } from '../components/ui';
import { useGame } from '../state/store';
import { WORD_LEVEL_INFO } from '../dictionary/dictionary';
import { countAllowed } from '../dictionary/service';
import { listBoards, readJSON, writeJSON } from '../storage/storage';
import { listCustomLists, smartBag, getCustomList } from '../learning/customLists';
import { THEMES } from '../settings/settings';
import { COMPUTERS, PERSONALITIES } from '../game/ai/personality';
import { PLAYER_ICONS, Icon } from '../components/Icon';

export const TURN_TIMES = [0, 30, 60, 90, 120, 180];
export const GAME_TIMES = [0, 600, 900, 1200, 1800];
export const GOAL_SCORES = [0, 50, 100, 200, 300];
export const GOAL_TURNS = [0, 5, 10, 15];

export function timeLabel(s: number) {
  if (!s) return 'No Time Limit';
  if (s < 60) return `${s} Seconds`;
  if (s % 60 === 0) return `${s / 60} Minute${s === 60 ? '' : 's'}`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function hintModeValue(cfg: GameConfig): string {
  if (cfg.hintMode === 'none') return 'none';
  if (cfg.hintMode === 'unlimited') return 'unlimited';
  if (cfg.hintMode === 'perTurn') return 'perTurn';
  if (cfg.hintLimit === 3) return 'game3';
  if (cfg.hintLimit === 5) return 'game5';
  return 'custom';
}

export const LEVEL_OPTIONS: { value: WordLevel; label: string }[] = (Object.keys(WORD_LEVEL_INFO) as WordLevel[]).map((k) => ({
  value: k,
  label: `${WORD_LEVEL_INFO[k].name} — ${WORD_LEVEL_INFO[k].text}`,
}));

const TABS = ['Board', 'Letters', 'Words', 'Score', 'Time', 'Goal', 'Hints', 'Computer'] as const;

export function RulesEditor({
  config,
  onChange,
  computer,
  onComputerChange,
  players = 2,
}: {
  config: GameConfig;
  onChange: (c: GameConfig) => void;
  computer?: PlayerSetup | null;
  onComputerChange?: (p: PlayerSetup) => void;
  players?: number;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Board');
  const settings = useGame((s) => s.settings);
  const updateSettings = useGame((s) => s.updateSettings);
  const set = (patch: Partial<GameConfig>) => onChange({ ...config, ...patch });
  const errors = validateConfig(config, players);
  const boards = useMemo(() => listBoards(), []);
  const lists = useMemo(() => listCustomLists(), []);
  const layout = useMemo(() => buildLayout(config), [config]);
  const allowedCount = useMemo(() => countAllowed(config), [config]);
  const tabs = TABS.filter((t) => t !== 'Computer' || computer);

  return (
    <div className="rules-editor">
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="tab-body">
        {tab === 'Board' && (
          <div className="two-col">
            <div className="fields">
              <Segmented
                label="Board Size"
                value={config.boardSize}
                options={[9, 11, 13, 15, 17, 19].map((n) => ({ value: n, label: `${n}×${n}` }))}
                onChange={(n) => {
                  const custom = config.bonusStyle === 'custom' && config.customLayout?.length !== n * n;
                  set({ boardSize: n, maxWordLength: Math.min(n, Math.max(config.maxWordLength, Math.min(n, 15))), ...(custom ? { bonusStyle: 'standard', customLayout: null } : {}) });
                }}
              />
              <Select
                label="Bonus Squares"
                value={config.bonusStyle === 'custom' ? 'custom:' + config.customLayoutName : config.bonusStyle}
                options={[
                  { value: 'standard', label: 'Standard' },
                  { value: 'more', label: 'More Bonus' },
                  { value: 'fewer', label: 'Fewer Bonus' },
                  { value: 'none', label: 'None' },
                  ...boards.map((b) => ({ value: 'custom:' + b.id, label: `Custom: ${b.name} (${b.size}×${b.size})` })),
                  ...(config.bonusStyle === 'custom' && !boards.some((b) => b.id === config.customLayoutName) ? [{ value: 'custom:' + config.customLayoutName, label: 'Custom board' }] : []),
                ]}
                onChange={(v) => {
                  if (v.startsWith('custom:')) {
                    const b = boards.find((x) => x.id === v.slice(7));
                    if (b) set({ bonusStyle: 'custom', customLayout: b.squares, customLayoutName: b.id, boardSize: b.size, centerBonus: b.center, maxWordLength: Math.min(b.size, config.maxWordLength) });
                  } else set({ bonusStyle: v as GameConfig['bonusStyle'], customLayout: null, customLayoutName: '' });
                }}
                hint={boards.length ? undefined : 'Make your own boards in the Board Editor.'}
              />
              <Select
                label="Center Star Bonus"
                value={config.centerBonus}
                options={[
                  { value: 'DW' as SquareType, label: 'On (Double Word)' },
                  { value: 'TW' as SquareType, label: 'Triple Word' },
                  { value: 'DL' as SquareType, label: 'Double Letter' },
                  { value: 'TL' as SquareType, label: 'Triple Letter' },
                  { value: 'N' as SquareType, label: 'Off' },
                ]}
                onChange={(v) => set({ centerBonus: v })}
              />
              <Toggle label="Show Square Names" value={settings.showSquareNames} onChange={(v) => updateSettings((s) => ({ ...s, showSquareNames: v }))} hint="Off shows short names like DL." />
              <Toggle label="Show Grid Coordinates" value={settings.showCoords} onChange={(v) => updateSettings((s) => ({ ...s, showCoords: v }))} />
              <Stepper label="Board Zoom" value={Math.round(settings.boardZoom * 100)} min={70} max={130} step={10} suffix="%" onChange={(v) => updateSettings((s) => ({ ...s, boardZoom: v / 100 }))} />
              <Select
                label="Board Theme"
                value={settings.boardTheme}
                options={[{ value: 'match', label: 'Same as game theme' }, ...THEMES.map((t) => ({ value: t.id, label: t.name }))]}
                onChange={(v) => updateSettings((s) => ({ ...s, boardTheme: v as typeof s.boardTheme }))}
              />
            </div>
            <div className="preview-board">
              <Board size={config.boardSize} layout={layout} board={new Array(config.boardSize ** 2).fill(null)} multipliers={config.multipliers} showNames={false} className="mini" />
              <small>{config.boardSize}×{config.boardSize} board</small>
            </div>
          </div>
        )}

        {tab === 'Letters' && <LetterSettings config={config} onChange={onChange} />}

        {tab === 'Words' && (
          <div className="fields">
            <Select label="Word Level" value={config.wordLevel} options={LEVEL_OPTIONS} onChange={(v) => set({ wordLevel: v, customListId: v === 'custom' ? config.customListId ?? lists[0]?.id ?? null : config.customListId })} hint={`About ${allowedCount.toLocaleString('en-US')} words can be used. Levels are our best guess, not an official list.`} />
            {(config.wordLevel === 'custom' || config.allowCustomWords || config.customListMode === 'bonus') && (
              <>
                <Select
                  label="Word List"
                  value={config.customListId ?? ''}
                  options={[{ value: '', label: lists.length ? 'Choose a list' : 'No lists yet' }, ...lists.map((l) => ({ value: l.id, label: `${l.name} (${l.words.length} words)` }))]}
                  onChange={(v) => set({ customListId: v || null })}
                />
                <Select
                  label="Word List Mode"
                  value={config.customListMode}
                  options={[
                    { value: 'only', label: 'Only My Words' },
                    { value: 'plusEasy', label: 'My Words + Easy Words' },
                    { value: 'plusAll', label: 'My Words + All Words' },
                    { value: 'bonus', label: 'Bonus Words (extra points)' },
                  ]}
                  onChange={(v) => set({ customListMode: v })}
                />
                {config.customListMode === 'bonus' && <Stepper label="Target Word Bonus" value={config.targetWordBonus} min={0} max={100} step={5} onChange={(v) => set({ targetWordBonus: v })} suffix="points" />}
              </>
            )}
            <Toggle label="Allow Plural Words" value={config.allowPlural} onChange={(v) => set({ allowPlural: v })} hint="Like CATS, BOXES, CHILDREN." />
            <Toggle label="Allow Verb Forms" value={config.allowVerbForms} onChange={(v) => set({ allowVerbForms: v })} hint="Like PLAYS, PLAYING." />
            <Toggle label="Allow Past Tense" value={config.allowPast} onChange={(v) => set({ allowPast: v })} hint="Like PLAYED, WENT." />
            <Toggle label="Allow Short Words" value={config.allowShortWords} onChange={(v) => set({ allowShortWords: v })} hint="Two-letter words like GO and AT." />
            <Toggle label="Allow Custom Words" value={config.allowCustomWords} onChange={(v) => set({ allowCustomWords: v, customListId: v ? config.customListId ?? lists[0]?.id ?? null : config.customListId })} hint="Words from your word list are OK too." />
            <Toggle label="Show Word Meanings" value={settings.learning.showMeanings} onChange={(v) => updateSettings((s) => ({ ...s, learning: { ...s.learning, showMeanings: v } }))} />
            <Toggle label="Show Example Sentences" value={settings.learning.showExamples} onChange={(v) => updateSettings((s) => ({ ...s, learning: { ...s.learning, showExamples: v } }))} />
            <Toggle label="Show Word Level" value={settings.learning.showLevel} onChange={(v) => updateSettings((s) => ({ ...s, learning: { ...s.learning, showLevel: v } }))} />
          </div>
        )}

        {tab === 'Score' && (
          <div className="fields">
            <Toggle label="Bingo Bonus" value={config.bingoEnabled} onChange={(v) => set({ bingoEnabled: v })} hint="Extra points for using all your letters." />
            {config.bingoEnabled && (
              <>
                <Stepper label="Bingo Bonus Points" value={config.bingoPoints} min={0} max={200} step={5} onChange={(v) => set({ bingoPoints: v })} />
                <Stepper label="Letters Needed for Bingo" value={config.bingoLetters} min={1} max={config.rackSize} onChange={(v) => set({ bingoLetters: v })} />
              </>
            )}
            <div className="mult-grid">
              {(['DL', 'TL', 'DW', 'TW'] as const).map((k) => (
                <Stepper key={k} label={{ DL: 'Double Letter', TL: 'Triple Letter', DW: 'Double Word', TW: 'Triple Word' }[k]} value={config.multipliers[k]} min={1} max={6} onChange={(v) => set({ multipliers: { ...config.multipliers, [k]: v } })} suffix="×" />
              ))}
            </div>
            <Stepper label="Points for Using Hints" value={config.hintPenalty} min={0} max={50} onChange={(v) => set({ hintPenalty: v })} hint="Points you lose for each hint." />
            <Toggle label="Points for Letters Left" value={config.lettersLeftPenalty} onChange={(v) => set({ lettersLeftPenalty: v })} hint="At the end, lose the points of your last letters." />
            <Toggle label="Extra Points for Long Words" value={config.longWordBonus.enabled} onChange={(v) => set({ longWordBonus: { ...config.longWordBonus, enabled: v } })} hint="Only the best matching bonus counts." />
            {config.longWordBonus.enabled && (
              <div className="mult-grid">
                {[5, 6, 7, 8].map((n) => (
                  <Stepper
                    key={n}
                    label={`${n}-letter word${n === 8 ? ' or more' : ''}`}
                    value={config.longWordBonus.table[n] ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => set({ longWordBonus: { ...config.longWordBonus, table: { ...config.longWordBonus.table, [n]: v } } })}
                    suffix="pts"
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'Time' && (
          <div className="fields">
            <Select
              label="Time per Turn"
              value={TURN_TIMES.includes(config.turnTime) ? config.turnTime : -1}
              options={[...TURN_TIMES.map((t) => ({ value: t, label: t ? `${timeLabel(t)} per Turn` : 'No Time Limit' })), { value: -1, label: 'Custom Time' }]}
              onChange={(v) => set({ turnTime: v === -1 ? 45 : v })}
            />
            {!TURN_TIMES.includes(config.turnTime) && <Stepper label="Custom Time per Turn" value={config.turnTime} min={10} max={900} step={5} suffix="sec" onChange={(v) => set({ turnTime: v })} />}
            <Select
              label="Game Time"
              value={GAME_TIMES.includes(config.gameTime) ? config.gameTime : -1}
              options={[...GAME_TIMES.map((t) => ({ value: t, label: t ? timeLabel(t) : 'No Limit' })), { value: -1, label: 'Custom Time' }]}
              onChange={(v) => set({ gameTime: v === -1 ? 1500 : v })}
            />
            {!GAME_TIMES.includes(config.gameTime) && <Stepper label="Custom Game Time" value={Math.round(config.gameTime / 60)} min={1} max={180} suffix="min" onChange={(v) => set({ gameTime: v * 60 })} />}
            <Segmented
              label="When Time Is Up"
              value={config.timeoutAction}
              options={[
                { value: 'skip', label: 'Skip Turn' },
                { value: 'playIfValid', label: 'Play Current Word if Valid' },
              ]}
              onChange={(v) => set({ timeoutAction: v })}
              hint="If the word is not OK, your letters go back and the turn is skipped."
            />
            <Toggle label="Stop the Timer in How to Play" value={config.pauseTimerOnRules} onChange={(v) => set({ pauseTimerOnRules: v })} />
          </div>
        )}

        {tab === 'Goal' && (
          <div className="fields">
            <Toggle label="Classic Ending" value={config.classicEnding} onChange={(v) => set({ classicEnding: v })} hint="End when the bag is empty and a player uses all letters, or after 6 turns with no points." />
            <Select
              label="Reach a Score"
              value={GOAL_SCORES.includes(config.goalScore) ? config.goalScore : -1}
              options={[...GOAL_SCORES.map((t) => ({ value: t, label: t ? `First to ${t} Points` : 'Off' })), { value: -1, label: 'Custom Score' }]}
              onChange={(v) => set({ goalScore: v === -1 ? 150 : v })}
            />
            {!GOAL_SCORES.includes(config.goalScore) && <Stepper label="Custom Score" value={config.goalScore} min={10} max={2000} step={10} onChange={(v) => set({ goalScore: v })} />}
            <Select
              label="Number of Turns"
              value={GOAL_TURNS.includes(config.goalTurns) ? config.goalTurns : -1}
              options={[...GOAL_TURNS.map((t) => ({ value: t, label: t ? `${t} Turns Each` : 'Off' })), { value: -1, label: 'Custom Turns' }]}
              onChange={(v) => set({ goalTurns: v === -1 ? 8 : v })}
            />
            {!GOAL_TURNS.includes(config.goalTurns) && <Stepper label="Custom Turns" value={config.goalTurns} min={1} max={60} onChange={(v) => set({ goalTurns: v })} />}
            <p className="note">Game Time is in the Time tab. If you turn on more than one, the game ends when any one happens.</p>
          </div>
        )}

        {tab === 'Hints' && (
          <div className="fields">
            <Select
              label="Hint Limit"
              value={hintModeValue(config)}
              options={[
                { value: 'none', label: 'No Hints' },
                { value: 'perTurn', label: '1 Hint per Turn' },
                { value: 'game3', label: '3 Hints per Game' },
                { value: 'game5', label: '5 Hints per Game' },
                { value: 'unlimited', label: 'Unlimited Hints' },
                { value: 'custom', label: 'Custom Hint Limit' },
              ]}
              onChange={(v) => {
                if (v === 'none') set({ hintMode: 'none', hintLimit: 0 });
                else if (v === 'perTurn') set({ hintMode: 'perTurn', hintLimit: 1 });
                else if (v === 'game3') set({ hintMode: 'perGame', hintLimit: 3 });
                else if (v === 'game5') set({ hintMode: 'perGame', hintLimit: 5 });
                else if (v === 'unlimited') set({ hintMode: 'unlimited', hintLimit: 0 });
                else set({ hintMode: 'perGame', hintLimit: 8 });
              }}
              hint="One hint gives clues step by step in the same turn."
            />
            {hintModeValue(config) === 'custom' && <Stepper label="Hints per Game" value={config.hintLimit} min={1} max={50} onChange={(v) => set({ hintLimit: v })} />}
            <Toggle label="Allow Showing a Full Word" value={config.hintAllowShowWord} onChange={(v) => set({ hintAllowShowWord: v })} hint="The last hint shows a word you can play." />
            <Toggle label="Allow Word Meaning Hints" value={config.hintAllowMeaning} onChange={(v) => set({ hintAllowMeaning: v })} />
            <Toggle label="Hints Count in My Stats" value={config.hintsAffectStats} onChange={(v) => set({ hintsAffectStats: v })} hint="Off: hints don't stop the No Help Needed award." />
            <h3 className="sub">Learning</h3>
            {(
              [
                ['readAloud', 'Read Words Out Loud'],
                ['checkBeforePlay', 'Check Words Before Playing'],
                ['showScorePreview', 'Show Score Before Playing'],
                ['showPossiblePlaces', 'Show Possible Places'],
                ['autoSaveNewWords', 'Save New Words Automatically'],
                ['suggestions', 'Help When a Word Is Wrong'],
              ] as const
            ).map(([k, label]) => (
              <Toggle key={k} label={label} value={settings.learning[k]} onChange={(v) => updateSettings((s) => ({ ...s, learning: { ...s.learning, [k]: v } }))} />
            ))}
          </div>
        )}

        {tab === 'Computer' && computer && onComputerChange && (
          <div className="fields">
            <label className="field">
              <span className="field-label">Computer Name</span>
              <input value={computer.name} maxLength={16} onChange={(e) => onComputerChange({ ...computer, name: e.target.value })} />
            </label>
            <div className="field">
              <span className="field-label">Computer Icon</span>
              <IconPicker value={computer.icon} onChange={(icon) => onComputerChange({ ...computer, icon })} color={computer.color} />
            </div>
            <Select
              label="Difficulty"
              value={computer.difficulty ?? 'normal'}
              options={(Object.keys(COMPUTERS) as Difficulty[]).map((d) => ({ value: d, label: COMPUTERS[d].level }))}
              onChange={(v) => onComputerChange({ ...computer, difficulty: v })}
            />
            <Segmented
              label="Thinking Speed"
              value={settings.computer.speed}
              options={[
                { value: 'fast', label: 'Fast' },
                { value: 'normal', label: 'Normal' },
                { value: 'slow', label: 'Slow' },
              ]}
              onChange={(v) => updateSettings((s) => ({ ...s, computer: { ...s.computer, speed: v } }))}
            />
            <Select
              label="Computer Word Level"
              value={computer.wordLevel ?? 'same'}
              options={[{ value: 'same', label: 'Same as the game' }, ...LEVEL_OPTIONS.filter((o) => o.value !== 'custom' && o.value !== 'all')]}
              onChange={(v) => onComputerChange({ ...computer, wordLevel: v === 'same' ? undefined : (v as WordLevel) })}
              hint="The computer can never use words outside the game's word level."
            />
            <Toggle label="Show Computer Word Meaning" value={settings.computer.showMeaning} onChange={(v) => updateSettings((s) => ({ ...s, computer: { ...s.computer, showMeaning: v } }))} />
            <Select label="Computer Personality" value={computer.personality ?? 'friendly'} options={PERSONALITIES.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => onComputerChange({ ...computer, personality: v })} hint="Only changes what the computer says." />
          </div>
        )}
      </div>
      {errors.length > 0 && (
        <ul className="errors" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LetterSettings({ config, onChange }: { config: GameConfig; onChange: (c: GameConfig) => void }) {
  const set = (patch: Partial<GameConfig>) => onChange({ ...config, ...patch });
  const counts = effectiveCounts(config);
  const total = totalTiles(config);
  const list = getCustomList(config.customListId);
  return (
    <div className="fields">
      <div className="mult-grid">
        <Stepper label="Letters per Player" value={config.rackSize} min={5} max={10} onChange={(v) => set({ rackSize: v, bingoLetters: v })} />
        <Stepper label="Blank Tiles" value={config.blanks} min={0} max={5} onChange={(v) => set({ blanks: v })} />
        <Stepper label="Minimum Word Length" value={config.minWordLength} min={2} max={5} onChange={(v) => set({ minWordLength: v })} />
        <Stepper label="Maximum Word Length" value={config.maxWordLength} min={config.minWordLength} max={config.boardSize} onChange={(v) => set({ maxWordLength: v })} />
      </div>
      <Segmented
        label="Letter Points"
        value={config.pointStyle}
        options={[
          { value: 'standard', label: 'Standard' },
          { value: 'easy', label: 'Easy' },
          { value: 'custom', label: 'Custom' },
        ]}
        onChange={(v) => onChange(applyPointStyle(config, v))}
      />
      <Segmented
        label="Letter Bag"
        value={config.bagStyle}
        options={[
          { value: 'standard', label: 'Standard' },
          { value: 'easy', label: 'Easy' },
          { value: 'quick', label: 'Small' },
          { value: 'custom', label: 'Custom' },
          ...(list ? [{ value: 'smart' as const, label: 'Smart' }] : []),
        ]}
        onChange={(v) => {
          if (v === 'smart' && list) onChange({ ...config, bagStyle: 'smart', letterCounts: smartBag(list.words.map((w) => w.word)) });
          else onChange(applyBagStyle(config, v));
        }}
        hint={config.bagStyle === 'smart' ? `Made from the letters in "${list?.name}". It is made before the game and never changes during play.` : 'Easy has more common letters and no Q, X, Z or J.'}
      />
      <Toggle label="More Vowels" value={config.moreVowels} onChange={(v) => set({ moreVowels: v })} hint="About 30% more A, E, I, O, U." />
      <Toggle label="Remove Hard Letters" value={config.removeHardLetters} onChange={(v) => set({ removeHardLetters: v })} hint="No Q, X, Z or J." />
      <div className="letter-table-wrap">
        <div className="letter-total">
          <b>{total}</b> letters in the bag ({counts['?']} blank)
        </div>
        <table className="letter-table">
          <thead>
            <tr>
              <th>Letter</th>
              <th>Tiles</th>
              <th>Points</th>
            </tr>
          </thead>
          <tbody>
            {LETTERS.map((l) => (
              <tr key={l}>
                <th>{l}</th>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={config.letterCounts[l]}
                    aria-label={`Number of ${l}`}
                    onChange={(e) => onChange({ ...config, bagStyle: 'custom', letterCounts: { ...config.letterCounts, [l]: Math.max(0, Math.min(30, Number(e.target.value) || 0)) } })}
                  />
                  {counts[l] !== config.letterCounts[l] && <small className="eff">→ {counts[l]}</small>}
                </td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={config.letterPoints[l]}
                    aria-label={`Points for ${l}`}
                    onChange={(e) => onChange({ ...config, pointStyle: 'custom', letterPoints: { ...config.letterPoints, [l]: Math.max(0, Math.min(20, Number(e.target.value) || 0)) } })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (v: string) => void; color: string }) {
  return (
    <div className="icon-picker" role="radiogroup" aria-label="Icon">
      {PLAYER_ICONS.map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={i} className={value === i ? 'on' : ''} onClick={() => onChange(i)} style={{ color: value === i ? '#fff' : color, background: value === i ? color : undefined }}>
          <Icon name={i} size={20} />
        </button>
      ))}
    </div>
  );
}


export function SaveRulesButton({ config }: { config: GameConfig }) {
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);
  return (
    <div className="save-rules">
      <input placeholder="Name for these rules" value={name} maxLength={30} onChange={(e) => { setName(e.target.value); setSaved(false); }} aria-label="Name for these rules" />
      <Button
        small
        icon="save"
        disabled={!name.trim()}
        onClick={() => {
          const all = readJSON<{ name: string; config: GameConfig }[]>('wc.rulePresets', []);
          const rest = all.filter((r) => r.name !== name.trim());
          writeJSON('wc.rulePresets', [...rest, { name: name.trim(), config }]);
          setSaved(true);
        }}
      >
        {saved ? 'Saved!' : 'Save Rules'}
      </Button>
    </div>
  );
}
