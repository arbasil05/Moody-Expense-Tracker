import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { getRangeAnalytics } from '../../services/analyticsService.js';
import { vibrate } from '../../ui/haptics.js';
import { getCategory } from '../../ui/categories.js';
import { AnimatedPillFill, useSegmentedThumb } from '../../components/ui/AnimatedSegmentedControl.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { onSnapshotUserChange } from '../../core/snapshot.js';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import { offerToast } from '../../judge/toastStore.js';
import './Analytics.css';

const RING_THICKNESS_RATIO = 0.17;
const GAP_PX = 4;
const CORNER_RADIUS_RATIO = 0.12;
const MIN_SEGMENT_DEG = 5;
const SEGMENT_GRADIENT_LIGHTEN = 0.08;
const DONUT_SIZE = 340;
const OUTER_RADIUS = DONUT_SIZE / 2;
const RING_THICKNESS = DONUT_SIZE * RING_THICKNESS_RATIO;
const INNER_RADIUS = OUTER_RADIUS - RING_THICKNESS;
const MID_RADIUS = (OUTER_RADIUS + INNER_RADIUS) / 2;
const TURN = Math.PI * 2;
const RANGE_ORDER = ['week', 'month', 'year'];
const rangeCache = new Map();
const pendingRanges = new Map();
const listeners = new Set();
let cacheVersion = 0;
let requestVersion = 0;
let skipNextDraw = false;

onSnapshotUserChange(() => {
  rangeCache.clear();
  skipNextDraw = false;
  invalidateAnalytics();
});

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

function createRangeSpecs(today, periodOffset = 0) {
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setDate(weekStart.getDate() + periodOffset * 7);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const weekLastDay = new Date(weekEnd);
  weekLastDay.setDate(weekLastDay.getDate() - 1);
  const monthStart = new Date(today.getFullYear(), today.getMonth() + periodOffset, 1);
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
  const yearStart = new Date(today.getFullYear() + periodOffset, 0, 1);
  const yearEnd = new Date(yearStart.getFullYear() + 1, 0, 1);
  const tzOffset = -today.getTimezoneOffset();

  function spec(range, start, end, label) {
    const startDate = dateKey(start);
    return { range, start, end, startDate, key: `${range}:${startDate}`, label, tzOffset };
  }

  return {
    week: spec('week', weekStart, weekEnd, periodOffset === 0 ? 'This week' : [
      weekStart.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      weekLastDay.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    ].join(' – ')),
    month: spec('month', monthStart, monthEnd, monthStart.toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    })),
    year: spec('year', yearStart, yearEnd, String(yearStart.getFullYear())),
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

function buildCategorySegments(categories) {
  const totalsById = new Map();
  for (const row of categories) {
    const category = getCategory(row.categoryId || row.id, 'expense');
    const previous = totalsById.get(category.id);
    totalsById.set(category.id, {
      ...category,
      total: (previous?.total || 0) + row.total,
    });
  }
  return [...totalsById.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);
}

function formatCurrency(paise) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(paise / 100);
}

function ringPoint(radius, angle) {
  return `${OUTER_RADIUS + radius * Math.cos(angle)} ${OUTER_RADIUS + radius * Math.sin(angle)}`;
}

function ringCircle(radius) {
  const top = ringPoint(radius, -Math.PI / 2);
  const bottom = ringPoint(radius, Math.PI / 2);
  return `M ${top} A ${radius} ${radius} 0 1 1 ${bottom} A ${radius} ${radius} 0 1 1 ${top} Z`;
}

const FULL_RING = `${ringCircle(OUTER_RADIUS)} ${ringCircle(INNER_RADIUS)}`;

