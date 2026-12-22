# WORDCRAFT

*Small letters. Big ideas.*

**Play now:** https://itsbonniehuang.github.io/wordcraft/

An original English word board game for the browser. Two players can share one device, or one player can play against
four levels of computer player. Made for casual players, English learners (A2–B1) and teachers.
No account, no server, no paid AI. Everything runs on the device and works offline after the first load.

> WORDCRAFT is an original game. It is not made by, linked to or approved by the owners of SCRABBLE®.
> Its word list is **not** an official tournament word list.

---

## 1. Install and start

Requires Node.js 20 or newer.

```bash
npm install          # install packages
npm run dev          # start the game at http://localhost:5173
npm test             # run all unit tests (Vitest)
npm run build        # type check + production build into dist/
npm run preview      # serve the production build
npm run build:dict   # rebuild public/data/* from the word sources (only needed if you change the data)
```

`dist/` is a static site. Copy it to any static web host, or open it with `npm run preview`.
It uses relative paths (`base: './'`), so it also works from a sub-folder.

## 2. Folder structure

```text
wordcraft/
  index.html                 page shell, PWA manifest link
  public/
    data/words.txt           107,461 playable words (word, level, forms, base word)
    data/learn.json          343 hand-written A1–A2 meanings + examples
    data/glosses.json        21,960 WordNet meanings for less common words
    data/meta.json           build info and counts
    data/NOTICES.md          SCOWL + WordNet licences (ship with the data)
    sw.js                    offline cache (service worker)
    manifest.webmanifest     install as an app (PWA)
  scripts/
    build-dictionary.mjs     builds public/data from SCOWL + WordNet + core list
    data/core-words.tsv      hand-written learner meanings, examples, tags
  src/
    game/                    game rules, no UI code
      types.ts               GameConfig, GameState, Tile, …  (one config for every mode)
      config.ts              presets (Classic, Learning, Quick), letter bags, validation
      board/layouts.ts       bonus layouts for 9×9 … 19×19
      rng.ts                 seeded random numbers (saved in the game, so reloads are exact)
      tiles/bag.ts           bag, draw, exchange
      rules/validate.ts      placement rules + scoring
      engine/game.ts         turns, hints, pass, exchange, time, game end, final scoring
      ai/                    trie, move generator, 4 strategies, Web Worker, personalities
    dictionary/              word list loader + word checker (levels, forms, custom lists)
    learning/                word meanings, Word Book, custom word lists, smart bag
    storage/                 local saves, boards, stats + achievements
    settings/                look, sound, learning, accessibility settings
    audio/                   Web Audio sound effects + generated music, speech
    state/                   Zustand store (UI state, turns, computer turns, timers)
    components/              Board, Rack, Tile, drag-and-drop, buttons, modal, icons
    screens/                 every screen (menu, setup, game, rules, editor, …)
    tutorials/               9-step interactive tutorial
    tests/                   Vitest tests (engine, AI, features)
    index.css                design system: 7 themes, 6 tile styles, board themes, a11y
```

## 3. Features

