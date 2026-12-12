import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AnimatedSegmentedControl } from '../../components/ui/AnimatedSegmentedControl.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Add } from '../Add/Add.jsx';
import { Home } from '../Home/Home.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import { getCategory } from '../../ui/categories.js';
import { getPaymentMethod } from '../../ui/paymentMethods.js';
import { PaymentMethodIcon } from '../../components/ui/PaymentMethodIcon.jsx';
import { TransactionSaveError } from '../../components/transactions/TransactionSaveError.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { transactionReadRevision } from '../../core/transactionWrites.js';
import {
  getSnapshotUserId, onSnapshotUserChange, readTransactionSnapshot, writeTransactionSnapshot,
} from '../../core/snapshot.js';
import './Transactions.css';

const PAGE_SIZE = 15;
const LOAD_MORE_DISTANCE = 160;

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expenses' },
  { value: 'income', label: 'Income' },
];
const SEARCH_SPRING = { type: 'spring', stiffness: 420, damping: 26 };
const SEARCH_CLOSE_SPRING = { type: 'spring', stiffness: 420, damping: 36 };
let pendingUpdatedTransactionId = null;

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

let transactionCache = null;
let pending = null;
let stale = true;
let requestVersion = 0;
const listeners = new Set();
let accountVersion = 0;
let changesDuringHydration = null;

function resetTransactionCache() {
  const version = ++accountVersion;
  const userId = getSnapshotUserId();
  pendingUpdatedTransactionId = null;
  invalidateTransactions();
  transactionCache = null;
  changesDuringHydration = userId ? [] : null;
  listeners.forEach((listener) => listener());
  if (!userId) return;
  readTransactionSnapshot(userId).catch(() => null).then((cached) => {
    if (version !== accountVersion || !changesDuringHydration) return;
    const changes = changesDuringHydration;
    changesDuringHydration = null;
    if (changes.length) {
      const transactions = (cached?.transactions ?? []).slice(0, PAGE_SIZE);
      for (const [previousId, transaction] of changes) replaceRow(transactions, previousId, transaction);
      publishTransactionCache({ transactions });
      writeTransactionSnapshot({ transactions: transactions.slice(0, PAGE_SIZE) });
    } else if (cached && !transactionCache) {
      transactionCache = { transactions: cached.transactions.slice(0, PAGE_SIZE) };
      listeners.forEach((listener) => listener());
    }
  });
}
onSnapshotUserChange(resetTransactionCache);
if (getSnapshotUserId()) resetTransactionCache();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return transactionCache;
}

export function getCachedTransactions() {
  return transactionCache?.transactions ?? [];
}

function publishTransactionCache(next) {
  transactionCache = next;
  stale = false;
  requestVersion += 1;
  pending = null;
  listeners.forEach((listener) => listener());
}

function replaceRow(transactions, previousId, transaction) {
  const index = previousId ? transactions.findIndex((item) => item.id === previousId) : -1;
  if (index >= 0) transactions.splice(index, 1, ...(transaction ? [transaction] : []));
  else if (transaction) {
    transactions.unshift(transaction);
    transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
  }
}

export function updateCachedTransaction(previousId, transaction) {
  const transactions = [...(transactionCache?.transactions ?? [])];
  replaceRow(transactions, previousId, transaction);
  publishTransactionCache({ ...transactionCache, transactions });
  if (changesDuringHydration) changesDuringHydration.push([previousId, transaction]);
  else writeTransactionSnapshot({ transactions: transactions.slice(0, PAGE_SIZE) });
  return transactions.length;
}

export function markTransactionUpdated(transactionId) {
  pendingUpdatedTransactionId = transactionId;
}

export function invalidateTransactions() {
  stale = true;
  requestVersion += 1;
  pending = null;
}

export function prefetchTransactions({ force = false } = {}) {
  if (!force && !stale && transactionCache) return Promise.resolve();
  return fetchTransactionPage(1);
}