function roundedSector(start, end) {
  const corner = Math.min(RING_THICKNESS * CORNER_RADIUS_RATIO, (end - start) * INNER_RADIUS / 4);
  const outerOffset = corner / OUTER_RADIUS;
  const innerOffset = corner / INNER_RADIUS;
  const outerArc = end - start - 2 * outerOffset > Math.PI ? 1 : 0;
  const innerArc = end - start - 2 * innerOffset > Math.PI ? 1 : 0;
  return [
    `M ${ringPoint(OUTER_RADIUS, start + outerOffset)}`,
    `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${outerArc} 1 ${ringPoint(OUTER_RADIUS, end - outerOffset)}`,
    `Q ${ringPoint(OUTER_RADIUS, end)} ${ringPoint(OUTER_RADIUS - corner, end)}`,
    `L ${ringPoint(INNER_RADIUS + corner, end)}`,
    `Q ${ringPoint(INNER_RADIUS, end)} ${ringPoint(INNER_RADIUS, end - innerOffset)}`,
    `A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${innerArc} 0 ${ringPoint(INNER_RADIUS, start + innerOffset)}`,
    `Q ${ringPoint(INNER_RADIUS, start)} ${ringPoint(INNER_RADIUS + corner, start)}`,
    `L ${ringPoint(OUTER_RADIUS - corner, start)}`,
    `Q ${ringPoint(OUTER_RADIUS, start)} ${ringPoint(OUTER_RADIUS, start + outerOffset)} Z`,
  ].join(' ');
}

function buildDonutPaths(segments, width) {
  if (segments.length === 0) return [];
  if (segments.length === 1) return [FULL_RING];
  const total = segments.reduce((sum, segment) => sum + segment.total, 0);
  const minSweep = MIN_SEGMENT_DEG * Math.PI / 180;
  const gap = GAP_PX * DONUT_SIZE / width / MID_RADIUS;
  const angles = segments.map((segment) => TURN * segment.total / total);
  const gaps = angles.map((angle, index) =>
    Math.min(gap, Math.max(gap / 2, Math.min(angle, angles[(index + 1) % angles.length]) / 4)));
  let added = 0;
  let start = -Math.PI / 2;
  const sweeps = angles.map((angle, index) => {
    const gapBefore = gaps[(index + gaps.length - 1) % gaps.length];
    const minimum = minSweep + (gapBefore + gaps[index]) / 2;
    const sweep = Math.max(angle, minimum);
    added += sweep - angle;
    return sweep;
  });
  sweeps[0] -= added;
  return sweeps.map((sweep, index) => {
    const gapBefore = gaps[(index + gaps.length - 1) % gaps.length];
    const path = roundedSector(start + gapBefore / 2, start + sweep - gaps[index] / 2);
    start += sweep;
    return path;
  });
}

