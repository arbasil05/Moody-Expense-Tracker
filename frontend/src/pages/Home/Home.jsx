import { useEffect, useState } from 'react';
import { animate, motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DashboardHeader } from '../../components/home/DashboardHeader.jsx';
import { SpendingOverview } from '../../components/home/SpendingOverview.jsx';
import { useDashboard } from '../../hooks/useDashboard.js';
import { Add } from '../Add/Add.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import './Home.css';

export function Home({ preview = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { month, year, currentDay, totalSpent, todaySpent, monthlyLimit, isLoading } =
    useDashboard(undefined, preview);
  const [view, setView] = useState(() => {
    try {
      const saved = localStorage.getItem('expense-home-view');
      return ['spent', 'left', 'today'].includes(saved) ? saved : 'spent';
    } catch {
      return 'spent';
    }
  });
  const { progress, movedRef, isAnimatingRef, contentStyle, gestureProps, overlay } = useSwipeUp(
    '/add', preview ? null : <Add preview />,
    { initialProgress: !preview && location.state?.from === 'add' ? 1 : 0 },
  );

  useEffect(() => {
    if (preview) return;
    try {
      localStorage.setItem('expense-home-view', view);
    } catch {
      // Storage can be unavailable in private browsing.
    }
  }, [preview, view]);

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][
    month - 1
  ];
  const remainingDays = daysInMonth - currentDay + 1;
  const left = monthlyLimit - totalSpent;
  const perDayLeft = left / remainingDays;

  useEffect(() => {
    if (preview || location.state?.from !== 'add') return;
    progress.set(1);
    isAnimatingRef.current = true;
    animate(progress, 0, {
      type: 'spring', stiffness: 300, damping: 32,
      onComplete: () => { isAnimatingRef.current = false; },
    });
    navigate('/', { replace: true, state: null });
  }, [location.state, navigate, progress, preview, isAnimatingRef]);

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
          <SpendingOverview
            totalSpent={totalSpent}
            todaySpent={todaySpent}
            left={left}
            perDayLeft={perDayLeft}
            monthlyLimit={monthlyLimit}
            isLoading={isLoading}
            view={view}
          />
        </div>
      </motion.main>
      {overlay}
    </motion.div>
  );
}
