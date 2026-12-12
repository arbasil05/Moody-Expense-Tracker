import { MAX_LINE_CHARS } from './moodConfig.js';

const lines = {
  untouched: [
    'Nothing yet. Suspicious.', 'A spotless start. So far.', 'Wallet untouched. Show-off.',
    'Zero damage. For now.', "Clean slate. Don't ruin it.", 'Suspiciously quiet today.',
    'Not a rupee gone. Yet.',
  ],
  smug: [
    'Look at you, being rich.', 'Financially smug today.', 'Treasurer energy. Respect.',
    'Careful, you might retire.', 'Frugal and proud of it.', 'Money is behaving. Barely.',
    'Your wallet sends thanks.', "Smooth. Don't get cocky.",
  ],
  fine: [
    'Right on track. Boring.', 'Doing fine. Suspiciously.', 'Average. Congratulations.',
    'Nothing to see here.', 'Stable. Almost adult.', 'Adulting, reasonably well.',
    'Not bad. Not great.', 'Steady as a lazy river.',
  ],
  slipping: [
    'The spending has begun.', 'Pace is getting spicy.', 'Is that a leak? Hmm.',
    "You're drifting. Gently.", 'Treat yourself less. Maybe.', 'Wallet raises an eyebrow.',
    'Slow down, big spender.', "Month's long. Wallet's not.",
  ],
  worried: [
    "This pace won't last.", 'The math is not mathing.', 'Payday feels very far.',
    'Your wallet is sweating.', 'Bold strategy, this one.', 'Maybe skip the extras.',
    'We need to talk. Gently.', 'Plot twist: month is long.',
  ],
  panic: [
    'Noodles season begins.', 'Bold of you to keep going.', 'Wallet files a complaint.',
    'This is a cry for help.', 'Money is leaving the chat.', 'Brave. Very brave.',
    'Remember, rice is cheap.', 'The month is winning.',
  ],
  broke: [
    "Well. That's all of it.", 'Empty. Time to regroup.', 'The wallet has left.',
    'Zero left. It happens.', 'Out of money. Not of hope.', 'Rock bottom has Wi-Fi.',
    'Time for a fresh start.', 'No more. Plan the reset.',
  ],
};

if (import.meta.env.DEV) {
  for (const line of Object.values(lines).flat()) {
    if (line.length > 30 || /\d/.test(line)) console.warn('Invalid Home mood line:', line);
  }
}

let previous;

export function pickMoodLine(state, total) {
  if (!state) return null;
  if (previous?.state === state && previous.total === total) return previous.line;
  const pool = lines[state].filter((line) => line.length <= MAX_LINE_CHARS && line !== previous?.line);
  const line = pool[Math.floor(Math.random() * pool.length)];
  previous = { state, total, line };
  return line;
}
