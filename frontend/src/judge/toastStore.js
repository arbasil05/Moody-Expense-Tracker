import { getSnapshotUserId, onSnapshotUserChange } from '../core/snapshot.js';
import { getDashboardSummary } from '../hooks/useDashboard.js';
import { getCachedTransactions } from '../pages/Transactions/Transactions.jsx';
import { getMood } from './getMood.js';
import {
  COOLDOWNS, DROPDOWN_EXIT_DELAY, FRENZY_WINDOW, PAGE_SETTLE_DELAY, TOAST_ANCHORS,
  TOAST_CLEARANCE, TOAST_CONTROLS, TOAST_DAILY_CAP, TOAST_GLOBAL_GAP, TOAST_INSET,
  TOAST_MAX_LINE, TOAST_MAX_NUMBER_LINE, TOASTS_ENABLED, toastDuration,
} from './toastConfig.js';
import { TOAST_COPY } from './toastCopy.js';
import { amountToast, pageToast, savedToast } from './toastTriggers.js';

const listeners = new Set();
let owner = null;
let history = {};
let visit;
let current = null;
let dismissal;
let opening;
let pageOpening;
let proposal;
let transition = false;
let dropdownUntil = 0;
let save;
const storageKey = (id) => `expense:toast-limits:${id}`;
const dateKey = (date) => date.toDateString();

if (import.meta.env.DEV) {
  for (const [key, pool] of Object.entries(TOAST_COPY)) {
    for (const text of pool) {
      const example = text.replace(/\{\w+\}/g, '100');
      if (key !== 'stress' && example.length > (/\d/.test(example) ? TOAST_MAX_NUMBER_LINE : TOAST_MAX_LINE)) {
        console.warn('Toast copy exceeds its length limit:', text);
      }
    }
  }
}

