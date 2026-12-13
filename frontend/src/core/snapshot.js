export const SNAPSHOT_VERSION = 3;
const accountKey = 'expense:snapshot:account';
const summaryKey = (id) => `expense:snapshot:home:${id}`;
const recurringKey = (id) => `expense:snapshot:recurring:${id}`;
const accountListeners = new Set();
let activeId = null;
let database;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The app can still use its memory cache when storage is unavailable.
  }
}

function unpack(record, userId) {
  return record?.version === SNAPSHOT_VERSION && record.userId === userId
    ? record.value : null;
}

function transactionStorage(mode, operation) {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('expense-snapshots', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('transactions');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database.then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction('transactions', mode);
    const request = operation(transaction.objectStore('transactions'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  }));
}

export function getSnapshotUserId() {
  return activeId;
}

export function onSnapshotUserChange(listener) {
  accountListeners.add(listener);
}

export function readHomeSnapshot(userId = activeId) {
  const summary = userId ? unpack(read(summaryKey(userId)), userId) : null;
  return summary?.spentByPeriod ? summary : null;
}

export function readSnapshotAccount() {
  const record = read(accountKey);
  return record?.version === SNAPSHOT_VERSION && typeof record.userId === 'string' &&
    readHomeSnapshot(record.userId) ? { id: record.userId, onboarded: true } : null;
}

export function setSnapshotAccount(user) {
  const next = user?.id ?? null;
  const previous = activeId ?? read(accountKey)?.userId;
  if (previous && previous !== next) {
    write(summaryKey(previous), null);
    write(recurringKey(previous), null);
    transactionStorage('readwrite', (store) => store.delete(previous)).catch(() => {});
  }
  write(accountKey, user?.onboarded && next ? { version: SNAPSHOT_VERSION, userId: next } : null);
  if (activeId !== next) {
    activeId = next;
    accountListeners.forEach((listener) => listener());
  }
}

export function readRecurringSnapshot(userId) {
  return unpack(read(recurringKey(userId)), userId);
}

export function writeRecurringSnapshot(userId, value) {
  if (userId === activeId) {
    write(recurringKey(userId), { version: SNAPSHOT_VERSION, userId, value });
  }
}

export function writeHomeSnapshot(value) {
  if (activeId) write(summaryKey(activeId), { version: SNAPSHOT_VERSION, userId: activeId, value });
}

export async function readTransactionSnapshot(userId) {
  const record = await transactionStorage('readonly', (store) => store.get(userId));
  return unpack(record, userId);
}

export function writeTransactionSnapshot(value) {
  const userId = activeId;
  if (userId) {
    transactionStorage('readwrite', (store) =>
      store.put({ version: SNAPSHOT_VERSION, userId, value }, userId)).catch(() => {});
  }
}