**Modes**
- Play with a Friend (same device) with a full-screen hand-off screen (“Pass the device to Player 2.” → *I'm Ready*).
  Letters are never shown on the hand-off screen, and timers stop while it is up. *Hide Letters Between Turns* can be
  turned off for teaching.
- Play vs Computer: **Buddy** (Easy), **Sunny** (Normal), **Clever** (Hard), **Ace** (Expert). Name, icon, personality,
  thinking speed and the computer's own word level can be changed.
- Rule presets **Classic**, **Learning**, **Quick Game**. Any change shows **Custom Rules**. Rule sets can be saved.

**Core rules (shared by players, hints and the computer)**
- 15×15 board (or 9–19), star in the center with Double Word, DL/TL/DW/TW squares with text labels and tooltips.
- Standard 100-tile bag (98 letters + 2 blanks) with standard points, seeded shuffle, one shared bag; tiles are never
  created during a game. Total tile count is checked by tests after every move.
- All placement rules: one line, no gaps, must touch the star first, must connect later, at least 2 letters first turn,
  occupied squares, every new word checked.
- Blanks: “Choose a letter” A–Z, always 0 points, still trigger word bonuses, can be changed before playing, shown in
  italic with a small ring.
- Scoring: letter bonuses only on new tiles, word bonuses multiply (DW+DW = ×4, DW+TW = ×6), cross words, bingo +50
  (adjustable), optional long-word bonus (best match only), optional lesson “Target Word” bonus.
- Live score preview with each word, bonuses and total. Play Word re-checks everything in the engine.
- Shuffle, Recall, Undo, Exchange (bag ≥ 7 in Classic; new tiles are drawn **before** old ones go back), Pass with
  confirm, Hint, How to Play.
- Game end: bag empty + a player is out, 6 scoreless turns in a row, score goal, turn goal, game time.
  Final scoring with letters-left penalty and bonus to the player who went out. Ties show “It's a tie!”.
- Invalid words are listed by name and marked on the board, with an optional “Did you mean …?” suggestion (Learning setting).

**Computer player**
- Real move generation (Appel–Jacobson style): typed-array trie, anchor squares, cross-check bitmasks, blanks, both
  directions. Uses the same `evaluateMove` engine as the player, so it can never play an invalid word.
- Runs in a Web Worker (with a main-thread fallback) under a time limit; if time runs out it plays the best move found.
- Strategies: Easy prefers short common words and often picks lower moves; Normal prefers 3–6 letter A2 words and
  bonus squares; Hard maximises score + rack leave; Expert adds bonus-square exposure, one-turn look-ahead over unseen
  letters, and end-game care. Difficulty and word level are separate settings.
- The computer only sees a sanitized copy of the game: other racks and the bag order are hidden (tested).
- No move → it changes letters (if allowed) or skips. Moves are shown letter by letter.
- If How to Play is open, the computer waits and plays after the window closes.

**Learning**
- Word levels A1, A2, B1, A1–A2, A1–B1, All Words, Custom (default A1–A2). Levels are **estimates** (see §5).
- Word form switches (plurals, verb forms, past tense, short words) use real form tags from WordNet + irregular tables,
  not word endings.
- Word cards: part of speech, simple meaning, example, level, points, speaker button (US/UK voice). Missing data shows
  “No meaning available yet.”
- 5-level hints: a letter → word length → meaning clue → where to play → show a word (+ *Use This Word*). Limits:
  none, 1 per turn, 3/5 per game, unlimited, custom; optional point cost.
- Word Book: All / Saved / New / Favorite / Recently Played, search, sort (A–Z, level, date), speak, delete, CSV export.
- Custom word lists (see §8) with playability check and Smart Letter Bag.

**Customisation**
- Board size, bonus amount (standard / more / fewer / none / custom), center bonus, square names, coordinates, zoom.
- Letters per player 5–10, blanks 0–5, point style, bag style (standard / easy / custom A–Z table with live total),
  more vowels, remove hard letters, min/max word length.
- All bonus multipliers, bingo, long-word bonus, hint cost, letters-left rule.
- Turn time (30 s – 3 min / custom), game time (10–30 min / custom), what happens at time out.
- Board Editor (see §9).
- 7 themes (Classic Wood, Cozy Cafe, Ocean Blue, Forest, Pastel, Dark Mode, Minimal), separate board theme, 6 tile
  styles, background, font, animation (normal / fast / off).
- Accessibility: large text, large letters, high contrast, color-blind patterns (squares always have text too),
  reduce motion, keyboard play, easy-to-read font.

**Keyboard**: click a square (or press an arrow key), type letters, Space switches across/down, Backspace removes,
Enter plays, Esc clears / recalls. Touch and mouse: drag tiles, or tap a tile then a square; drag inside the rack to
reorder; tap a placed tile to pick it up again.

**Other**: interactive 9-step tutorial, How to Play window (8 tabs, matches the current game, never resets the game),
results screen, stats per player (Classic and Other Rules kept apart), 9 achievements (score-based ones only count in
Classic rules), Web Audio sounds and music (all generated in code), autosave (every move, pass, change, settings,
leaving the page), saved games list with export/import, offline service worker and installable PWA.

## 4. Test results

`npm test` — **77 tests, all passing** (Vitest, fixed random seeds):

| File | Tests | Covers (spec §27 numbers) |
|---|---:|---|
| `engine.test.ts` | 53 | 1–26, 35, 40: star rule, lines, gaps, connection, extend, cross words, all bonus squares, no double bonus, blanks, bingo, exchange, bag counts, unique tiles, empty bag, pass, game end, final scoring, ties, time out, word forms, levels |
| `ai.test.ts` | 9 | 27–29, 36: full AI-vs-AI games on every difficulty, word level limit, Expert beats Easy over seeds, all board sizes, no-move games end, blanks, custom endings with no endless loops |
| `features.test.ts` | 15 | 30–34, 38–40: hidden racks and the computer's sanitized view, save → load is exact and cannot score twice, double Play Word, wrong-turn play, word list import (TXT/CSV/JSON, repeats, bad words, modes), small-list warning, smart bag, board file checks, playing on a custom board |

Also checked by hand in a browser (desktop 1024×768, phone 375×812, dark theme): menu, setup, a vs-Computer game
(word level error, all 5 hint levels, computer reply with cross word), reload + Continue (same rack, no redraw),
How to Play during a turn (placed letters stay), drag-and-drop, Friend mode hand-off (timer frozen), tutorial,
Board Editor painting with symmetry, every menu screen.

Items 37 (phones/tablets) and 31 (rules window) were checked by hand, not by automated end-to-end tests.

## 5. Word list: sources, licences, limits

| Data | Source | Licence | Version |
|---|---|---|---|
| Playable words | SCOWL by Kevin Atkinson (sizes 10–70, English), npm `wordlist-english` | SCOWL licence (permissive, keep notice) | 1.2.1 |
| Parts of speech, base forms, meanings for less common words | WordNet 3.0, Princeton University, npm `wordnet-db` | WordNet 3.0 licence (permissive, keep notice) | 3.1.14 |
| Learner meanings + examples (343 words) | Written for WORDCRAFT | Same as this project | 1.0 |

Full notices: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) (also copied to `public/data/NOTICES.md`).