export function subscribeToasts(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToast() {
  return current;
}

function publish(value) {
  current = value;
  listeners.forEach((listener) => listener());
}

export function dismissToast() {
  clearTimeout(opening);
  clearTimeout(dismissal);
  clearTimeout(pageOpening);
  pageOpening = undefined;
  opening = undefined;
  proposal = undefined;
  if (current) publish(null);
}

onSnapshotUserChange(() => {
  if (owner) {
    try { localStorage.removeItem(storageKey(owner)); } catch { /* Storage may be unavailable. */ }
  }
  dismissToast();
  owner = null;
  history = {};
  visit = undefined;
  save = undefined;
});

export function startToastTransition() {
  transition = true;
  save = undefined;
  dismissToast();
}

export function endToastTransition() {
  transition = false;
}

export function setToastDropdown(open) {
  dropdownUntil = open ? Infinity : Date.now() + DROPDOWN_EXIT_DELAY;
  dismissToast();
}

function buildContext(details) {
  const now = new Date();
  const summary = details.after ?? getDashboardSummary();
  const before = details.before;
  const beforeMood = before ? getMood({ ...before, now })?.state : null;
  const moodState = summary ? getMood({ ...summary, now }, beforeMood)?.state : null;
  const todayStats = { expenseCount: 0, todaySpend: 0, quipSpend: 0, todayIncome: 0, recentExpenses: 0 };
  let lastTransactionAt = 0;
  for (const row of getCachedTransactions()) {
    if (row.isInitial) continue;
    const loggedAt = Date.parse(row.createdAt || row.date);
    if (loggedAt <= now && loggedAt > lastTransactionAt) lastTransactionAt = loggedAt;
    const isExpense = row.type === 'expense';
    if (isExpense && row.categoryId !== 'medical' && loggedAt <= now && now - loggedAt <= FRENZY_WINDOW) {
      todayStats.recentExpenses += 1;
    }
    if (dateKey(new Date(row.date)) !== dateKey(now)) continue;
    if (isExpense) {
      todayStats.expenseCount += 1;
      todayStats.todaySpend += row.amount;
      if (row.categoryId !== 'medical') todayStats.quipSpend += row.amount;
    } else {
      todayStats.todayIncome += row.amount;
    }
  }
  todayStats.startOfDayBalance = summary?.inHand + todayStats.todaySpend - todayStats.todayIncome;
  return { ...details, page: visit.path, now, summary, moodState, beforeMood, todayStats, lastTransactionAt };
}

function eligible() {
  return TOASTS_ENABLED && visit && TOAST_ANCHORS[visit.path] && !visit.shown &&
    !transition && Date.now() >= dropdownUntil && !document.hidden;
}

function findAnchor(path) {
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop || 0;
  const bottom = top + (viewport?.height ?? window.innerHeight);
  const center = window.innerWidth / 2;
  const halfWidth = Math.min(window.innerWidth * 0.44, 170);
  const selector = TOAST_CONTROLS[path];
  const controls = selector ? [...document.querySelectorAll(selector)]
    .filter((control) => !control.closest('[inert]'))
    .map((control) => control.getBoundingClientRect())
    .filter((rect) => rect.width && rect.height && rect.right > center - halfWidth && rect.left < center + halfWidth)
    : [];
  const preferred = TOAST_ANCHORS[path];
  for (const edge of [preferred, preferred === 'top' ? 'bottom' : 'top']) {
    const limit = edge === 'top' ? top + TOAST_INSET : bottom - TOAST_INSET;
    const start = edge === 'top' ? limit : limit - TOAST_CLEARANCE;
    const end = edge === 'top' ? limit + TOAST_CLEARANCE : limit;
    if (start >= top && end <= bottom && controls.every((rect) => end <= rect.top || start >= rect.bottom)) {
      return { edge, offset: edge === 'top' ? top : Math.max(0, window.innerHeight - bottom) };
    }
  }
  return null;
}

function showProposal() {
  opening = undefined;
  const item = proposal;
  proposal = undefined;
  if (!item || !eligible() || (!item.forced && save?.destination === visit && !save.ready)) return;
  const timestamp = Date.now();
  const day = dateKey(new Date(timestamp));
  const todayCount = history.day === day ? history.count ?? 0 : 0;
  if (!item.forced && (todayCount >= TOAST_DAILY_CAP || timestamp - (history.lastAt || 0) < TOAST_GLOBAL_GAP)) return;
  const anchor = findAnchor(visit.path);
  if (!anchor) return;
  visit.shown = true;
  publish({ ...item, anchor });
  dismissal = setTimeout(dismissToast, toastDuration(item.text));
  if (item.forced) return;
  history = {
    day, count: todayCount + 1, lastAt: timestamp, line: item.text,
    groups: { ...history.groups, [item.group]: timestamp },
  };
  try { localStorage.setItem(storageKey(owner), JSON.stringify(history)); } catch { /* Optional persistence. */ }
}

export function offerToast(kind, details = {}, locationKey = visit?.key) {
  if (!eligible() || visit.key !== locationKey || proposal?.forced) return;
  const context = buildContext(details);
  const now = context.now.getTime();
  const blocked = new Set(Object.keys(COOLDOWNS).filter((group) =>
    now - (history.groups?.[group] || 0) < COOLDOWNS[group]));
  const trigger = kind === 'amount' ? amountToast : kind === 'saved' ? savedToast : pageToast;
  const item = trigger({ ...context, random: Math.random(), blocked, previousLine: history.line });
  if (item && (!proposal || item.priority > proposal.priority)) {
    proposal = { ...item, moodState: context.moodState, path: visit.path, visitKey: visit.key };
  }
  if (proposal && opening === undefined) {
    opening = setTimeout(showProposal, Math.max(0, visit.readyAt - Date.now()));
  }
}

export function setToastVisit(key, path, search) {
  const userId = getSnapshotUserId();
  if (!userId || (visit?.key === key && visit.path === path)) return;
  if (owner !== userId) {
    owner = userId;
    try { history = JSON.parse(localStorage.getItem(storageKey(owner))) || {}; } catch { history = {}; }
  }
  dismissToast();
  transition = false;
  dropdownUntil = 0;
  const from = visit;
  visit = { key, path, readyAt: Date.now() + PAGE_SETTLE_DELAY, shown: false };
  if (save && save.origin === from && save.path === path) save.destination = visit;
  else save = undefined;
  if (!eligible()) return;

  if (import.meta.env.DEV) {
    const params = new URLSearchParams(search);
    const key = params.get('stress') === '1' ? 'stress' : params.get('toast');
    if (key && Object.hasOwn(TOAST_COPY, key)) {
      const context = buildContext({});
      proposal = {
        key, text: TOAST_COPY[key][0].replace(/\{\w+\}/g, '48'), forced: true,
        moodState: context.moodState, path, visitKey: visit.key,
      };
      opening = setTimeout(showProposal, PAGE_SETTLE_DELAY);
      return;
    }
  }
  if (save?.ready) offerToast('saved', save.ready);
  if (path !== '/analytics') {
    pageOpening = setTimeout(() => offerToast('page', {}, key), PAGE_SETTLE_DELAY);
  }
}

export function prepareSaveToast(path) {
  if (!TOAST_ANCHORS[path] || !visit) return () => {};
  const attempt = { origin: visit, path };
  save = attempt;
  return (details) => {
    if (save !== attempt || document.hidden) return;
    if (!details) {
      save = undefined;
      if (attempt.destination === visit) offerToast('page');
      return;
    }
    attempt.ready = details;
    if (attempt.destination === visit) offerToast('saved', details);
  };
}
