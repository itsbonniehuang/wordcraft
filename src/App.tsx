import { saveGame } from './storage/storage';
import { rulesName } from './game/config';
import { useEffect } from 'react';
import { useGame } from './state/store';
import { MainMenu } from './screens/MainMenu';
import { Setup } from './screens/Setup';
import { GameScreen } from './screens/GameScreen';
import { GameOver } from './screens/GameOver';
import { HowToPlay } from './screens/HowToPlay';
import { WordBook } from './screens/WordBook';
import { CustomLists } from './screens/CustomLists';
import { Stats } from './screens/Stats';
import { SettingsScreen } from './screens/SettingsScreen';
import { BoardEditor } from './screens/BoardEditor';
import { SavedGames } from './screens/SavedGames';
import { Tutorial } from './tutorials/Tutorial';
import { TileView } from './components/Tile';
import { unlockAudio } from './audio/audio';

export default function App() {
  const screen = useGame((s) => s.screen);
  const settings = useGame((s) => s.settings);
  const dictError = useGame((s) => s.dictError);
  const init = useGame((s) => s.init);

  useEffect(() => {
    init();
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }, [init]);

  useEffect(() => {
    const el = document.documentElement;
    const s = settings;
    el.dataset.theme = s.theme;
    el.dataset.boardTheme = s.boardTheme === 'match' ? s.theme : s.boardTheme;
    el.dataset.tiles = s.tileStyle;
    el.dataset.bg = s.background;
    el.dataset.font = s.a11y.easyFont ? 'easy' : s.font;
    el.dataset.anim = s.a11y.reduceMotion ? 'off' : s.animation;
    el.classList.toggle('large-text', s.a11y.largeText);
    el.classList.toggle('high-contrast', s.a11y.highContrast);
    el.classList.toggle('color-blind', s.a11y.colorBlind);
    el.classList.toggle('large-letters', s.a11y.largeLetters);
  }, [settings]);

  // Save the game when the page is hidden or closed.
  useEffect(() => {
    const save = () => {
      const g = useGame.getState().game;
      if (g) saveGame(g, rulesName(g.config));
    };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
    };
  }, []);

  return (
    <div className="app">
      {screen === 'loading' && (
        <div className="loading">
          <div className="logo small">
            {'WORDCRAFT'.split('').map((l, i) => (
              <TileView key={i} letter={l} points={1} className="logo-tile bob" style={{ animationDelay: `${i * 90}ms` }} />
            ))}
          </div>
          {dictError ? (
            <p className="msg msg-error">
              {dictError} <button className="link" onClick={() => location.reload()}>Try again</button>
            </p>
          ) : (
            <p className="muted">Getting the words ready...</p>
          )}
        </div>
      )}
      {screen === 'menu' && <MainMenu />}
      {screen === 'setup' && <Setup />}
      {screen === 'game' && <GameScreen />}
      {screen === 'over' && <GameOver />}
      {screen === 'wordbook' && <WordBook />}
      {screen === 'lists' && <CustomLists />}
      {screen === 'stats' && <Stats />}
      {screen === 'settings' && <SettingsScreen />}
      {screen === 'editor' && <BoardEditor />}
      {screen === 'saves' && <SavedGames />}
      {screen === 'tutorial' && <Tutorial />}
      <HowToPlay />
    </div>
  );
}
