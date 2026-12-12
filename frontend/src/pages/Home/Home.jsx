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
import { pickMoodCopy } from '../../judge/moodCopy.js';
import {
  GLOW_OPACITY, GLOW_SCALE, GLOW_TRANSITION, HAPTICS_ENABLED, LOW_BALANCE_HAPTIC,
  MOODS, STATIC_EFFECT_STRENGTH,
} from '../../judge/moodConfig.js';
import { vibrate } from '../../ui/haptics.js';
import './Home.css';

let previousMood;
let lastRevealedMood;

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
  let moodCopy = pickMoodCopy(mood, totalSpent);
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
            moodCopy={moodCopy}
            mood={mood}
            pageVisible={pageVisible}
            jitter={loopMood ? MOODS[mood]?.jitter : 0}
          />
          {!preview && <TransactionSaveError />}
          </motion.div>
        </div>
      </motion.main>
      {overlay}
    </motion.div>
  );
}
