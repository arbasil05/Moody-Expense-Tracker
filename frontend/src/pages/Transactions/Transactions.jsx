import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion } from 'motion/react';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import { Add } from '../Add/Add.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import './Transactions.css';

let transactionCache = null;
let pending = null;
let stale = true;
let requestVersion = 0;
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return transactionCache;
}

export function invalidateTransactions() {
  stale = true;
  requestVersion += 1;
  pending = null;
}

export function prefetchTransactions() {
  if (pending) return pending;
  if (!stale && transactionCache) return Promise.resolve();
  const version = requestVersion;
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  pending = Promise.all([
    fetch(`${baseUrl}/transactions?limit=100&sortBy=date&sortOrder=desc`, { credentials: 'include' }),
    fetch(`${baseUrl}/categories`, { credentials: 'include' }),
    fetch(`${baseUrl}/categories?isArchived=true`, { credentials: 'include' }),
  ])
    .then(async (responses) => {
      if (responses.some((response) => !response.ok)) throw new Error('Could not load transactions');
      const [transactions, active, archived] = await Promise.all(responses.map((response) => response.json()));
      if (version !== requestVersion) return;
      transactionCache = {
        transactions: transactions.data.transactions,
        categories: [...active.data.categories, ...archived.data.categories],
      };
      stale = false;
      listeners.forEach((listener) => listener());
    })
    .finally(() => { if (version === requestVersion) pending = null; });
  return pending;
}

export function Transactions({ preview = false }) {
  const data = useSyncExternalStore(subscribe, getSnapshot);
  const [today] = useState(() => new Date());
  const listRef = useRef(null);
  const [atBottom, setAtBottom] = useState(true);

  function isAtBottom() {
    const list = listRef.current;
    return !list || list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
  }

  useLayoutEffect(() => {
    if (preview) return;
    const list = listRef.current;
    const update = () => setAtBottom(isAtBottom());
    update();
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => observer.disconnect();
  }, [data, preview]);
  const { gestureProps, contentStyle, overlay } = useSwipeUp(
    swipeRoutes['/transactions'], preview ? {} : { '/': <Home preview />, '/add': <Add preview /> },
    { canSwipeUp: isAtBottom },
  );

  useEffect(() => {
    if (preview) return;
    invalidateTransactions();
    prefetchTransactions().catch(() => {
      // Keep the last list visible when revalidation fails.
    });
  }, [preview]);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const groups = new Map();
  for (const transaction of data?.transactions || []) {
    const date = new Date(transaction.date);
    const day = date.toDateString();
    if (!groups.has(day)) {
      groups.set(day, {
        label: day === today.toDateString() ? 'Today' : day === yesterday.toDateString()
          ? 'Yesterday' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        transactions: [],
      });
    }
    groups.get(day).transactions.push(transaction);
  }

  return (
    <motion.main className="transactions-page" style={{ touchAction: atBottom ? 'pan-down' : 'pan-y' }} {...(preview ? {} : gestureProps)}>
      <motion.div className="transactions-content" style={contentStyle}>
        <header className="transactions-header"><h1>Transactions</h1></header>
        <div ref={listRef} className="transactions-list" style={{ touchAction: atBottom ? 'pan-down' : 'pan-y' }}
          onScroll={() => setAtBottom(isAtBottom())}>
          {data && data.transactions.length === 0 && (
            <p className="transactions-empty">No transactions yet.</p>
          )}
          {[...groups.entries()].map(([day, group]) => (
            <section className="transactions-day" key={day} aria-label={group.label}>
              <h2>{group.label}</h2>
              {group.transactions.map((transaction) => {
                const category = data.categories.find((item) => item.id === transaction.categoryId)?.name || 'Uncategorized';
                const amount = new Intl.NumberFormat('en-IN', {
                  style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0,
                }).format(transaction.amount / 100);
                return (
                  <div className="transactions-row" key={transaction.id}>
                    <span className="transactions-initial" aria-hidden="true">{category.charAt(0)}</span>
                    <div className="transactions-description">
                      <span>{transaction.description}</span>
                      <small>{category}</small>
                    </div>
                    <span className={transaction.type === 'income' ? 'transactions-amount income' : 'transactions-amount'}>
                      {transaction.type === 'income' ? '+' : ''}{amount}
                    </span>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </motion.div>
      {overlay}
    </motion.main>
  );
}
