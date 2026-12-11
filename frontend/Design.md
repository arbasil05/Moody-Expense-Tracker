# Design.md

Working title: Expense Tracker (name TBD)
Platform: Android-first, React frontend (PWA or wrapped with Capacitor)
Status: design phase

---

## 1. Concept

An expense tracker that judges you. The Home screen reacts to how you spend: the text, the glow and the motion change with your spending, so the app has a personality instead of just showing numbers.

One-line pitch: *an expense tracker with opinions.*

## 2. Design principles

1. **Home stays simple.** Three lines of text, one dominant number. Anything extra is quiet or appears only when relevant.
2. **Swipe-only navigation.** No bottom nav bar, no tab bar. Every screen is one gesture from Home.
3. **Judge the spending, not the person.** Sarcasm targets patterns (repeat merchants, late-night orders), never the user.
4. **Never judge essentials.** Rent, bills, medicine and fees are exempt.
5. **Local-first.** No account required. Data stays on the device.
6. **Motion carries meaning.** Animation shows where you are and how you're doing. No decorative effects.

## 3. Navigation model

Home is the center. Swipes connect Home, Transactions, Analytics and Add through liquid-swipe transitions.

| Page | Finger direction | Destination |
|---|---|---|---|
| Home | Up | Add |
| Home | Left | Transactions |
| Home | Right | Analytics |
| Transactions | Right | Home |
| Analytics | Left | Home |
| Add | Down | Home |

Other gestures:
- **Tap amount:** cycle view (spent, left, today). Remember the last choice.
- **Long-press amount:** privacy blur.
- **Tap does not navigate anywhere.** Navigation is swipe-only.

Discoverability: faint edge handles (tiny pills) on swipeable edges that fade after a few seconds. No nav bar means these are the only hint.

## 4. Visual system

### Color
| Token | Value | Use |
|---|---|---|
| bg-home | `#0B1220` | Home background |
| glow-calm | `#1E2A5A` (30% opacity) | Home radial glow, on track |
| surface-light | `#F8FAFC` | Transactions, Add, Analytics, Settings |
| text-primary-dark | `#0B1220` | Text on light screens |
| text-primary-light | `#FFFFFF` | Amount on Home |
| text-muted-1 | `#94A3B8` | "You've spent" |
| text-muted-2 | `#64748B` | "₹7,600 in hand"; positive month income follows in green |
| accent | `#4F46E5` | Selection, current period |
| chart-teal | `#14B8A6` | Chart segment |
| chart-amber | `#F59E0B` | Chart segment |
| chart-slate | `#94A3B8` | Chart segment |
| income-accent | `#10B981` | Add screen, income mode, and positive month income |

### Typography
Modern geometric sans-serif (Inter or Plus Jakarta Sans).
- Amount: about 64px, extra bold, tight letter spacing
- Small lines: about 16px, regular, slight letter spacing
- Page titles on light screens: bold, dark navy

### Style rules
- Flat and minimal. No cards, no boxes, no shadows.
- Gradients only for the Home glow and background previews.
- Hairline dividers instead of containers.
- Generous empty space around text.
- No icons in screen bodies. No bottom bar.

## 5. Screens

### 5.1 Home
Centered, three lines:
1. "You've spent" (small, muted)
2. "₹12,400" (large, white, dominant)
3. "₹7,600 in hand · +₹150 this month" (small, muted; hide the month income when zero)

Additions, all quiet:
- Tiny month label at top center
- Edge handles (fade out)

Appear only when relevant:
- "2 to review" dot for auto-captured items needing a category
- "Added ₹250 · Undo" toast for about 4 seconds after saving

Do not add: progress bars, rings, charts, or a recent transactions list.

### 5.2 Transactions
- Light background, title "Transactions"
- Rows grouped by day under small gray headers, no cards
- Each row: round icon, merchant, date, amount right-aligned
- Swipe row left to delete, right to edit
- Recurring payments flagged with a quiet line

### 5.3 Add
- Top: segmented toggle "Expense | Income"
- Center: very large amount, custom big numpad (no system keyboard)
- Category chips in one row, then an underlined note field
- Full-width Save button
- Accent color changes with mode (navy for expense, green for income)
- Expenses are allowed with no income logged

### 5.4 Analytics
- Bold title, segmented Week / Month / Year control, and centered period label
- Large multicolor donut with a prominent total, followed by compact category rows with percentages and amounts
- Chevron buttons browse the selected range's previous and current periods
- Tap the animated range labels or pinch to change Week / Month / Year

### 5.5 Settings / Backgrounds
- Background grid (3x2), selected one has an indigo ring
- Preferences as simple label/value rows: monthly budget, currency, dark overlay
- Tone setting: Off, Playful, Savage
- Judge voice selection (later)
- Optional opening balance

## 6. Transition spec (liquid swipe)

Each swipe has three coupled parts, all driven by one progress value (0 to 1):

1. **Gesture:** track drag along the swipe axis and the finger position on the cross axis.
2. **Mask:** the destination page is revealed through a path whose bezier bulge grows with progress and is centered on the finger's cross-axis position.
3. **Fade:** Home text opacity and offset are tied to progress.

