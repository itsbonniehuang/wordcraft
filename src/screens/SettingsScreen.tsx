import { useState } from 'react';
import { useGame } from '../state/store';
import { ScreenHeader, Segmented, Select, Slider, Toggle, Button, Modal } from '../components/ui';
import { THEMES, TILE_STYLES, DEFAULT_SETTINGS, type AppSettings } from '../settings/settings';
import { TileView } from '../components/Tile';
import { canSpeak, speak, play } from '../audio/audio';
import { remove } from '../storage/storage';

export function SettingsPanel({ inGame }: { inGame?: boolean }) {
  const s = useGame((x) => x.settings);
  const up = useGame((x) => x.updateSettings);
  const set = (patch: Partial<AppSettings>) => up((o) => ({ ...o, ...patch }));
  const snd = (patch: Partial<AppSettings['sound']>) => up((o) => ({ ...o, sound: { ...o.sound, ...patch } }));
  const a11y = (patch: Partial<AppSettings['a11y']>) => up((o) => ({ ...o, a11y: { ...o.a11y, ...patch } }));
  const learn = (patch: Partial<AppSettings['learning']>) => up((o) => ({ ...o, learning: { ...o.learning, ...patch } }));
  const [tab, setTab] = useState('Look');
  const tabs = ['Look', 'Sound', 'Help', 'Access'];
  return (
    <div className="settings-panel">
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'Help' ? 'Learning' : t === 'Access' ? 'Accessibility' : t}
          </button>
        ))}
      </div>
      {tab === 'Look' && (
        <div className="fields">
          <div className="field">
            <span className="field-label">Theme</span>
            <div className="theme-grid" role="radiogroup" aria-label="Theme">
              {THEMES.map((t) => (
                <button key={t.id} role="radio" aria-checked={s.theme === t.id} className={`theme-card ${s.theme === t.id ? 'on' : ''}`} onClick={() => set({ theme: t.id })}>
                  <span className="swatches">
                    {t.swatch.map((c) => (
                      <i key={c} style={{ background: c }} />
                    ))}
                  </span>
                  <b>{t.name}</b>
                  <small>{t.text}</small>
                </button>
              ))}
            </div>
          </div>
          <Select label="Board Theme" value={s.boardTheme} options={[{ value: 'match', label: 'Same as game theme' }, ...THEMES.map((t) => ({ value: t.id, label: t.name }))]} onChange={(v) => set({ boardTheme: v as AppSettings['boardTheme'] })} />
          <div className="field">
            <span className="field-label">Tile Style</span>
            <div className="tile-style-grid" role="radiogroup" aria-label="Tile Style">
              {TILE_STYLES.map((t) => (
                <button key={t.id} role="radio" aria-checked={s.tileStyle === t.id} className={`tile-style ${s.tileStyle === t.id ? 'on' : ''}`} data-tiles={t.id} onClick={() => set({ tileStyle: t.id })}>
                  <TileView letter="A" points={1} />
                  <small>{t.name}</small>
                </button>
              ))}
            </div>
          </div>
          <Select
            label="Background"
            value={s.background}
            options={[
              { value: 'theme', label: 'Theme' },
              { value: 'felt', label: 'Soft Felt' },
              { value: 'wood', label: 'Wood Table' },
              { value: 'paper', label: 'Paper' },
              { value: 'plain', label: 'Plain' },
            ]}
            onChange={(v) => set({ background: v })}
          />
          <Segmented label="Font" value={s.font} options={[{ value: 'classic', label: 'Classic' }, { value: 'rounded', label: 'Rounded' }, { value: 'easy', label: 'Easy to Read' }]} onChange={(v) => set({ font: v })} />
          <Segmented label="Animation" value={s.animation} options={[{ value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }, { value: 'off', label: 'Off' }]} onChange={(v) => set({ animation: v })} />
          <Toggle label="Show Square Names" value={s.showSquareNames} onChange={(v) => set({ showSquareNames: v })} />
          <Toggle label="Show Grid Coordinates" value={s.showCoords} onChange={(v) => set({ showCoords: v })} />
          <Slider label={`Board Zoom (${Math.round(s.boardZoom * 100)}%)`} value={s.boardZoom} min={0.7} max={1.3} step={0.05} onChange={(v) => set({ boardZoom: v })} />
        </div>
      )}
      {tab === 'Sound' && (
        <div className="fields">
          <Toggle label="Mute All" value={s.sound.mute} onChange={(v) => snd({ mute: v })} />
          <Slider label="Master Volume" value={s.sound.master} onChange={(v) => snd({ master: v })} />
          <Slider label="Music Volume" value={s.sound.music} onChange={(v) => snd({ music: v })} />
          <Slider label="Sound Effects" value={s.sound.effects} onChange={(v) => { snd({ effects: v }); play('place'); }} />
          <Toggle label="Letter Sounds" value={s.sound.letters} onChange={(v) => snd({ letters: v })} />
          <Toggle label="Score Sounds" value={s.sound.score} onChange={(v) => snd({ score: v })} />
          <Toggle label="Voice" value={s.sound.voice} onChange={(v) => snd({ voice: v })} hint={canSpeak() ? 'Say words out loud.' : 'Your device has no English voice. Words will not be read.'} />
          <Segmented label="Pronunciation" value={s.accent} options={[{ value: 'en-US', label: 'American English' }, { value: 'en-GB', label: 'British English' }]} onChange={(v) => set({ accent: v })} />
          <Button small icon="speaker" onClick={() => speak('wordcraft', s.accent)}>
            Test Voice
          </Button>
        </div>
      )}
      {tab === 'Help' && (
        <div className="fields">
          {(
            [
              ['showMeanings', 'Show Word Meanings'],
              ['showExamples', 'Show Examples'],
              ['readAloud', 'Read Words Out Loud'],
              ['showLevel', 'Show Word Level'],
              ['checkBeforePlay', 'Check Words Before Playing'],
              ['showScorePreview', 'Show Score Before Playing'],
              ['showPossiblePlaces', 'Show Possible Places'],
              ['autoSaveNewWords', 'Save New Words Automatically'],
              ['suggestions', 'Help When a Word Is Wrong'],
            ] as const
          ).map(([k, label]) => (
            <Toggle key={k} label={label} value={s.learning[k]} onChange={(v) => learn({ [k]: v })} />
          ))}
          <Segmented label="Computer Thinking Speed" value={s.computer.speed} options={[{ value: 'fast', label: 'Fast' }, { value: 'normal', label: 'Normal' }, { value: 'slow', label: 'Slow' }]} onChange={(v) => up((o) => ({ ...o, computer: { ...o.computer, speed: v } }))} />
          <Toggle label="Show Computer Word Meaning" value={s.computer.showMeaning} onChange={(v) => up((o) => ({ ...o, computer: { ...o.computer, showMeaning: v } }))} />
        </div>
      )}
      {tab === 'Access' && (
        <div className="fields">
          <Toggle label="Large Text" value={s.a11y.largeText} onChange={(v) => a11y({ largeText: v })} />
          <Toggle label="High Contrast" value={s.a11y.highContrast} onChange={(v) => a11y({ highContrast: v })} />
          <Toggle label="Color Blind Mode" value={s.a11y.colorBlind} onChange={(v) => a11y({ colorBlind: v })} hint="Adds patterns to bonus squares." />
          <Toggle label="Reduce Motion" value={s.a11y.reduceMotion} onChange={(v) => a11y({ reduceMotion: v })} />
          <Toggle label="Keyboard Controls" value={s.a11y.keyboard} onChange={(v) => a11y({ keyboard: v })} hint="Click a square or use arrow keys, then type letters. Space changes direction. Enter plays." />
          <Toggle label="Large Letters" value={s.a11y.largeLetters} onChange={(v) => a11y({ largeLetters: v })} />
          <Toggle label="Easy-to-Read Font" value={s.a11y.easyFont} onChange={(v) => a11y({ easyFont: v })} />
        </div>
      )}
      {!inGame && <ResetBlock />}
    </div>
  );
}

