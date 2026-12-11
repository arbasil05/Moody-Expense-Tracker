import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getRangeAnalytics } from '../../services/analyticsService.js';
import { vibrate } from '../../ui/haptics.js';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import './Analytics.css';

const RANGE_ORDER = ['week', 'month', 'year'];
const WEEK_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTH_LABELS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const CATEGORY_COLORS = ['#4F46E5', '#14B8A6', '#F59E0B', '#94A3B8'];
const rangeCache = new Map();
const pendingRanges = new Map();
const listeners = new Set();
let cacheVersion = 0;
let requestVersion = 0;
let skipNextDraw = false;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getCacheVersion() {
  return cacheVersion;
}

function notifyCacheChange() {
  cacheVersion += 1;
  listeners.forEach((listener) => listener());
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createRangeSpecs(today) {
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const yearStart = new Date(today.getFullYear(), 0, 1);
  const yearEnd = new Date(today.getFullYear() + 1, 0, 1);
  const tzOffset = -today.getTimezoneOffset();

  function spec(range, start, end, label) {
    const startDate = dateKey(start);
    return { range, start, end, startDate, key: `${range}:${startDate}`, label, tzOffset };
  }

  return {
    week: spec('week', weekStart, weekEnd, 'This week'),
    month: spec('month', monthStart, monthEnd, monthStart.toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    })),
    year: spec('year', yearStart, yearEnd, String(today.getFullYear())),
  };
}

function getCachedRange(spec) {
  return rangeCache.get(spec.key) || null;
}

function loadRange(spec) {
  const cached = getCachedRange(spec);
  if (cached && !cached.stale) return Promise.resolve(cached.data);
  if (pendingRanges.has(spec.key)) return pendingRanges.get(spec.key);

  const version = requestVersion;
  const promise = getRangeAnalytics({
    from: spec.start.toISOString(),
    to: spec.end.toISOString(),
    tzOffset: spec.tzOffset,
  }).then((data) => {
    if (!data || !Array.isArray(data.daily) || !Array.isArray(data.categories)) {
      throw new Error('The server returned invalid analytics data');
    }
    if (version === requestVersion) {
      rangeCache.set(spec.key, { data, stale: false });
      notifyCacheChange();
    }
    return data;
  }).finally(() => {
    if (pendingRanges.get(spec.key) === promise) pendingRanges.delete(spec.key);
  });
  pendingRanges.set(spec.key, promise);
  return promise;
}

export function invalidateAnalytics() {
  requestVersion += 1;
  pendingRanges.clear();
  for (const [key, cached] of rangeCache) {
    rangeCache.set(key, { ...cached, stale: true });
  }
  notifyCacheChange();
}

export function markAnalyticsRevealed() {
  skipNextDraw = true;
}

export function prefetchAnalytics() {
  const specs = createRangeSpecs(new Date());
  return loadRange(specs.month);
}

function buildBars(range, spec, daily, today) {
  const dailyTotals = new Map(daily.map(({ date, total }) => [date, total]));
  const monthTotals = new Map();
  if (range === 'year') {
    for (const { date, total } of daily) {
      const month = date.slice(0, 7);
      monthTotals.set(month, (monthTotals.get(month) || 0) + total);
    }
  }

  if (range === 'week') {
    return WEEK_LABELS.map((label, index) => {
      const date = new Date(spec.start);
      date.setDate(date.getDate() + index);
      const key = dateKey(date);
      return {
        key,
        date,
        amount: dailyTotals.get(key) || 0,
        label,
        period: date.toLocaleDateString('en-US', { weekday: 'short' }),
        current: key === dateKey(today),
        future: date > new Date(today.getFullYear(), today.getMonth(), today.getDate()),
      };
    });
  }

  if (range === 'month') {
    const days = new Date(spec.end.getFullYear(), spec.end.getMonth(), 0).getDate();
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(spec.start.getFullYear(), spec.start.getMonth(), index + 1);
      const key = dateKey(date);
      return {
        key,
        date,
        amount: dailyTotals.get(key) || 0,
        label: [1, 8, 15, 22, 29].includes(date.getDate()) ? String(date.getDate()) : '',
        period: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        current: key === dateKey(today),
        future: date > new Date(today.getFullYear(), today.getMonth(), today.getDate()),
      };
    });
  }

  return MONTH_LABELS.map((label, index) => {
    const date = new Date(spec.start.getFullYear(), index, 1);
    const key = `${date.getFullYear()}-${String(index + 1).padStart(2, '0')}`;
    return {
      key,
      date,
      amount: monthTotals.get(key) || 0,
      label,
      period: date.toLocaleDateString('en-US', { month: 'short' }),
      current: index === today.getMonth(),
      future: index > today.getMonth(),
    };
  });
}