function fetchTransactionPage(page) {
  const revision = transactionReadRevision();
  if (!getSnapshotUserId() || revision === null) return Promise.resolve();
  if (pending) return pending;
  const version = requestVersion;
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
    sortBy: 'date',
    sortOrder: 'desc',
  });

  pending = fetch(`${baseUrl}/transactions?${params}`, { credentials: 'include' })
    .then(async (response) => {
      if (!response.ok) throw new Error('Could not load transactions');
      const { data } = await response.json();
      if (version !== requestVersion || transactionReadRevision() !== revision) return;

      const rows = page === 1 ? [] : transactionCache.transactions;
      const seen = new Set(rows.map((row) => row.id));
      transactionCache = {
        transactions: [...rows, ...data.transactions.filter((row) => !seen.has(row.id))],
        nextPage: page < data.pagination?.totalPages ? page + 1 : null,
      };
      if (page === 1) {
        changesDuringHydration = null;
        writeTransactionSnapshot({ transactions: transactionCache.transactions });
      }
      stale = false;
      listeners.forEach((listener) => listener());
    })
    .finally(() => { if (version === requestVersion) pending = null; });
  return pending;
}

function CategorySymbol({ icon, name }) {
  const symbols = {
    utensils: (
      <>
        <path d="M7 3v7M5 3v4a2 2 0 0 0 4 0V3M7 7v14" />
        <path d="M16 3v18M16 3c-2 2-3 5-3 8h3" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="14" rx="2" />
        <path d="M3 9h18M16 14h2" />
        <path d="M6 6V4a1 1 0 0 1 1-1h11" />
      </>
    ),
    car: (
      <>
        <path d="m5 11 1.5-5h11l1.5 5" />
        <path d="M4 11h16l1 3v5h-3v-2H6v2H3v-5l1-3Z" />
        <path d="M6 14h2M16 14h2" />
      </>
    ),
    'shopping-bag': (
      <>
        <path d="M4 8h16l-1 13H5L4 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </>
    ),
    stethoscope: (
      <>
        <path d="M6 3v5a4 4 0 0 0 8 0V3" />
        <path d="M6 3H4v2h2M14 3h2v2h-2M10 12v2a4 4 0 0 0 8 0v-1" />
        <circle cx="18" cy="11" r="2" />
      </>
    ),
    receipt: (
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6" />
      </>
    ),
    'briefcase': (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2" />
      </>
    ),
    'credit-card': (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h3" />
      </>
    ),
    film: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4" />
      </>
    ),
    'heart-pulse': (
      <>
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
        <path d="M3 12h4l2-3 3 6 2-3h7" />
      </>
    ),
    'graduation-cap': (
      <>
        <path d="m2 10 10-5 10 5-10 5-10-5Z" />
        <path d="M6 12v5c3.5 2.5 8.5 2.5 12 0v-5M22 10v6" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
      </>
    ),
    sparkles: (
      <>
        <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1 1-2.5ZM5 3l.8 2.2L8 6l-2.2.8L5 9l-.8-2.2L2 6l2.2-.8L5 3Z" />
      </>
    ),
    'circle-ellipsis': (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="8" cy="12" r=".7" fill="currentColor" />
        <circle cx="12" cy="12" r=".7" fill="currentColor" />
        <circle cx="16" cy="12" r=".7" fill="currentColor" />
      </>
    ),
    laptop: (
      <>
        <rect x="4" y="4" width="16" height="12" rx="1.5" />
        <path d="M2 20h20l-2-4H4l-2 4Z" />
      </>
    ),
    'building-2': (
      <>
        <path d="M3 21h18M5 21V5l7-3v19M19 21V9l-7-4M8 8v.1M8 12v.1M8 16v.1M15 12v.1M15 16v.1" />
      </>
    ),
    'trending-up': (
      <>
        <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />
      </>
    ),
    gift: (
      <>
        <path d="M20 12v10H4V12M2 7h20v5H2zM12 7v15" />
        <path d="M12 7H7.5a2.5 2.5 0 1 1 2.5-2.5V7ZM12 7h4.5a2.5 2.5 0 1 0-2.5-2.5V7Z" />
      </>
    ),
  };
  const symbol = symbols[icon];

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {symbol || <text x="12" y="16" textAnchor="middle" fill="currentColor" stroke="none">{name.charAt(0).toUpperCase()}</text>}
    </svg>
  );
}