function DonutRing({ segments, draw }) {
  const svg = useRef(null);
  const id = useId();
  const [width, setWidth] = useState(DONUT_SIZE);
  useLayoutEffect(() => {
    const element = svg.current;
    function measure() {
      if (element.clientWidth) setWidth(element.clientWidth);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const paths = buildDonutPaths(segments, width);
  const maskId = `${id}-sweep`;

  return (
    <svg ref={svg} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`} aria-hidden="true">
      {segments.length === 0 ? (
        <path d={FULL_RING} fill="currentColor" fillRule="evenodd" className="analytics-donut-track" />
      ) : (
        <>
          <defs>
            {segments.map((segment) => (
              <linearGradient key={segment.id} id={`${id}-${segment.id}`} x2="0" y2="1">
                <stop offset="0%" stopColor={`color-mix(in srgb, ${segment.color}, white ${SEGMENT_GRADIENT_LIGHTEN * 100}%)`} />
                <stop offset="100%" stopColor={segment.color} />
              </linearGradient>
            ))}
            {draw && (
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={DONUT_SIZE} height={DONUT_SIZE}>
                <motion.circle
                  cx={OUTER_RADIUS} cy={OUTER_RADIUS} r={MID_RADIUS} fill="none"
                  stroke="white" strokeWidth={RING_THICKNESS + 2}
                  transform={`rotate(-90 ${OUTER_RADIUS} ${OUTER_RADIUS})`}
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
                  transition={{ duration: 0.7 + (segments.length - 1) * 0.06, ease: [0.22, 1, 0.36, 1] }}
                />
              </mask>
            )}
          </defs>
          <g mask={draw ? `url(#${maskId})` : undefined}>
            {segments.map((segment, index) => (
              <path key={segment.id} d={paths[index]} fill={`url(#${id}-${segment.id})`} fillRule="evenodd" />
            ))}
          </g>
        </>
      )}
    </svg>
  );
}

export function Analytics({ preview = false }) {
  const { key: visitKey } = useLocation();
  const { sessionReady } = useAuth();
  useSyncExternalStore(subscribe, getCacheVersion, getCacheVersion);
  const reduceMotion = useReducedMotion();
  const [today] = useState(() => new Date());
  const [drawOnMount] = useState(() => !preview && !skipNextDraw);
  const [range, setRange] = useState('month');
  const thumb = useSegmentedThumb(`${RANGE_ORDER.indexOf(range) * 100}%`, reduceMotion);
  const [periodOffset, setPeriodOffset] = useState(0);
  const [resolvedSpec, setResolvedSpec] = useState(null);
  const [rangeError, setRangeError] = useState('');
  const [pinchHintHidden, setPinchHintHidden] = useState(() => {
    try {
      return localStorage.getItem('analytics-pinch-hint') === 'hidden';
    } catch {
      return false;
    }
  });
  const rangeRef = useRef('month');
  const pointers = useRef(new Map());
  const pinchStartDistance = useRef(null);
  const pinchHandled = useRef(false);
  const wheelCooldown = useRef(0);
  const rangeSpecs = useMemo(() => createRangeSpecs(today, periodOffset), [today, periodOffset]);
  const requestedSpec = rangeSpecs[range];
  const displaySpec = getCachedRange(requestedSpec) ? requestedSpec : resolvedSpec || requestedSpec;
  const displayRange = displaySpec.range;
  const displayEntry = getCachedRange(displaySpec);
  const data = displayEntry?.data || null;
  useEffect(() => {
    if (!preview && data && displaySpec.key === requestedSpec.key) {
      offerToast('page', { categories: data.categories }, visitKey);
    }
  }, [data, displaySpec.key, preview, requestedSpec.key, visitKey]);
  const { gestureProps, contentStyle, overlay } = useSwipeUp(
    swipeRoutes['/analytics'], preview ? {} : { '/': <Home preview /> },
  );

  useEffect(() => {
    if (preview || !sessionReady) return;
    skipNextDraw = false;
    for (const spec of Object.values(rangeSpecs)) {
      loadRange(spec).catch((error) => {
        if (rangeRef.current === spec.range) {
          setRangeError(error.message || 'Could not load analytics');
        }
      });
    }
  }, [preview, rangeSpecs, sessionReady]);

  useEffect(() => {
    rangeRef.current = range;
    if (!sessionReady) return;
    const spec = rangeSpecs[range];
    loadRange(spec).then(() => {
      if (rangeRef.current === range && rangeSpecs[range].key === spec.key) {
        setResolvedSpec(spec);
        setRangeError('');
      }
    }).catch((error) => {
      if (rangeRef.current === range && rangeSpecs[range].key === spec.key) {
        setRangeError(error.message || 'Could not load analytics');
      }
    });
  }, [range, rangeSpecs, sessionReady]);

  const categories = data?.categories || [];
  const segments = buildCategorySegments(categories);
  const positiveSegments = segments.filter((segment) => segment.total > 0);
  const total = (data?.daily || []).reduce((sum, day) => sum + day.total, 0);
  const isEmpty = Boolean(data && total === 0);
  const currency = formatCurrency(total);
  const donutDescription = [
    `${currency} total spent ${displayRange}`,
    ...positiveSegments.map((segment) =>
      `${segment.label} ${total > 0 ? Math.round(segment.total / total * 100) : 0}%`),
  ].join(', ');

  function selectRange(nextRange) {
    if (nextRange === rangeRef.current) return;
    rangeRef.current = nextRange;
    setRange(nextRange);
    setPeriodOffset(0);
    setRangeError('');
  }

  function hidePinchHint() {
    if (pinchHintHidden) return;
    setPinchHintHidden(true);
    try {
      localStorage.setItem('analytics-pinch-hint', 'hidden');
    } catch {
      // Keep the hint hidden for the current page session.
    }
  }

  function changePeriod(direction) {
    setPeriodOffset((current) => direction > 0 && current >= 0 ? current : current + direction);
    setRangeError('');
  }

  function changeRangeByStep(direction) {
    const currentIndex = RANGE_ORDER.indexOf(rangeRef.current);
    const nextIndex = currentIndex + (direction === 'out' ? 1 : -1);
    if (nextIndex < 0 || nextIndex >= RANGE_ORDER.length) return false;
    selectRange(RANGE_ORDER[nextIndex]);
    vibrate(10);
    return true;
  }

  function onPointerDown(event) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()];
      pinchStartDistance.current = Math.hypot(first.x - second.x, first.y - second.y);
      pinchHandled.current = false;
    } else if (pointers.current.size > 2) {
      pinchStartDistance.current = null;
      pinchHandled.current = true;
    }
  }

  function onPointerMove(event) {
    const active = pointers.current;
    if (!active.has(event.pointerId)) return;
    active.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (active.size !== 2 || !pinchStartDistance.current || pinchHandled.current) return;
    const [first, second] = [...active.values()];
    const ratio = Math.hypot(first.x - second.x, first.y - second.y) / pinchStartDistance.current;
    if (ratio < 0.8 || ratio > 1.25) {
      pinchHandled.current = true;
      if (changeRangeByStep(ratio < 0.8 ? 'out' : 'in')) hidePinchHint();
    }
  }

  function onPointerUp(event) {
    const active = pointers.current;
    active.delete(event.pointerId);
    if (active.size === 2) {
      const [first, second] = [...active.values()];
      pinchStartDistance.current = Math.hypot(first.x - second.x, first.y - second.y);
      pinchHandled.current = false;
    } else {
      pinchStartDistance.current = null;
      pinchHandled.current = false;
    }
  }

  function onWheel(event) {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const now = Date.now();
    if (now - wheelCooldown.current < 400) return;
    wheelCooldown.current = now;
    changeRangeByStep(event.deltaY > 0 ? 'out' : 'in');
  }

  const gesturePropsWithPinch = preview ? {} : {
    onPointerDownCapture: (event) => {
      onPointerDown(event);
      gestureProps.onPointerDownCapture(event);
    },
    onPointerMove,
    onPointerUpCapture: (event) => {
      onPointerUp(event);
      gestureProps.onPointerUpCapture(event);
    },
    onPointerCancelCapture: (event) => {
      onPointerUp(event);
      gestureProps.onPointerCancelCapture(event);
    },
    onWheel,
  };

  return (
    <motion.main
      className="analytics-page"
      {...(preview ? {} : gestureProps)}
      {...gesturePropsWithPinch}
    >
      <motion.div className="analytics-content" style={contentStyle}>
        <header className="analytics-header">
          <h1>Analytics</h1>
        </header>

        <nav className="analytics-range-selector" aria-label="Analytics range">
          <motion.div
            className="analytics-range-track"
            {...thumb.trackProps}
            initial={false}
            aria-hidden="true"
          >
            <AnimatedPillFill key={range} className="analytics-range-pill" />
          </motion.div>
          {RANGE_ORDER.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={range === option}
              data-segment-option=""
              className={range === option ? 'analytics-range-active' : ''}
              onClick={() => {
                if (range === option) thumb.squish();
                else selectRange(option);
              }}
            >
              {option[0].toUpperCase() + option.slice(1)}
            </button>
          ))}
        </nav>

        <div className="analytics-period">
          <button
            className="analytics-period-arrow"
            type="button"
            aria-label={`Previous ${range}`}
            onClick={() => changePeriod(-1)}
          >
            ‹
          </button>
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
          <button
            className="analytics-period-arrow"
            type="button"
            aria-label={`Next ${range}`}
            onClick={() => changePeriod(1)}
            disabled={periodOffset >= 0}
          >
            ›
          </button>
        </div>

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
                <div className="analytics-donut" role="img" aria-label={donutDescription}>
                  <DonutRing segments={total > 0 ? positiveSegments : []} draw={drawOnMount && !reduceMotion} />
                  <div className="analytics-donut-label">
                    <strong style={{ fontSize: `min(11cqi, ${58 / (currency.length * 0.67)}cqi)` }}>{currency}</strong>
                    <span>Total Spent</span>
                  </div>
                </div>

                <div className="analytics-categories">
                  {isEmpty ? (
                    <p className="analytics-empty">Nothing spent this {displayRange}.</p>
                  ) : segments.map((segment) => (
                    <div className="analytics-category" key={segment.id}>
                      <span
                        className="analytics-dot"
                        style={{ background: segment.color }}
                        aria-hidden="true"
                      />
                      <span className="analytics-category-name">{segment.label}</span>
                      <span className="analytics-category-percent">
                        {total > 0 ? `${Math.round((segment.total / total) * 100)}%` : '0%'}
                      </span>
                      <span>{formatCurrency(segment.total)}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {!pinchHintHidden && <p className="analytics-pinch-hint">Pinch to change range</p>}
        {rangeError && <p className="analytics-error" role="alert">{rangeError}</p>}
      </motion.div>
      {overlay}
    </motion.main>
  );
}
