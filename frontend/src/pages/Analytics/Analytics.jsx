import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getCategoryBreakdown } from '../../services/analyticsService.js';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import { Add } from '../Add/Add.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import './Analytics.css';

let analyticsCache = null;
let pending = null;
let stale = true;
let requestVersion = 0;
let skipNextDraw = false;
const listeners = new Set();
const colors = ['#4F46E5', '#14B8A6', '#F59E0B', '#94A3B8'];

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return analyticsCache;
}

export function invalidateAnalytics() {
  stale = true;
  requestVersion += 1;
  pending = null;
}

export function markAnalyticsRevealed() {
  skipNextDraw = true;
}

export function prefetchAnalytics() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (pending) return pending;
  if (!stale && analyticsCache?.month === month && analyticsCache?.year === year) return Promise.resolve();
  const version = requestVersion;
  pending = getCategoryBreakdown({ month, year, type: 'expense' })
    .then((data) => {
      if (version !== requestVersion) return;
      analyticsCache = { month, year, breakdown: data.breakdown };
      stale = false;
      listeners.forEach((listener) => listener());
    })
    .finally(() => { if (version === requestVersion) pending = null; });
  return pending;
}

export function Analytics({ preview = false }) {
  const cached = useSyncExternalStore(subscribe, getSnapshot);
  const reduceMotion = useReducedMotion();
  const [today] = useState(() => new Date());
  const pageRef = useRef(null);
  const contentRef = useRef(null);
  const [atBottom, setAtBottom] = useState(true);

  function isAtBottom() {
    const page = pageRef.current;
    return !page || page.scrollTop + page.clientHeight >= page.scrollHeight - 1;
  }

  useLayoutEffect(() => {
    if (preview) return;
    const update = () => setAtBottom(isAtBottom());
    update();
    const observer = new ResizeObserver(update);
    observer.observe(pageRef.current);
    observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [cached, preview]);
  const [drawOnMount] = useState(() => !preview && !skipNextDraw);
  const month = today.getMonth() + 1;
  const year = today.getFullYear();
  const data = cached?.month === month && cached?.year === year ? cached : null;
  const { gestureProps, contentStyle, overlay } = useSwipeUp(
    swipeRoutes['/analytics'], preview ? {} : { '/': <Home preview />, '/add': <Add preview /> },
    { canSwipeUp: isAtBottom },
  );

  useEffect(() => {
    if (preview) return;
    skipNextDraw = false;
    invalidateAnalytics();
    prefetchAnalytics().catch(() => {
      // Keep the cached breakdown when revalidation fails.
    });
  }, [preview]);

  const categories = [...(data?.breakdown || [])].sort((a, b) => b.amount - a.amount);
  const segments = categories.slice(0, 3);
  if (categories.length > 3) {
    segments.push({ categoryId: 'other', name: 'Other', amount: categories.slice(3).reduce((sum, row) => sum + row.amount, 0) });
  }
  const total = segments.reduce((sum, row) => sum + row.amount, 0);
  const currency = new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
  });
  let angle = -Math.PI / 2;
  const paths = segments.map((segment) => {
    const sweep = segment.amount / total * Math.PI * 2;
    const gap = Math.min(0.15, sweep * 0.3);
    const start = angle + gap / 2;
    const end = angle + sweep - gap / 2;
    angle += sweep;
    return `M ${100 + 90 * Math.cos(start)} ${100 + 90 * Math.sin(start)} A 90 90 0 ${end - start > Math.PI ? 1 : 0} 1 ${100 + 90 * Math.cos(end)} ${100 + 90 * Math.sin(end)}`;
  });

  return (
    <motion.main ref={pageRef} className="analytics-page" style={{ touchAction: atBottom ? 'pan-down' : 'pan-y' }}
      onScroll={() => setAtBottom(isAtBottom())} {...(preview ? {} : gestureProps)}>
      <motion.div ref={contentRef} className="analytics-content" style={contentStyle}>
        <header className="analytics-header">
          <h1>Analytics</h1>
          <p>{today.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
        </header>
        {data && (
          <>
            <div className="analytics-donut" role="img" aria-label={`${currency.format(total / 100)} spent this month`}>
              <svg viewBox="0 0 200 200" aria-hidden="true">
                {total === 0 ? <circle cx="100" cy="100" r="90" fill="none" stroke="#E2E8F0" strokeWidth="10" />
                  : segments.map((segment, index) => (
                    <motion.path key={segment.categoryId} d={paths[index]} fill="none"
                      stroke={colors[index]} strokeWidth="10" strokeLinecap="round"
                      initial={drawOnMount && !reduceMotion ? { pathLength: 0 } : false}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.7, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }} />
                  ))}
              </svg>
              <div className="analytics-donut-label">
                <strong style={{ fontSize: currency.format(total / 100).length > 10 ? 20 : 28 }}>{currency.format(total / 100)}</strong>
                <span>spent</span>
              </div>
            </div>
            {total === 0 ? <p className="analytics-empty">Nothing spent this month yet.</p> : (
              <div className="analytics-categories">
                {segments.map((segment, index) => (
                  <div className="analytics-category" key={segment.categoryId}>
                    <span className="analytics-dot" style={{ background: colors[index] }} aria-hidden="true" />
                    <span className="analytics-category-name">{segment.name}</span>
                    <span>{currency.format(segment.amount / 100)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </motion.div>
      {overlay}
    </motion.main>
  );
}
