import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DashboardHeader } from '../../components/home/DashboardHeader.jsx';
import { PopDialog } from '../../components/ui/PopDialog.jsx';
import { SpendingOverview } from '../../components/home/SpendingOverview.jsx';
import { TransactionSaveError } from '../../components/transactions/TransactionSaveError.jsx';
import { refreshHomeOverview, useDashboard } from '../../hooks/useDashboard.js';
import { FILTER_OPTIONS } from '../../core/homePeriods.js';
import { useAuth } from '../../hooks/useAuth.js';
import { Add } from '../Add/Add.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import { Transactions } from '../Transactions/Transactions.jsx';
import { Analytics, invalidateAnalytics, prefetchAnalytics, markAnalyticsRevealed } from '../Analytics/Analytics.jsx';
import { getMood } from '../../judge/getMood.js';
import { pickMoodCopy } from '../../judge/moodCopy.js';
import {
  GLOW_OPACITY, GLOW_SCALE, GLOW_TRANSITION, HAPTICS_ENABLED, LOW_BALANCE_HAPTIC,
  MOODS, STATIC_EFFECT_STRENGTH,
} from '../../judge/moodConfig.js';
import { vibrate } from '../../ui/haptics.js';
import './Home.css';

let previousMood;
let lastRevealedMood;
const PERIOD_KEY = 'expense:home:period';