function buildCategorySegments(categories) {
  const sorted = [...categories].sort((a, b) => b.total - a.total);
  const segments = sorted.slice(0, 3);
  const otherTotal = sorted.slice(3).reduce((sum, category) => sum + category.total, 0);
  if (otherTotal > 0) segments.push({ name: 'Other', total: otherTotal });
  return segments;
}

function formatCurrency(paise) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(paise / 100);
}

function buildDonutPaths(segments, total) {
  let angle = -Math.PI / 2;
  return segments.map((segment) => {
    const sweep = segment.total / total * Math.PI * 2;
    const gap = Math.min(0.15, sweep * 0.3);
    const start = angle + gap / 2;
    const end = angle + sweep - gap / 2;
    angle += sweep;
    return `M ${84 + 75 * Math.cos(start)} ${84 + 75 * Math.sin(start)} A 75 75 0 ${end - start > Math.PI ? 1 : 0} 1 ${84 + 75 * Math.cos(end)} ${84 + 75 * Math.sin(end)}`;
  });
}

export function Analytics({ preview = false }) {
  useSyncExternalStore(subscribe, getCacheVersion, getCacheVersion);
  const reduceMotion = useReducedMotion();
  const [today] = useState(() => new Date());
  const [drawOnMount] = useState(() => !preview && !skipNextDraw);
  const [range, setRange] = useState('month');
  const [resolvedRange, setResolvedRange] = useState('month');
  const [selectedBar, setSelectedBar] = useState(null);
  const [rangeError, setRangeError] = useState('');
  const [pinchHintHidden, setPinchHintHidden] = useState(() => {
    try {
      return localStorage.getItem('analytics-pinch-hint') === 'hidden';
    } catch {
      return false;
    }
  });
  const rangeRef = useRef('month');
  const pointerPositions = useRef(new Map());
  const pinchStartDistance = useRef(null);
  const pinchTriggered = useRef(false);
  const wheelCooldown = useRef(0);
  const rangeSpecs = useMemo(() => createRangeSpecs(today), [today]);
  const displayRange = getCachedRange(rangeSpecs[range]) ? range : resolvedRange;
  const displaySpec = rangeSpecs[displayRange];
  const displayEntry = getCachedRange(displaySpec);
  const data = displayEntry?.data || null;
  const { gestureProps, contentStyle, overlay } = useSwipeUp(
    swipeRoutes['/analytics'], preview ? {} : { '/': <Home preview /> },
  );

  useEffect(() => {
    if (preview) return;
    skipNextDraw = false;
    for (const spec of Object.values(rangeSpecs)) {
      loadRange(spec).catch((error) => {
        if (rangeRef.current === spec.range) {
          setRangeError(error.message || 'Could not load analytics');
        }
      });
    }
  }, [preview, rangeSpecs]);

  useEffect(() => {
    rangeRef.current = range;
    const spec = rangeSpecs[range];
    loadRange(spec).then(() => {
      if (rangeRef.current === range) {
        setResolvedRange(range);
        setRangeError('');
      }
    }).catch((error) => {
      if (rangeRef.current === range) {
        setRangeError(error.message || 'Could not load analytics');
      }
    });
  }, [range, rangeSpecs]);

  const categories = data?.categories || [];
  const segments = buildCategorySegments(categories);
  const total = (data?.daily || []).reduce((sum, day) => sum + day.total, 0);
  const paths = total > 0 ? buildDonutPaths(segments, total) : [];
  const bars = data ? buildBars(displayRange, displaySpec, data.daily, today) : [];
  const maxAmount = Math.max(0, ...bars.map((bar) => bar.amount));
  const selected = bars.find((bar) => bar.key === selectedBar);
  const isEmpty = Boolean(data && total === 0);
  const currency = formatCurrency(total);

  function selectRange(nextRange) {
    if (nextRange === rangeRef.current) return;
    rangeRef.current = nextRange;
    setRange(nextRange);
    setSelectedBar(null);
    setRangeError('');
  }

  function hidePinchHint() {
    if (pinchHintHidden) return;
    setPinchHintHidden(true);
    try {
      localStorage.setItem('analytics-pinch-hint', 'hidden');
    } catch {
      // The hint still stays hidden for this session.
    }
  }

  function changeRangeByStep(direction) {
    const currentIndex = RANGE_ORDER.indexOf(rangeRef.current);
    const nextIndex = currentIndex + (direction === 'out' ? 1 : -1);
    if (nextIndex < 0 || nextIndex >= RANGE_ORDER.length) return false;
    selectRange(RANGE_ORDER[nextIndex]);
    vibrate(10);
    hidePinchHint();
    return true;
  }

  function pointerDown(event) {
    const pointers = pointerPositions.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [first, second] = [...pointers.values()];
      pinchStartDistance.current = Math.hypot(first.x - second.x, first.y - second.y);
      pinchTriggered.current = false;
    } else if (pointers.size > 2) {
      pinchStartDistance.current = null;
      pinchTriggered.current = true;
    }
  }

  function pointerMove(event) {
    const pointers = pointerPositions.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size !== 2 || !pinchStartDistance.current || pinchTriggered.current) return;
    const [first, second] = [...pointers.values()];
    const ratio = Math.hypot(first.x - second.x, first.y - second.y) / pinchStartDistance.current;
    if (ratio < 0.8 || ratio > 1.25) {
      pinchTriggered.current = true;
      changeRangeByStep(ratio < 0.8 ? 'out' : 'in');
    }
  }

  function pointerUp(event) {
    const pointers = pointerPositions.current;
    pointers.delete(event.pointerId);
    if (pointers.size === 2) {
      const [first, second] = [...pointers.values()];
      pinchStartDistance.current = Math.hypot(first.x - second.x, first.y - second.y);
      pinchTriggered.current = false;
    } else {
      pinchStartDistance.current = null;
      pinchTriggered.current = false;
    }
  }

  function handleWheel(event) {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const now = Date.now();
    if (now - wheelCooldown.current < 400) return;
    wheelCooldown.current = now;
    changeRangeByStep(event.deltaY > 0 ? 'out' : 'in');
  }

  function handleClick(event) {
    if (!event.target.closest('.analytics-bar')) setSelectedBar(null);
  }

  const rangeGestureProps = preview ? {} : {
    onPointerDownCapture: (event) => {
      pointerDown(event);
      gestureProps.onPointerDownCapture(event);
    },
    onPointerMove: pointerMove,
    onPointerUpCapture: (event) => {
      pointerUp(event);
      gestureProps.onPointerUpCapture(event);
    },
    onPointerCancelCapture: (event) => {
      pointerUp(event);
      gestureProps.onPointerCancelCapture(event);
    },
    onWheel: handleWheel,
  };

  return (
    <motion.main
      className="analytics-page"
      {...(preview ? {} : gestureProps)}
      {...rangeGestureProps}
      onClick={handleClick}
    >
      <motion.div className="analytics-content" style={contentStyle}>
        <header className="analytics-header">
          <h1>Analytics</h1>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={displaySpec.key}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {displaySpec.label}
            </motion.p>
          </AnimatePresence>
        </header>

        <section className="analytics-overview">
          <AnimatePresence mode="wait" initial={false}>
            {data && (
              <motion.div
                key={displaySpec.key}
                className="analytics-overview-data"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                <div className="analytics-donut" role="img" aria-label={`${currency} spent ${displayRange}`}>
                  <svg viewBox="0 0 168 168" aria-hidden="true">
                    {total === 0 ? (
                      <circle cx="84" cy="84" r="75" fill="none" stroke="#E2E8F0" strokeWidth="10" />
                    ) : segments.map((segment, index) => (
                      <motion.path
                        key={segment.name}
                        d={paths[index]}
                        fill="none"
                        stroke={CATEGORY_COLORS[index]}
                        strokeWidth="10"
                        strokeLinecap="round"
                        initial={drawOnMount && !reduceMotion ? { pathLength: 0 } : false}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.7, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }}
                      />
                    ))}
                  </svg>
                  <div className="analytics-donut-label">
                    <strong style={{ fontSize: currency.length > 10 ? 18 : 24 }}>{currency}</strong>
                    <span>spent</span>
                  </div>
                </div>

                <div className="analytics-categories">
                  {isEmpty ? (
                    <p className="analytics-empty">Nothing spent this {displayRange}.</p>
                  ) : segments.map((segment, index) => (
                    <div className="analytics-category" key={segment.name}>
                      <span
                        className="analytics-dot"
                        style={{ background: CATEGORY_COLORS[index] }}
                        aria-hidden="true"
                      />
                      <span className="analytics-category-name">{segment.name}</span>
                      <span>{formatCurrency(segment.total)}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="analytics-chart" aria-label={`${displayRange} spending chart`}>
          <p className="analytics-selected-period" aria-live="polite">
            {selected ? `${selected.period} · ${formatCurrency(selected.amount)}` : ''}
          </p>
          <div className="analytics-chart-frame">
            <div className="analytics-chart-baseline" />
            <AnimatePresence mode="wait" initial={false}>
              {data && (
                <motion.div
                  className="analytics-chart-bars"
                  key={displaySpec.key}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                >
                  {bars.map((bar, index) => {
                    const isSelected = selectedBar === bar.key;
                    const emptyStub = total === 0;
                    const isStub = emptyStub || (bar.future && !isSelected);
                    const height = isStub ? 2 : maxAmount
                      ? Math.max(2, Math.round((bar.amount / maxAmount) * 102))
                      : 2;
                    const isSolid = !emptyStub && (isSelected || (!isStub && bar.current));
                    return (
                      <div className="analytics-bar-slot" key={bar.key}>
                        <motion.button
                          className="analytics-bar"
                          type="button"
                          aria-label={`${bar.period}, ${formatCurrency(bar.amount)}`}
                          aria-pressed={selectedBar === bar.key}
                          style={{
                            height,
                            backgroundColor: isStub ? '#E2E8F0' : isSolid ? '#4F46E5' : '#C7D2FE',
                          }}
                          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scaleY: 0 }}
                          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scaleY: 1 }}
                          transition={{
                            duration: reduceMotion ? 0.15 : 0.35,
                            delay: reduceMotion ? 0 : Math.min(index * 0.007, 0.2),
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedBar((current) => current === bar.key ? null : bar.key);
                          }}
                        />
                        <span className="analytics-bar-label">{bar.label}</span>
                      </div>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        <nav className="analytics-range-selector" aria-label="Analytics range">
          {RANGE_ORDER.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={range === option}
              className={range === option ? 'analytics-range-active' : ''}
              onClick={() => selectRange(option)}
            >
              {option[0].toUpperCase() + option.slice(1)}
            </button>
          ))}
        </nav>
        <p
          className={`analytics-pinch-hint${pinchHintHidden ? ' analytics-pinch-hint-hidden' : ''}`}
          aria-hidden={pinchHintHidden || undefined}
        >
          Pinch to change range
        </p>
        {rangeError && <p className="analytics-error" role="alert">{rangeError}</p>}
      </motion.div>
      {overlay}
    </motion.main>
  );
}