function ResetBlock() {
  const up = useGame((x) => x.updateSettings);
  const [ask, setAsk] = useState<null | 'settings' | 'all'>(null);
  return (
    <div className="danger-zone">
      <Button small kind="ghost" onClick={() => setAsk('settings')}>
        Reset Settings
      </Button>
      <Button small kind="danger" onClick={() => setAsk('all')}>
        Delete All My Data
      </Button>
      {ask && (
        <Modal title={ask === 'all' ? 'Delete all data?' : 'Reset settings?'} onClose={() => setAsk(null)}>
          <p>{ask === 'all' ? 'This deletes saved games, Word Book, word lists, boards, stats and settings on this device. You cannot undo this.' : 'All settings go back to the start.'}</p>
          <div className="modal-actions">
            <Button kind="ghost" onClick={() => setAsk(null)}>
              Cancel
            </Button>
            <Button
              kind="danger"
              onClick={() => {
                if (ask === 'all') {
                  const keys: string[] = [];
                  try {
                    for (let i = 0; i < localStorage.length; i++) {
                      const k = localStorage.key(i);
                      if (k && k.startsWith('wc.')) keys.push(k);
                    }
                  } catch {
                    /* storage not available */
                  }
                  keys.forEach(remove);
                }
                up(() => ({ ...DEFAULT_SETTINGS, tutorialAsked: true }));
                setAsk(null);
              }}
            >
              {ask === 'all' ? 'Delete' : 'Reset'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function SettingsScreen() {
  const go = useGame((s) => s.go);
  return (
    <div className="page">
      <ScreenHeader title="Settings" onBack={() => go('menu')} />
      <div className="card-section">
        <SettingsPanel />
      </div>
    </div>
  );
}