Reference states (right-to-left example):

| Progress | Curve | Home text |
|---|---|---|
| 0% | None | 100% |
| 25% | Small rounded bulge at finger height | about 75% |
| 50% | Large smooth curve, about half the screen | about 40%, shifted away |
| 80% | Wide, almost flat, thin strip of Home left | about 10% |
| 100% | Destination fully shown | gone |

Behavior:
- Past a threshold, the transition snaps open; below it, it springs back.
- Light haptic tick when crossing the threshold.
- After saving on Add, the animation reverses to Home.
- Respect reduced-motion settings.

## 7. The Judge (core feature)

The Home text, glow and motion react to spending.

### 7.1 Mood
Computed from spending pace:

```
pace = (spent / budget) / (day / daysInMonth)
over   : spent > budget
panic  : pace > 1.6
ahead  : pace > 1.2
calm   : otherwise
```

Add hysteresis so the mood doesn't flip around a threshold.

| Mood | Glow | Motion | Example label |
|---|---|---|---|
| calm | `#1E2A5A` | none | "You've spent" |
| ahead | `#78490F` | none | "Bold strategy." |
| panic | `#7F1D1D` | slow pulse, slight jitter | "Wow. You've spent" |
| over | `#991B1B` | pulse, jitter, tilt | "Great job. Over by" |

Values above are starting points to tune.

### 7.2 Triggers
- Pace vs. days elapsed
- Repeat merchant ("Swiggy. Again. That's 4 this week.")
- Late-night spending
- Big single spend
- Many tiny spends
- No-spend day
- Under-budget streaks
- Payday
- Month end

### 7.3 Voice and copy
- One consistent personality (disappointed parent, sarcastic friend, or tired accountant), selectable later.
- 8 to 10 lines per state, rotated, never repeating back-to-back.
- Callbacks to past behavior ("Last month you said you'd cut down on delivery").
- Reaction line when an expense is saved.
- Praise is rarer and warmer than mockery.

### 7.4 Verdicts (shareable)
- Monthly title (e.g. "Chai Enthusiast", "Financial Arsonist")
- Letter grade
- Screenshot-ready verdict card

### 7.5 Guardrails
- Tone setting: Off, Playful, Savage. Off returns calm visuals and neutral labels.
- Only judge discretionary categories.
- No judging on income, Analytics, debt, or negative balance.
- Return to calm immediately when the user gets back on track.

## 8. Features and release plan

| Module | Contents |
|---|---|
| 1. Core tracking | Add/edit/delete, categories, budget, local storage |
| 2. Navigation | Four liquid swipes, haptics, spring-back, edge hints |
| 3. Home | Three-line layout, tap cycle, privacy blur, status line |
| 4. Judge | Moods, triggers, copy, tone setting |
| 5. Insights | Analytics, date ranges, recurring detection |
| 6. Smart capture | Type-to-add, voice, notification auto-capture, widget, shortcut |
| 7. Personalization | Backgrounds, currency, judge voice |
| 8. Virality | Monthly title, grade, share card |
| 9. Data and trust | CSV export, backup, onboarding |

Dependencies: Module 1 first. Modules 2 and 3 in parallel after 1. Module 4 needs 1 and 3. Modules 5 and 8 need 1 (8 also needs 4). Module 6 needs only 1.

Release order:
- **v1:** modules 1, 2, 3
- **v1.5:** module 4
- **v2:** modules 5, 8, 9
- **v3:** module 6 auto-capture (needs native layer)

## 9. Onboarding

First login asks "How much do you have right now?" and saves a positive amount as an "Opening balance" income transaction marked initial. Zero or "Skip for now" creates no transaction. Existing opening balances migrate once to a backdated initial transaction, then the legacy field is removed.

Home's Left view is all income (including the initial transaction) minus all expenses. The initial transaction is excluded from income analytics, comparisons, and transaction statistics.

## 10. Technical notes

- **Stack:** React. Animation via CSS variables and keyframes for mood effects, a spring library for gestures and release.
- **Liquid swipe:** one reusable component configured by direction and destination.
- **Mood:** derived, never stored. Compute from `spent`, `budget` and date; choose copy once per app open or save, not per render.
- **Notification reading:** not possible in a pure PWA. Requires Capacitor with a native plugin, React Native, or native Android (`NotificationListenerService`).
- **Fallbacks without native:** Web Share Target, home screen shortcuts, paste-to-parse.

Suggested structure:

```
src/
  core/        db, store, selectors
  judge/       mood, moods, triggers, copy, verdict
  nav/         LiquidSwipe, routes
  screens/     Home, Transactions, Add, Analytics, Settings
  capture/     parser, bridge
  ui/          theme, Amount, Numpad, Chart
  onboarding/
  export/
```

Dependency rules: `screens` may use `core`, `judge`, `ui`, `nav`. `judge` uses `core/selectors` only. `core` imports nothing else. `capture` writes to `core` only.

## 11. Open questions

- App name
- Judge voice: single fixed voice or user-selectable
- Exact mood thresholds and glow values after testing with real spending
- Which categories count as essential by default
- Income accent color
- Final stack decision: PWA with Capacitor vs. React Native
