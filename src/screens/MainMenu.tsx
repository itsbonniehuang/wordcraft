import { useMemo } from 'react';
import { useGame } from '../state/store';
import { latestUnfinished } from '../storage/storage';
import { Icon } from '../components/Icon';
import { TileView } from '../components/Tile';
import { Modal, Button } from '../components/ui';
import { play, unlockAudio } from '../audio/audio';

const LOGO = 'WORDCRAFT'.split('');
const PTS: Record<string, number> = { W: 4, O: 1, R: 1, D: 2, C: 3, A: 1, F: 4, T: 1 };

export function MainMenu() {
  const go = useGame((s) => s.go);
  const setSetupMode = useGame((s) => s.setSetupMode);
  const continueGame = useGame((s) => s.continueGame);
  const openRules = useGame((s) => s.openRules);
  const modal = useGame((s) => s.modal);
  const setModal = useGame((s) => s.setModal);
  const updateSettings = useGame((s) => s.updateSettings);
  const message = useGame((s) => s.message);
  const last = useMemo(() => latestUnfinished(), []);

  const item = (label: string, icon: string, text: string, onClick: () => void, disabled = false, primary = false) => (
    <button
      className={`menu-item ${primary ? 'primary' : ''}`}
      disabled={disabled}
      onClick={() => {
        unlockAudio();
        play('click');
        onClick();
      }}
    >
      <Icon name={icon} size={22} />
      <span>
        <b>{label}</b>
        <small>{text}</small>
      </span>
    </button>
  );

  return (
    <div className="menu-screen">
      <div className="menu-hero">
        <div className="logo" aria-label="WORDCRAFT">
          {LOGO.map((l, i) => (
            <TileView key={i} letter={l} points={PTS[l]} className="logo-tile" style={{ animationDelay: `${i * 70}ms`, transform: `rotate(${[-3, 2, -1, 3, -2, 1, -3, 2, -1][i]}deg)` }} />
          ))}
        </div>
        <p className="tagline">Small letters. Big ideas.</p>
      </div>
      <nav className="menu-list" aria-label="Main menu">
        {item('Play with a Friend', 'users', 'Two players on this device.', () => {
          setSetupMode('friend');
          go('setup');
        }, false, true)}
        {item('Play vs Computer', 'robot', 'Play against Buddy, Sunny, Clever or Ace.', () => {
          setSetupMode('computer');
          go('setup');
        }, false, true)}
        {item('Continue Game', 'play', last ? `${last.names.join(' vs ')} · ${last.scores.join(' – ')}` : 'No saved game yet.', () => last && continueGame(last.id), !last)}
        {item('How to Play', 'help', 'Rules and a short tutorial.', () => openRules('start'))}
        {item('Word Book', 'book', 'Words you played and saved.', () => go('wordbook'))}
        {item('Custom Word List', 'list', 'Make word lists for your lessons.', () => go('lists'))}
        {item('My Stats', 'chart', 'Games, scores and awards.', () => go('stats'))}
        {item('Settings', 'gear', 'Look, sound and more.', () => go('settings'))}
      </nav>
      <div className="menu-foot">
        <button className="link" onClick={() => go('saves')}>Saved games</button>
        <span>·</span>
        <button className="link" onClick={() => go('editor')}>Board Editor</button>
        <span>·</span>
        <button className="link" onClick={() => go('tutorial')}>Tutorial</button>
      </div>
      {message && <p className="menu-error" role="alert">{message.text}</p>}
      {modal?.type === 'tutorialAsk' && (
        <Modal
          title="New to Wordcraft?"
          onClose={() => {
            updateSettings((s) => ({ ...s, tutorialAsked: true }));
            setModal(null);
          }}
        >
          <p className="lead">Learn how to play in a few easy steps.</p>
          <div className="modal-actions">
            <Button
              kind="ghost"
              onClick={() => {
                updateSettings((s) => ({ ...s, tutorialAsked: true }));
                setModal(null);
              }}
            >
              Skip
            </Button>
            <Button
              kind="primary"
              icon="play"
              onClick={() => {
                unlockAudio();
                updateSettings((s) => ({ ...s, tutorialAsked: true }));
                go('tutorial');
              }}
            >
              Start Tutorial
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
