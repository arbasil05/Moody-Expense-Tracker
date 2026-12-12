export const RUNWAY_THRESHOLDS = [
  ['panic', 0], ['worried', 0.4], ['slipping', 0.7], ['fine', 1], ['smug', 1.5],
];
export const HYSTERESIS = 0.05;
export const MIN_BURN_DAYS = 3;
export const CRITICAL_RUNWAY_DAYS = 1;
export const CRITICAL_EXIT_DAYS = 1.1;
export const MAX_LINE_CHARS = 28;
export const MAX_SPENT_LINE_CHARS = 18;
export const LABEL_TRANSITION = { duration: 0.25 };
export const LABEL_OFFSET = 6;
export const GLOW_TRANSITION = { duration: 0.8 };
export const GLOW_SCALE = 1.06;
export const GLOW_OPACITY = 0.3;
export const JITTER_PERIOD_X = '1.9s';
export const JITTER_PERIOD_Y = '2.3s';
export const SOFT_RED = '#e0a0a5';
export const CRITICAL_DRAIN = 0.15;
export const BROKE_DRAIN = 0.25;
export const STATIC_EFFECT_STRENGTH = 0.6;
export const TWITCH_DELAY = [5000, 9000];
export const TWITCH_DISTANCE = 3;
export const TWITCH_DURATION = 0.12;
export const FLICKER_PERIOD = '8s';
export const FLICKER_OPACITY = 0.8;
export const HAPTICS_ENABLED = true;
export const LOW_BALANCE_HAPTIC = [40, 60, 40];

export const MOODS = {
  untouched: { color: '#233967', period: 9, jitter: 0 },
  smug: { color: '#14564e', period: 8, jitter: 0 },
  fine: { color: '#1e2a5a', period: 7, jitter: 0 },
  slipping: { color: '#5b3c17', period: 5, jitter: 0.5 },
  worried: { color: '#623019', period: 4, jitter: 0.8 },
  panic: { color: '#6a252a', period: 2.4, jitter: 1.2, edge: '#46171d', edgeAlpha: 0.2, edgePeriod: 2.4 },
  critical: {
    color: '#681b27', period: 2.4, jitter: 1.5, edge: '#57131e', edgeAlpha: 0.45,
    edgePeriod: 1.3, drain: CRITICAL_DRAIN, severe: true,
  },
  broke: {
    color: '#45282f', period: 3.5, jitter: 1.5, edge: '#4c2a2f', edgeAlpha: 0.55,
    edgePeriod: 3, drain: BROKE_DRAIN, severe: true,
  },
};
