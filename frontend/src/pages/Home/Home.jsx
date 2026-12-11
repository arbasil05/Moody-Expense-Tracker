import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { DashboardHeader } from '../../components/home/DashboardHeader.jsx';
import { SpendingOverview } from '../../components/home/SpendingOverview.jsx';
import { useDashboard } from '../../hooks/useDashboard.js';
import { Add } from '../Add/Add.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import { Transactions, invalidateTransactions, prefetchTransactions } from '../Transactions/Transactions.jsx';
import { Analytics, invalidateAnalytics, prefetchAnalytics, markAnalyticsRevealed } from '../Analytics/Analytics.jsx';
import './Home.css';

export function Home({ preview = false, textStyle }) {
  const {
    totalSpent,
    todaySpent,
    balance,
    incomeThisMonth,
    isLoading,
  } = useDashboard(undefined, preview);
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
    // Every Home entry, including after Save, refreshes the list before the next reveal.
    invalidateTransactions();
    prefetchTransactions().catch(() => {
      // Keep the cached list when the backend is unavailable.
    });
  }, [preview]);

  useEffect(() => {
    if (preview) return;
    // Save returns here, so every Home entry refreshes the monthly breakdown.
    invalidateAnalytics();
    prefetchAnalytics().catch(() => {
      // Keep the cached analytics when the backend is unavailable.
    });
  }, [preview]);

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
      {...(preview ? {} : gestureProps)}
      onTap={preview ? undefined : cycleView}
    >
      <motion.main className="home-main" style={contentStyle}>
        <div className="home-content">
          <DashboardHeader />
          <motion.div style={{ display: 'flex', flex: 1, flexDirection: 'column', ...textStyle }}>
          <SpendingOverview
            totalSpent={totalSpent}
            todaySpent={todaySpent}
            left={balance}
            incomeThisMonth={incomeThisMonth}
            isLoading={isLoading}
            view={view}
            animateAmount={!preview}
          />
          </motion.div>
        </div>
      </motion.main>
      {overlay}
    </motion.div>
  );
}
