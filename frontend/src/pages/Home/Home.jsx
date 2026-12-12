import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DashboardHeader } from '../../components/home/DashboardHeader.jsx';
import { SpendingOverview } from '../../components/home/SpendingOverview.jsx';
import { TransactionSaveError } from '../../components/transactions/TransactionSaveError.jsx';
import { useDashboard } from '../../hooks/useDashboard.js';
import { useAuth } from '../../hooks/useAuth.js';
import { Add } from '../Add/Add.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import { Transactions } from '../Transactions/Transactions.jsx';
import { Analytics, invalidateAnalytics, prefetchAnalytics, markAnalyticsRevealed } from '../Analytics/Analytics.jsx';
import { getMood } from '../../judge/getMood.js';
import { pickMoodLine } from '../../judge/moodCopy.js';
import { GLOW_OPACITY, GLOW_SCALE, GLOW_TRANSITION, MOODS } from '../../judge/moodConfig.js';
import './Home.css';

let previousMood;

export function Home({ preview = false, textStyle }) {
  const { sessionReady } = useAuth();
  const reduceMotion = useReducedMotion();
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [now, setNow] = useState(() => new Date());
  const {
    totalSpent,
    todaySpent,
    balance,
    hasTransactions,
    isLoading,
  } = useDashboard();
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
  let moodLine = pickMoodLine(mood, totalSpent);
  if (import.meta.env.DEV && stress) {
    moodLine = 'This is a longer line to check that the amount stays put here';
  }
  const [shownGlow, setShownGlow] = useState(() => preview ? mood : previousMood || mood);
  const glowState = preview || reduceMotion ? mood : shownGlow;
  const glow = MOODS[glowState] ?? MOODS.fine;
  const animateMood = !preview && !reduceMotion && pageVisible;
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
    if (preview) return;
    function updateVisibility() {
      setPageVisible(!document.hidden);
      if (!document.hidden) setNow(new Date());
    }
    const timer = setTimeout(() => setNow(new Date()),
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, [now, preview]);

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

  function cycleView(event) {
    if (movedRef.current || isAnimatingRef.current) return;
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
      className="home-shell"
      data-motion-paused={!pageVisible}
      {...(preview ? {} : gestureProps)}
      onTap={preview ? undefined : cycleView}
    >
      <AnimatePresence initial={false}>
        <motion.div key={glowState || 'default'} className="home-mood-glow" aria-hidden="true"
          initial={{ opacity: animateMood ? 0 : 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={animateMood ? GLOW_TRANSITION : { duration: 0 }}
        >
          <div className={`home-mood-halo${!preview && !reduceMotion && glowState ? ' is-breathing' : ''}`}
            style={{
              '--mood-glow': glow.color,
              '--glow-period': `${glow.period}s`,
              '--glow-opacity': GLOW_OPACITY,
              '--glow-scale': GLOW_SCALE,
            }}
          />
        </motion.div>
      </AnimatePresence>
      <motion.main className="home-main" style={contentStyle}>
        <div className="home-content">
          <DashboardHeader />
          <motion.div style={{ display: 'flex', flex: 1, flexDirection: 'column', ...textStyle }}>
          <SpendingOverview
            totalSpent={totalSpent}
            todaySpent={todaySpent}
            left={balance}
            isLoading={isLoading}
            view={view}
            animateAmount={!preview}
            moodLine={moodLine}
            jitter={!preview && !reduceMotion ? MOODS[mood]?.jitter : 0}
          />
          {!preview && <TransactionSaveError />}
          </motion.div>
        </div>
      </motion.main>
      {overlay}
    </motion.div>
  );
}
