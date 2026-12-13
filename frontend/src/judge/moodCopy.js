import { MAX_LINE_CHARS, MAX_SPENT_LINE_CHARS } from './moodConfig.js';

const lines = {
  overdrawn: [
    'RIP, dear wallet.', 'The budget flatlined.', 'In memory of your balance.',
    'A moment for the wallet.', 'Here lies the budget.',
  ],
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
  critical: [
    'Down to loose change.', 'The wallet is a museum.', 'Check the sofa cushions.',
    'Your balance needs a hug.', 'Survival mode: activated.', 'Even the ATM looks away.',
    'Dinner is a rumour now.', 'Pray for a UPI refund.', 'Chai or bus fare. Pick one.',
  ],
  broke: [
    "Well. That's all of it.", 'Empty. Time to regroup.', 'The wallet has left.',
    'Zero left. It happens.', 'Out of money. Not of hope.', 'Rock bottom has Wi-Fi.',
    'Time for a fresh start.', 'No more. Plan the reset.',
  ],
};

const spentLines = {
  overdrawn: ['gone too soon.', 'laid to rest.', 'dearly departed.', 'spent to the end.'],
  untouched: ['spent: nothing.', 'zero. suspicious.', 'untouched.', 'not a paisa.', 'spent: allegedly.'],
  smug: ['spent. tastefully.', 'spent. gracefully.', 'a rounding error.', 'spent. on purpose.', 'spent. barely.', 'spent. wisely.'],
  fine: ['spent. normally.', 'spent. as you do.', 'spent. no drama.', 'spent. reasonably.', 'spent. calmly.'],
  slipping: ['spent. already.', 'gone. casually.', 'slipping away.', 'spent. quickly.', 'spent. again.'],
  worried: ['gone. just gone.', 'evaporated.', 'spent. ouch.', 'melted away.', 'spent. gulp.'],
  panic: ['gone.', 'obliterated.', 'vaporised.', 'incinerated.', 'gone. poof.', 'spent. all of it.', 'wiped out.', 'annihilated.'],
  critical: ['gone. all of it.', 'obliterated.', 'vaporised.', 'turned to dust.', 'burnt to ash.', 'gone. forever.', 'devoured.', 'nuked.'],
  broke: ['all gone.', 'spent. everything.', 'gone. completely.', 'spent to zero.', 'nothing left.', 'gone. every bit.', 'emptied out.'],
};

if (import.meta.env.DEV) {
  for (const line of Object.values(lines).flat()) {
    if (line.length > 30 || /\d/.test(line)) console.warn('Invalid Home mood line:', line);
  }
  for (const line of Object.values(spentLines).flat()) {
    if (line.length > MAX_SPENT_LINE_CHARS || /\d/.test(line)) console.warn('Invalid Home spent line:', line);
  }
}

let previous;

function pickLine(lines, previousLine, maxLength) {
  const pool = lines.filter((line) => line.length <= maxLength && line !== previousLine);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function pickMoodCopy(state, total) {
  if (!state) return null;
  if (previous?.state === state && previous.total === total) return previous;
  previous = {
    state,
    total,
    top: pickLine(lines[state], previous?.top, MAX_LINE_CHARS),
    spent: pickLine(spentLines[state], previous?.spent, MAX_SPENT_LINE_CHARS),
  };
  return previous;
}