function formatTime(transaction) {
  const timestamp = new Date(transaction.createdAt || transaction.date);
  return timestamp.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function signedAmount(amount, type) {
  const value = currencyFormatter.format(amount / 100);
  return type === 'income' ? `+${value}` : `−${value}`;
}

export function Transactions({ preview = false }) {
  const { sessionReady } = useAuth();
  const data = useSyncExternalStore(subscribe, getSnapshot);
  const [today] = useState(() => new Date());
  const [filter, setFilter] = useState('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [openingTransaction, setOpeningTransaction] = useState(null);
  const [highlightedTransactionId, setHighlightedTransactionId] = useState(null);
  const searchInputRef = useRef(null);
  const searchButtonRef = useRef(null);
  const searchHistoryEntry = useRef(false);
  const highlightTimerRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const { gestureProps, contentStyle, overlay, isAnimatingRef, movedRef, openAdd } = useSwipeUp(
    swipeRoutes['/transactions'], preview ? {} : {
      '/': <Home preview />,
      '/add': <Add preview previewTransaction={openingTransaction} />,
    },
    { blockSelector: '.transactions-search-input' },
  );

  useEffect(() => {
    if (!searchOpen) return undefined;
    searchInputRef.current?.focus();
    function handlePopState(event) {
      if (event.state?.transactionsSearchOpen) return;
      searchHistoryEntry.current = false;
      searchInputRef.current?.blur();
      document.activeElement?.blur();
      setSearch('');
      setSearchOpen(false);
      requestAnimationFrame(() => searchButtonRef.current?.focus());
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [searchOpen]);

  useEffect(() => {
    if (preview || !sessionReady) return;
    prefetchTransactions().catch(() => {
      // Keep the last list visible when revalidation fails.
    });
  }, [preview, sessionReady]);

  useEffect(() => {
    if (!pendingUpdatedTransactionId ||
      !data?.transactions.some((transaction) => transaction.id === pendingUpdatedTransactionId)) return;
    const updatedId = pendingUpdatedTransactionId;
    pendingUpdatedTransactionId = null;
    setHighlightedTransactionId(updatedId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedTransactionId(null), 650);
  }, [data]);

  useEffect(() => () => {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
  }, []);

  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (data?.transactions || []).filter((transaction) => {
      if (filter !== 'all' && transaction.type !== filter) return false;
      if (!query) return true;
      const categoryName = getCategory(
        transaction.categoryId,
        transaction.type,
        transaction.isInitial,
      ).label;
      return `${transaction.description} ${categoryName}`.toLocaleLowerCase().includes(query);
    });
  }, [data, filter, search]);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const groups = new Map();
  for (const transaction of filteredTransactions) {
    const date = new Date(transaction.date);
    const day = date.toDateString();
    if (!groups.has(day)) {
      groups.set(day, {
        label: day === today.toDateString() ? 'Today' : day === yesterday.toDateString()
          ? 'Yesterday' : date.toLocaleDateString('en-US', { weekday: 'long' }),
        dateLabel: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        transactions: [],
      });
    }
    groups.get(day).transactions.push(transaction);
  }

  function openSearch() {
    window.history.pushState({ ...window.history.state, transactionsSearchOpen: true }, '');
    searchHistoryEntry.current = true;
    setSearchOpen(true);
  }

  function closeSearch() {
    searchInputRef.current?.blur();
    document.activeElement?.blur();
    setSearch('');
    const hasHistoryEntry = searchHistoryEntry.current;
    searchHistoryEntry.current = false;
    setSearchOpen(false);
    if (hasHistoryEntry) window.history.back();
    requestAnimationFrame(() => searchButtonRef.current?.focus());
  }

  function openEditFromRow(transaction, event) {
    if (preview || transaction.pending || isAnimatingRef.current || movedRef.current) return;
    setOpeningTransaction(transaction);
    openAdd({ editId: transaction.id, x: event.clientX });
  }

  function loadMore() {
    const page = transactionCache?.nextPage;
    if (preview || !sessionReady || !page || stale || pending || transactionReadRevision() === null) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    fetchTransactionPage(page).catch(() => setLoadMoreError(true))
      .finally(() => setLoadingMore(false));
  }

  function onListScroll(event) {
    const list = event.currentTarget;
    if (!loadMoreError && list.scrollHeight - list.scrollTop - list.clientHeight <= LOAD_MORE_DISTANCE) {
      loadMore();
    }
  }

  const emptyMessage = search.trim()
    ? 'No matching transactions'
    : filter === 'expense' ? 'No expenses yet'
      : filter === 'income' ? 'No income yet' : 'No transactions yet';

  return (
    <motion.main className="transactions-page" {...(preview ? {} : gestureProps)}>
      <motion.div className="transactions-content" style={contentStyle}>
        <header className="transactions-header">
          <div className="transactions-heading">
            <AnimatePresence initial={false}>
              {!searchOpen && (
                <motion.h1
                  key="transactions-title"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : {
                    opacity: 0,
                    x: -8,
                    transition: { duration: 0.16, ease: 'easeOut' },
                  }}
                  transition={{
                    duration: reduceMotion ? 0.15 : 0.18,
                    delay: reduceMotion ? 0 : searchOpen ? 0 : 0.28,
                    ease: 'easeOut',
                  }}
                >
                  Transactions
                </motion.h1>
              )}
            </AnimatePresence>
            <motion.div
              className="transactions-search-surface"
              aria-hidden="true"
              initial={false}
              animate={{
                clipPath: searchOpen
                  ? 'inset(0px 0px 0px 0px round 13px)'
                  : 'inset(0px 0px 0px calc(100% - 44px) round 13px)',
              }}
              transition={reduceMotion ? { duration: 0.15, ease: 'easeOut' }
                : searchOpen ? SEARCH_SPRING : SEARCH_CLOSE_SPRING}
            />
            <motion.svg
              className={`transactions-search-leading-icon${searchOpen ? ' is-open' : ''}`}
              layout={!reduceMotion}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
              transition={reduceMotion ? { duration: 0.15, ease: 'easeOut' }
                : searchOpen ? SEARCH_SPRING : SEARCH_CLOSE_SPRING}
            >
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 5 5" />
            </motion.svg>
            <motion.button
              ref={searchButtonRef}
              className="transactions-search-button"
              type="button"
              aria-label="Search transactions"
              aria-expanded={searchOpen}
              aria-hidden={searchOpen}
              tabIndex={searchOpen ? -1 : 0}
              style={{ pointerEvents: searchOpen ? 'none' : 'auto' }}
              onClick={searchOpen ? undefined : openSearch}
              animate={{ opacity: searchOpen ? 0 : 1 }}
              transition={{ duration: reduceMotion ? 0.15 : 0.12 }}
            />
            <motion.div
              className="transactions-search-panel"
              role="search"
              aria-label="Search transactions"
              aria-hidden={!searchOpen}
              style={{ pointerEvents: searchOpen ? 'auto' : 'none' }}
              animate={{ opacity: searchOpen ? 1 : 0 }}
              transition={{
                duration: reduceMotion ? 0.15 : 0.16,
                delay: reduceMotion ? 0 : searchOpen ? 0.12 : 0,
              }}
            >
              <input
                ref={searchInputRef}
                className="transactions-search-input"
                type="search"
                aria-label="Search by description or category"
                placeholder="Search transactions"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') closeSearch();
                }}
                tabIndex={searchOpen ? 0 : -1}
                style={{ pointerEvents: searchOpen ? 'auto' : 'none' }}
              />
              <button
                className="transactions-search-close"
                type="button"
                aria-label="Close search"
                onClick={closeSearch}
                tabIndex={searchOpen ? 0 : -1}
                style={{ pointerEvents: searchOpen ? 'auto' : 'none' }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                  strokeLinecap="round" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </motion.div>
          </div>
          <AnimatedSegmentedControl
            options={FILTER_OPTIONS}
            value={filter}
            onChange={setFilter}
            ariaLabel="Filter transactions"
            className="transactions-segmented-control"
            trackClassName="transactions-segmented-track"
            pillClassName="transactions-segmented-pill"
            activeClassName="active"
          />
        </header>

        <div className="transactions-list" onScroll={preview ? undefined : onListScroll}>
          {!preview && <TransactionSaveError />}
          {data && filteredTransactions.length === 0 && (
            <p className="transactions-empty">{emptyMessage}</p>
          )}
          {[...groups.entries()].map(([day, group]) => {
            const expenseTotal = group.transactions
              .filter((transaction) => !transaction.isInitial && transaction.type === 'expense')
              .reduce((sum, transaction) => sum + transaction.amount, 0);
            const incomeTotal = group.transactions
              .filter((transaction) => !transaction.isInitial && transaction.type === 'income')
              .reduce((sum, transaction) => sum + transaction.amount, 0);

            return (
              <section className="transactions-day" key={day} aria-label={`${group.label}, ${group.dateLabel}`}>
                <div className="transactions-day-heading">
                  <h2><strong>{group.label}</strong><span> · {group.dateLabel}</span></h2>
                  <div className="transactions-day-totals" aria-label="Day totals">
                    {expenseTotal > 0 && <span>{signedAmount(expenseTotal, 'expense')}</span>}
                    {expenseTotal > 0 && incomeTotal > 0 && <span aria-hidden="true"> / </span>}
                    {incomeTotal > 0 && <span className="income">{signedAmount(incomeTotal, 'income')}</span>}
                  </div>
                </div>
                {group.transactions.map((transaction) => {
                  const category = getCategory(
                    transaction.categoryId,
                    transaction.type,
                    transaction.isInitial,
                  );
                  const amount = signedAmount(transaction.amount, transaction.type);
                  const paymentMethod = getPaymentMethod(transaction.paymentMethod);
                  return (
                    <div
                      className={`transactions-row${highlightedTransactionId === transaction.id ? ' is-updated' : ''}`}
                      key={transaction.clientId || transaction.id}
                      role={preview ? undefined : 'button'}
                      aria-disabled={transaction.pending || undefined}
                      tabIndex={preview || transaction.pending ? -1 : 0}
                      aria-label={preview ? undefined : `Edit transaction: ${transaction.description}, ${amount}`}
                      onClick={preview ? undefined : (event) => openEditFromRow(transaction, event)}
                      onKeyDown={preview ? undefined : (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openEditFromRow(transaction, event);
                        }
                      }}
                    >
                      <span className="transactions-category-icon"
                        style={{
                          color: category.color,
                          backgroundColor: `${category.color}24`,
                        }}
                      >
                        <CategorySymbol icon={category.icon} name={category.label} />
                      </span>
                      <div className="transactions-description">
                        <span className="transactions-title-line">
                          <span className="transactions-description-title">{transaction.description}</span>
                          {transaction.isInitial && <span className="transactions-initial-tag">Initial</span>}
                        </span>
                        <span className="transactions-metadata">
                          <span className="transactions-metadata-category">{category.label}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTime(transaction)}</span>
                          {paymentMethod && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="transactions-payment">
                                <PaymentMethodIcon methodId={paymentMethod.id} />
                                {paymentMethod.label}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                      <span className={`transactions-amount${transaction.type === 'income' ? ' income' : ''}`}>
                        {amount}
                      </span>
                    </div>
                  );
                })}
              </section>
            );
          })}
          {!preview && data?.nextPage && (
            <button className="transactions-load-more" type="button" onClick={loadMore}
              disabled={!sessionReady || loadingMore}>
              {loadingMore ? 'Loading…' : loadMoreError ? 'Retry loading older transactions' : 'Load older transactions'}
            </button>
          )}
        </div>
      </motion.div>
      {overlay}
    </motion.main>
  );
}
