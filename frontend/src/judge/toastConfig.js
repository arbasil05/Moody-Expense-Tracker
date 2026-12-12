export const TOASTS_ENABLED = true;
export const TOAST_DAILY_CAP = 8;
export const TOAST_GLOBAL_GAP = 20_000;
export const PAGE_SETTLE_DELAY = 400;
export const AMOUNT_DEBOUNCE = 600;
export const DROPDOWN_EXIT_DELAY = 180;
export const TOAST_EXIT = 0.18;
export const TOAST_ENTER_Y = 12;
export const TOAST_EXIT_Y = 6;
export const TOAST_INSET = 20;
export const TOAST_CLEARANCE = 72;
export const TOAST_MAX_LINE = 44;
export const TOAST_MAX_NUMBER_LINE = 48;
export const DAY = 86_400_000;
export const FRENZY_WINDOW = 7_200_000;
export const FRENZY_COUNT = 3;
export const BIG_SPEND_SHARE = 0.25;
export const HALF_BALANCE_SHARE = 0.5;
export const CATEGORY_SHARE = 0.4;
export const TOAST_ANCHORS = {
  '/add': 'top',
  '/transactions': 'bottom',
  '/analytics': 'bottom',
  '/settings': 'bottom',
};
export const TOAST_CONTROLS = {
  '/add': '.add-page:not([inert]) .add-content',
  '/transactions': '.transactions-page :is(button, input, [role="button"], [role="checkbox"])',
  '/analytics': '.analytics-page :is(button, [role="button"], [role="checkbox"])',
};
const MINUTE = 60_000;
export const COOLDOWNS = {
  addMood: 10 * MINUTE, addLate: 60 * MINUTE, addQuiet: DAY,
  transactions: 15 * MINUTE, analytics: 15 * MINUTE, settings: 60 * MINUTE,
  expense: 5 * MINUTE, income: 5 * MINUTE, edit: 30 * MINUTE,
};

export function toastDuration(text) {
  return Math.max(2800, Math.min(5000, 2200 + 45 * text.length));
}