export function Home({ preview = false, textStyle }) {
  const { sessionReady, logout } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const reduceMotion = useReducedMotion();
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [now, setNow] = useState(() => new Date());
  const [period, setPeriod] = useState(() => {
    try {
      const saved = localStorage.getItem(PERIOD_KEY);
      if (FILTER_OPTIONS.some(option => option.key === saved)) return saved;
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return 'month';
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const {
    totalSpent,
    periodSpent,
    todaySpent,
    balance,
    hasTransactions,
    isLoading,
  } = useDashboard(period, now);
  let mood = isLoading ? null : getMood({
    inHand: balance, spentThisMonth: totalSpent, hasTransactions, now,
  }, previousMood)?.state;
  let stress = false;
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get('mood');
    if (Object.hasOwn(MOODS, forced)) mood = forced;
    stress = params.get('stress') === '1';
  }
  const overdrawn = balance < 0;
  let moodCopy = pickMoodCopy(overdrawn ? 'overdrawn' : mood, totalSpent);
  if (import.meta.env.DEV && stress) {
    moodCopy = { ...moodCopy, top: 'This is a longer line to check that the amount stays put here' };
  }
  const [shownGlow, setShownGlow] = useState(() => preview ? mood : previousMood || mood);
  const glowState = preview || reduceMotion ? mood : shownGlow;
  const glow = MOODS[glowState] ?? MOODS.fine;
  const animateMood = !preview && !reduceMotion && pageVisible;
  const loopMood = !preview && !reduceMotion;
  const effectStrength = reduceMotion ? STATIC_EFFECT_STRENGTH : 1;
  const [view, setView] = useState(() => {
    try {
      const saved = localStorage.getItem('expense-home-view');
      return ['spent', 'left', 'today'].includes(saved) ? saved : 'spent';
    } catch {
      return 'spent';
    }
  });
  const { movedRef, isAnimatingRef, contentStyle, gestureProps, overlay } = useSwipeUp(
    swipeRoutes['/'], preview ? {} : {
      '/add': <Add preview />,
      '/transactions': <Transactions preview />,
      '/analytics': <Analytics preview />,
    },
    {
      blockSelector: menuOpen || confirmLogout ? '*' : '.home-period, .home-period-menu, .home-logout',
      onCommit: (direction) => {
        if (direction === 'right') markAnalyticsRevealed();
      },
    },
  );

  useEffect(() => {
    if (preview) return;
    setShownGlow(mood);
    if (mood) previousMood = mood;
  }, [mood, preview]);

  useEffect(() => {
    if (preview || !pageVisible || !mood || mood === lastRevealedMood) return;
    lastRevealedMood = mood;
    if (HAPTICS_ENABLED && !reduceMotion && MOODS[mood].severe) vibrate(LOW_BALANCE_HAPTIC);
  }, [mood, pageVisible, preview, reduceMotion]);

  useEffect(() => {
    if (preview) return;
    function updateVisibility() {
      setPageVisible(!document.hidden);
      if (!document.hidden) setNow(new Date());
    }
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => setNow(new Date()), Math.min(30_000, midnight - now));
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, [now, preview]);

  const localDay = now.toDateString();
  useEffect(() => {
    if (preview || !sessionReady) return;
    refreshHomeOverview({ boundariesOnly: true }).catch(() => {});
  }, [localDay, preview, sessionReady]);

  useEffect(() => {
    if (preview || !sessionReady) return;
    // Save returns here, so every Home entry refreshes the monthly breakdown.
    invalidateAnalytics();
    prefetchAnalytics().catch(() => {
      // Keep the cached analytics when the backend is unavailable.
    });
  }, [preview, sessionReady]);

  useEffect(() => {
    if (preview) return;
    try {
      localStorage.setItem('expense-home-view', view);
    } catch {
      // Storage can be unavailable in private browsing.
    }
  }, [preview, view]);

  function selectPeriod(key) {
    setPeriod(key);
    setView('spent');
    try {
      localStorage.setItem(PERIOD_KEY, key);
    } catch {
      // Keep the selection in memory.
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutFailed(false);
    try {
      await logout();
    } catch {
      setLogoutFailed(true);
      setLoggingOut(false);
    }
  }

  function cycleView(event) {
    if (confirmLogout || menuOpen || movedRef.current || isAnimatingRef.current) return;
    if (
      event.target.closest(
        'button, a, input, select, textarea, [role="button"], [data-no-cycle], .toast, .review-dot',
      )
    ) {
      return;
    }
    setView((current) =>
      current === 'spent' ? 'left' : current === 'left' ? 'today' : 'spent',
    );
  }

  return (
    <motion.div
      className={overdrawn ? 'home-shell is-overdrawn' : 'home-shell'}
      data-motion-paused={!pageVisible}
      {...(preview ? {} : gestureProps)}
      onTap={preview ? undefined : cycleView}
    >
      {!overdrawn && <AnimatePresence initial={false}>
        <motion.div key={glowState || 'default'} className="home-mood-glow" aria-hidden="true"
          initial={{ opacity: animateMood ? 0 : 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={animateMood ? GLOW_TRANSITION : { duration: 0 }}
        >
          {glow.drain && <div className="home-mood-drain" style={{ opacity: glow.drain * effectStrength }} />}
          <div className={`home-mood-halo${loopMood && glowState ? ' is-breathing' : ''}`}
            style={{
              '--mood-glow': glow.color,
              '--glow-period': `${glow.period}s`,
              '--glow-opacity': GLOW_OPACITY,
              '--glow-scale': GLOW_SCALE,
            }}
          />
          {glow.edge && (
            <div className="home-mood-vignette"
              style={{
                '--edge-color': glow.edge,
                '--edge-period': `${glow.edgePeriod}s`,
                opacity: glow.edgeAlpha * effectStrength,
              }}
            >
              <div className={`home-mood-edge${loopMood ? ` is-pulsing is-${glowState}` : ''}`} />
            </div>
          )}
        </motion.div>
      </AnimatePresence>}
      <motion.main className="home-main" style={contentStyle}>
        <div className="home-content">
          <DashboardHeader now={now} period={period} onChange={selectPeriod} onOpenChange={setMenuOpen} preview={preview} />
          <motion.div style={{ display: 'flex', flex: 1, flexDirection: 'column', ...textStyle }}>
          <SpendingOverview
            totalSpent={totalSpent}
            periodSpent={periodSpent}
            todaySpent={todaySpent}
            left={balance}
            isLoading={isLoading}
            view={view}
            animateAmount={!preview}
            moodCopy={moodCopy}
            mood={mood}
            pageVisible={pageVisible}
            jitter={loopMood ? MOODS[mood]?.jitter : 0}
          />
          {!preview && <TransactionSaveError />}
          </motion.div>
        </div>
        {!preview && (
          <button type="button" className="home-logout" aria-label="Log out" aria-haspopup="dialog"
            onClick={() => {
              setLogoutFailed(false);
              setConfirmLogout(true);
            }}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M10 12h11m-5-5 5 5-5 5" />
            </svg>
          </button>
        )}
      </motion.main>
      <AnimatePresence>
        {confirmLogout && (
          <PopDialog title="Are you sure you want to log out?" confirmLabel="Log out"
            busy={loggingOut} onClose={() => setConfirmLogout(false)} onConfirm={handleLogout}>
            {logoutFailed && <span role="alert" className="add-field-error">Couldn't log out. Try again.</span>}
          </PopDialog>
        )}
      </AnimatePresence>
      {overlay}
    </motion.div>
  );
}