Counts (from `public/data/meta.json`): **107,461 words**. Estimated levels: A1 1,088 · A2 3,613 · B1 6,436 · B2+ 31,421 · rare 64,903.

**How levels are made (estimates, not official CEFR):** A1 = our core list of function and everyday words plus their
forms; A2 = SCOWL size 10 (most common words); B1 = SCOWL size 20; harder = sizes 35–70. SCOWL sizes are based on word
frequency, so they match learner levels only roughly. The game says “Levels are our best guess, not an official list.”

**Known limits**
- Not the official tournament list; some rare words players expect may be missing, and some may be extra.
- Proper nouns, abbreviations, words with capitals, numbers, hyphens or apostrophes are removed.
- Only 343 words have learner-style meanings and examples. ~22,000 more have a WordNet meaning (written for adults,
  harder than A2). Others show “No meaning available yet.” Nothing is invented.
- Form tags come from WordNet, so a few rare forms are tagged imperfectly.

## 6. Known limits and not finished

- Pronunciation uses the browser's speech voices. If a device has no English voice, the speaker button is hidden.
- No online play (by design: local only). Stats are per device.
- Expert looks one turn ahead with a sample of unseen letters, not a full simulation.
- Sounds and music are simple generated tones, not recorded audio.
- “Saved games” keeps the 20 newest games.
- End-to-end browser tests are manual; there is no Playwright suite yet.
- The CEFR levels are estimates (see §5).
- Hints: deeper hint levels in the same turn are free; only the first hint of a turn counts against the limit.

## 7. How the code is organised

All rules come from one `GameConfig` object (`src/game/types.ts`). Presets are just `GameConfig` values. The UI never
holds rule numbers. The engine (`src/game/`) has no React code and is used by the player, the hint system, the
computer and the tests in the same way. Rules that affect fairness (board, bag, points, words, computer) can only be
changed before a game; look, sound and accessibility can be changed at any time.

## 8. Custom word lists (for teachers)

1. Main menu → **Custom Word List** → **Create a Word List** (or start from an example list).
2. Give the list a name and description.
3. Add words in any of these ways:
   - **Paste**: one word per line (or separated by commas).
   - **Import a file**: `.txt` (one word per line), `.csv` (`word,type,meaning,example,level`, header optional),
     or `.json` (`["apple", …]` or `[{"word":"apple","meaning":"…","example":"…","level":"A1"}]`).
   - **Manual entry** with word type, meaning, example and level.
   Repeats are removed. Words with spaces, numbers, `-` or `'`, or one letter are skipped and listed with the reason.
4. Check the **playability** box: it looks at size, word lengths, short words, letters and crossing chances, and shows
   “This list is small. You may not have many words to play.” when needed.
5. Start a game: on the list card press **Play** (My Words + Easy Words) or **Bonus Words**, or in game setup choose
   Word Level → *Custom* and pick the list and how it is used (**More Rules → Words**):
   - **Only My Words** — only the list's words.
   - **My Words + Easy Words** — the list plus A1–A2 words.
   - **My Words + All Words** — the list plus the whole word list.
   - **Bonus Words** — normal words are allowed; list words give “Target Word!” extra points (amount can be set).
6. Optional **Smart Letter Bag**: in **More Rules → Letters → Letter Bag** choose **Smart** (shown when a list is
   selected). The bag is built from the list's letters **before** the game starts and never changes during the game.
7. Lists can be exported as CSV or JSON from the list card. Meanings you write show on the word cards.

## 9. Board Editor

1. Main menu → **Board Editor** (link under the menu).
2. Choose a board size (9–19).
3. Choose a tool: Normal, Double Letter, Triple Letter, Double Word, Triple Word, Eraser.
4. Click a square, or hold and drag to paint many.
5. Symmetry: No Symmetry, Left and Right, Top and Bottom, Four Sides (same on all four sides).
6. The center star always stays. Set its bonus in **Center Star Bonus**.
7. Undo / Redo, Clear Board, Reset Board (standard layout), Random Board.
8. Name and **Save** the board; you can keep many. **Export** saves a `.json` file; **Import** checks the size,
   square types and format before loading.
9. **Play on This Board** opens game setup with your board selected (Bonus Squares → Custom).

Board file format:

```json
{ "name": "Bonus World", "size": 11, "center": "DW", "squares": ["TW","N","N", "… size×size items: N, DL, TL, DW or TW"] }
```

## 10. Ideas for later

- Learner meanings for the full A2–B1 range (e.g. from an openly licensed learner dictionary) and audio recordings.
- Teacher “class code” to share lists and boards as a link (still no server needed: encode in the URL).
- Playwright end-to-end tests for phones and tablets.
- Online play with a small relay server.
- More computer personalities and a “coach” mode that explains why a move is good.
- Spaced-repetition practice for Word Book words.
- Translations of meanings (UI stays in English).
