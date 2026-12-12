import { onSnapshotUserChange } from './snapshot.js';

let inFlight = 0;
let revision = 0;
let account = 0;
let error = '';
const listeners = new Set();

onSnapshotUserChange(() => {
  account += 1;
  revision += 1;
  inFlight = 0;
  setSaveError('');
});

export function beginTransactionWrite() {
  const owner = account;
  revision += 1;
  inFlight += 1;
  return {
    isCurrent: () => account === owner,
    finish: () => account === owner && --inFlight === 0,
  };
}

export function transactionReadRevision() {
  return inFlight ? null : revision;
}

export function subscribeSaveError(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSaveError() {
  return error;
}

export function setSaveError(message) {
  error = message;
  listeners.forEach((listener) => listener());
}

export function applyChange(summary, { previous, next }, monthStart) {
  function contribution(transaction) {
    const amount = transaction?.amount ?? 0;
    const income = transaction?.type === 'income';
    const inMonth = transaction && !transaction.isInitial && new Date(transaction.date) >= new Date(monthStart);
    return {
      inHand: income ? amount : -amount,
      spentThisMonth: inMonth && !income ? amount : 0,
      incomeThisMonth: inMonth && income ? amount : 0,
    };
  }

  const old = contribution(previous);
  const current = contribution(next);
  return {
    ...summary,
    inHand: summary.inHand + current.inHand - old.inHand,
    spentThisMonth: summary.spentThisMonth + current.spentThisMonth - old.spentThisMonth,
    incomeThisMonth: summary.incomeThisMonth + current.incomeThisMonth - old.incomeThisMonth,
    hasTransactions: summary.hasTransactions || Boolean(next && !previous),
  };
}
