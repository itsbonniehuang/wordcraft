// What the computer says. Personality only changes words on screen, never how it plays.
import type { Difficulty, PlayerSetup } from '../types';

export const COMPUTERS: Record<Difficulty, { name: string; level: string; text: string; icon: string; personality: string }> = {
  easy: { name: 'Buddy', level: 'Easy — Beginner', text: 'Short and easy words. Great for new players.', icon: 'heart', personality: 'friendly' },
  normal: { name: 'Sunny', level: 'Normal — Learner', text: 'Common words and simple moves.', icon: 'sun', personality: 'cheerful' },
  hard: { name: 'Clever', level: 'Hard — Word Master', text: 'Longer words and smarter moves.', icon: 'bolt', personality: 'calm' },
  expert: { name: 'Ace', level: 'Expert — Champion', text: 'Our strongest player. Ready for a challenge?', icon: 'crown', personality: 'proud' },
};

export const PERSONALITIES: { id: string; name: string }[] = [
  { id: 'friendly', name: 'Friendly' },
  { id: 'cheerful', name: 'Cheerful' },
  { id: 'calm', name: 'Calm' },
  { id: 'proud', name: 'Proud' },
  { id: 'quiet', name: 'Quiet' },
];

const LINES: Record<string, Record<string, string[]>> = {
  friendly: {
    thinking: ['Hmm, let me see...', 'I am looking at my letters...', 'Give me a moment!'],
    play: ['I can play {w}!', 'How about {w}?', '{w}! Your turn.'],
    exchange: ['I need new letters.', 'Let me change some letters.'],
    pass: ['I will skip this turn.', "I can't find a word. Your turn!"],
  },
  cheerful: {
    thinking: ['Ooh, what can I make?', 'Thinking happy thoughts...', 'Let me find a fun word!'],
    play: ['Yay, {w}!', 'I found {w}!', 'Here is {w}. Fun!'],
    exchange: ['New letters, please!', 'Time for new letters!'],
    pass: ['I will skip. Good luck!', 'No word for me this time!'],
  },
  calm: {
    thinking: ['The computer is thinking...', 'Let me think.', 'Looking at the board...'],
    play: ['I will play {w}.', '{w}.', 'My word is {w}.'],
    exchange: ['I will change some letters.'],
    pass: ['I will skip my turn.'],
  },
  proud: {
    thinking: ['Let me find the best move...', 'Watch this...', 'Thinking...'],
    play: ['{w}! Try to beat that.', 'Nice square for {w}.', '{w}. Good one, right?'],
    exchange: ['A small change. I will be back.'],
    pass: ['I will wait.'],
  },
  quiet: {
    thinking: ['...'],
    play: ['{w}.'],
    exchange: ['(changed letters)'],
    pass: ['(skipped)'],
  },
};

export function personalityLine(p: Pick<PlayerSetup, 'personality' | 'difficulty'>, kind: 'thinking' | 'play' | 'exchange' | 'pass', word?: string): string {
  const id = p.personality ?? COMPUTERS[p.difficulty ?? 'normal'].personality;
  const set = LINES[id] ?? LINES.friendly;
  const opts = set[kind];
  const line = opts[Math.floor(Math.random() * opts.length)];
  return line.replace('{w}', word ?? '');
}
