import { useMemo, useState } from 'react';
import { useGame, type SetupData } from '../state/store';
import type { Difficulty, GameConfig, PlayerSetup, PresetId } from '../game/types';
import { PRESET_INFO, presetConfig, rulesName, validateConfig, isCustomRules } from '../game/config';
import { COMPUTERS } from '../game/ai/personality';
import { Avatar } from '../components/Icon';
import { Button, Modal, ScreenHeader, Segmented, Select, Toggle } from '../components/ui';
import { GOAL_SCORES, GOAL_TURNS, IconPicker, LEVEL_OPTIONS, RulesEditor, SaveRulesButton, TURN_TIMES, timeLabel } from './RulesEditor';
import { latestUnfinished, readJSON } from '../storage/storage';
import type { FirstPlayer } from '../game/engine/game';

const COLORS = ['#b8432f', '#2f6db5', '#2f7d4f', '#b8862f', '#7a4fb5', '#c2557d', '#3a8a8f', '#555555'];

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="color-picker" role="radiogroup" aria-label="Player Color">
      {COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={`Color ${c}`} className={value === c ? 'on' : ''} style={{ background: c }} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

function PlayerFields({ title, p, onChange }: { title: string; p: PlayerSetup; onChange: (p: PlayerSetup) => void }) {
  return (
    <div className="player-fields">
      <div className="player-fields-head">
        <Avatar icon={p.icon} color={p.color} size={44} />
        <h3>{title}</h3>
      </div>
      <label className="field">
        <span className="field-label">{title} Name</span>
        <input value={p.name} maxLength={16} onChange={(e) => onChange({ ...p, name: e.target.value })} />
      </label>
      <div className="field">
        <span className="field-label">Player Color</span>
        <ColorPicker value={p.color} onChange={(color) => onChange({ ...p, color })} />
      </div>
      <div className="field">
        <span className="field-label">Player Icon</span>
        <IconPicker value={p.icon} color={p.color} onChange={(icon) => onChange({ ...p, icon })} />
      </div>
    </div>
  );
}

export function Setup() {
  const mode = useGame((s) => s.setupMode);
  const go = useGame((s) => s.go);
  const startGame = useGame((s) => s.startGame);
  const openRules = useGame((s) => s.openRules);
  const last = useGame((s) => s.lastSetup);
  const fromLast = last && last.mode === mode ? last : null;

  const [config, setConfig] = useState<GameConfig>(() => fromLast?.config ?? presetConfig(mode === 'computer' ? 'learning' : 'classic'));
  const [p1, setP1] = useState<PlayerSetup>(() => fromLast?.players[0] ?? { name: mode === 'computer' ? 'You' : 'Player 1', color: COLORS[0], icon: 'star', kind: 'human' });
  const [p2, setP2] = useState<PlayerSetup>(
    () =>
      fromLast?.players[1] ??
      (mode === 'computer'
        ? { name: COMPUTERS.normal.name, color: COLORS[1], icon: COMPUTERS.normal.icon, kind: 'computer', difficulty: 'normal', personality: COMPUTERS.normal.personality }
        : { name: 'Player 2', color: COLORS[1], icon: 'leaf', kind: 'human' }),
  );
  const [first, setFirst] = useState<FirstPlayer>(fromLast?.first ?? 'random');
  const [more, setMore] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const saved = useMemo(() => readJSON<{ name: string; config: GameConfig }[]>('wc.rulePresets', []), [more]);
  const errors = validateConfig(config);

  const choosePreset = (id: PresetId) => setConfig({ ...presetConfig(id), hideRacks: config.hideRacks });
  const chooseComputer = (d: Difficulty) => {
    const c = COMPUTERS[d];
    // keep a name the player typed, change the default names
    const isDefault = Object.values(COMPUTERS).some((x) => x.name === p2.name);
    setP2({ ...p2, difficulty: d, name: isDefault ? c.name : p2.name, icon: c.icon, personality: c.personality });
  };

  const setup: SetupData = { config, players: [p1, p2].map((p, i) => ({ ...p, name: p.name.trim() || (p.kind === 'computer' ? 'Computer' : `Player ${i + 1}`) })), mode, first };
  const begin = () => {
    if (errors.length) return;
    if (latestUnfinished() && !confirm) {
      setConfirm(true);
      return;
    }
    startGame(setup);
  };

  return (
    <div className="page setup">
      <ScreenHeader title={mode === 'computer' ? 'Play vs Computer' : 'Play with a Friend'} onBack={() => go('menu')}>
        <Button kind="ghost" icon="help" onClick={() => openRules('start')}>
          How to Play
        </Button>
      </ScreenHeader>
      <div className="setup-grid">
        <section className="card-section">
          <h2>Players</h2>
          {mode === 'friend' ? (
            <div className="two-players">
              <PlayerFields title="Player 1" p={p1} onChange={setP1} />
              <PlayerFields title="Player 2" p={p2} onChange={setP2} />
            </div>
          ) : (
            <>
              <PlayerFields title="Player" p={p1} onChange={setP1} />
              <h3 className="sub">Choose your opponent</h3>
              <div className="cpu-cards" role="radiogroup" aria-label="Computer difficulty">
                {(Object.keys(COMPUTERS) as Difficulty[]).map((d) => (
                  <button key={d} role="radio" aria-checked={p2.difficulty === d} className={`cpu-card ${p2.difficulty === d ? 'on' : ''}`} onClick={() => chooseComputer(d)}>
                    <Avatar icon={COMPUTERS[d].icon} color={p2.difficulty === d ? p2.color : '#8a8070'} size={42} />
                    <b>{COMPUTERS[d].name}</b>
                    <span className="cpu-level">{COMPUTERS[d].level}</span>
                    <small>{COMPUTERS[d].text}</small>
                  </button>
                ))}
              </div>
              <div className="field">
                <span className="field-label">Computer Color</span>
                <ColorPicker value={p2.color} onChange={(color) => setP2({ ...p2, color })} />
              </div>
            </>
          )}
          <Segmented
            label="Who Goes First"
            value={first}
            options={
              mode === 'friend'
                ? [
                    { value: 'random', label: 'Random' },
                    { value: 'p1', label: p1.name || 'Player 1' },
                    { value: 'p2', label: p2.name || 'Player 2' },
                  ]
                : [
                    { value: 'random', label: 'Random' },
                    { value: 'p1', label: 'Me' },
                    { value: 'computer', label: 'Computer' },
                  ]
            }
            onChange={setFirst}
          />
          {mode === 'friend' && (
            <Toggle label="Hide Letters Between Turns" value={config.hideRacks} onChange={(v) => setConfig({ ...config, hideRacks: v })} hint="Turn off for teaching, so everyone can see all letters." />
          )}
        </section>

        <section className="card-section">
          <h2>
            Game Rules <span className={`rules-badge ${isCustomRules(config) ? 'custom' : ''}`}>{rulesName(config)}</span>
          </h2>
          <div className="preset-cards" role="radiogroup" aria-label="Game Rules">
            {(Object.keys(PRESET_INFO) as PresetId[]).map((id) => (
              <button key={id} role="radio" aria-checked={config.preset === id} className={`preset-card ${config.preset === id ? 'on' : ''}`} onClick={() => choosePreset(id)}>
                <b>{PRESET_INFO[id].name}</b>
                <small>{PRESET_INFO[id].text}</small>
              </button>
            ))}
          </div>
          {saved.length > 0 && (
            <Select
              label="My Saved Rules"
              value=""
              options={[{ value: '', label: 'Choose saved rules' }, ...saved.map((r) => ({ value: r.name, label: r.name }))]}
              onChange={(v) => {
                const r = saved.find((x) => x.name === v);
                if (r) setConfig({ ...presetConfig(r.config.preset), ...r.config });
              }}
            />
          )}
          <Select label="Word Level" value={config.wordLevel} options={LEVEL_OPTIONS} onChange={(v) => setConfig({ ...config, wordLevel: v })} />
          <Select
            label="Time Limit"
            value={TURN_TIMES.includes(config.turnTime) ? config.turnTime : -1}
            options={[...TURN_TIMES.map((t) => ({ value: t, label: t ? `${timeLabel(t)} per Turn` : 'No Time Limit' })), ...(TURN_TIMES.includes(config.turnTime) ? [] : [{ value: -1, label: `Custom (${config.turnTime} sec)` }])]}
            onChange={(v) => v >= 0 && setConfig({ ...config, turnTime: v })}
          />
          <Segmented
            label="Board Size"
            value={config.boardSize}
            options={[9, 11, 13, 15, 17, 19].map((n) => ({ value: n, label: String(n) }))}
            onChange={(n) => setConfig({ ...config, boardSize: n, maxWordLength: Math.min(n, 15), ...(config.bonusStyle === 'custom' ? { bonusStyle: 'standard', customLayout: null } : {}) })}
          />
          <Select
            label="Game Goal"
            value={config.goalScore ? `s${config.goalScore}` : config.goalTurns ? `t${config.goalTurns}` : 'classic'}
            options={[
              { value: 'classic', label: 'Classic Ending' },
              ...GOAL_SCORES.filter(Boolean).map((s) => ({ value: `s${s}`, label: `First to ${s} Points` })),
              ...GOAL_TURNS.filter(Boolean).map((t) => ({ value: `t${t}`, label: `${t} Turns Each` })),
              ...(config.goalScore && !GOAL_SCORES.includes(config.goalScore) ? [{ value: `s${config.goalScore}`, label: `First to ${config.goalScore} Points` }] : []),
              ...(config.goalTurns && !GOAL_TURNS.includes(config.goalTurns) ? [{ value: `t${config.goalTurns}`, label: `${config.goalTurns} Turns Each` }] : []),
            ]}
            onChange={(v) => {
              if (v === 'classic') setConfig({ ...config, goalScore: 0, goalTurns: 0, classicEnding: true });
              else if (v.startsWith('s')) setConfig({ ...config, goalScore: Number(v.slice(1)), goalTurns: 0 });
              else setConfig({ ...config, goalTurns: Number(v.slice(1)), goalScore: 0 });
            }}
          />
          <div className="row-actions">
            <Button icon="gear" onClick={() => setMore(true)}>
              More Rules
            </Button>
          </div>
        </section>
      </div>
      {errors.length > 0 && (
        <ul className="errors" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div className="start-bar">
        <Button kind="primary" icon="play" disabled={errors.length > 0} onClick={begin} className="btn-big">
          Start Game
        </Button>
      </div>

      {more && (
        <Modal title={`Game Rules · ${rulesName(config)}`} onClose={() => setMore(false)} wide>
          <RulesEditor config={config} onChange={setConfig} computer={mode === 'computer' ? p2 : null} onComputerChange={setP2} />
          <div className="modal-actions spread">
            <SaveRulesButton config={config} />
            <div>
              <Button kind="ghost" onClick={() => setConfig({ ...presetConfig(config.preset), hideRacks: config.hideRacks })}>
                Reset to {PRESET_INFO[config.preset].name}
              </Button>
              <Button kind="primary" onClick={() => setMore(false)}>
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {confirm && (
        <Modal title="Start a new game?" onClose={() => setConfirm(false)}>
          <p>You have a game that is not finished. It will stay in Saved Games, but Continue Game will open the new game.</p>
          <div className="modal-actions">
            <Button kind="ghost" onClick={() => setConfirm(false)}>
              Keep Playing Later
            </Button>
            <Button kind="primary" onClick={() => startGame(setup)}>
              Start New Game
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
