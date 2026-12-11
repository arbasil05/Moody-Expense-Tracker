import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatInrFromPaise } from '../../hooks/useDashboard.js';
import { AnimatedAmount, hasAnimatedAmountIntroPlayed } from '../ui/AnimatedAmount.jsx';

let lastShownIncomeThisMonth = null;

export function SpendingOverview({
  totalSpent,
  todaySpent,
  left,
  incomeThisMonth = 0,
  isLoading,
  view,
  animateAmount = true,
}) {
  const reduceMotion = useReducedMotion();
  const [incomeIntroComplete, setIncomeIntroComplete] = useState(false);
  const waitingForIntro = animateAmount && view === 'spent' && totalSpent > 0 &&
    !reduceMotion && !hasAnimatedAmountIntroPlayed();
  const showIncome = incomeThisMonth > 0 && (!waitingForIntro || incomeIntroComplete);
  const animateIncomeChange = lastShownIncomeThisMonth !== null &&
    lastShownIncomeThisMonth !== incomeThisMonth;
  const completeIncomeIntro = useCallback(() => setIncomeIntroComplete(true), []);

  useEffect(() => {
    if (animateAmount && view === 'spent' && !isLoading) {
      lastShownIncomeThisMonth = incomeThisMonth;
    }
  }, [animateAmount, incomeThisMonth, isLoading, view]);

  const availableDetail = isLoading ? '— in hand' : (
    <>
      {formatInrFromPaise(left)} in hand
      <AnimatePresence mode="wait" initial={reduceMotion ? false : animateIncomeChange}>
        {showIncome && (
          <motion.span
            className="spending-income-this-month"
            key={incomeThisMonth}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            {' · '}+{formatInrFromPaise(incomeThisMonth)} this month
          </motion.span>
        )}
      </AnimatePresence>
    </>
  );
  const values = {
    spent: ["You've spent", totalSpent, availableDetail],
    left: [left < 0 ? "You're short by" : 'You have left', Math.abs(left), 'in hand'],
    today: ["Today you've spent", todaySpent, null],
  };
  const [label, amount, detail] = values[view];

  function lineMotion(index) {
    return {
      initial: { opacity: 0, y: reduceMotion ? 0 : 8 },
      animate: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.2, delay: index * 0.035 },
      },
      exit: {
        opacity: 0,
        y: reduceMotion ? 0 : -8,
        transition: { duration: 0.15, delay: (2 - index) * 0.025 },
      },
    };
  }

  return (
    <section className="spending-overview" aria-label="Spending overview">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div className="spending-lines" key={view}>
          <motion.p className="spending-label" {...lineMotion(0)}>{label}</motion.p>
          <motion.div className="spending-amount" {...lineMotion(1)}>
            {isLoading ? '—' : view === 'left'
              ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount / 100)
              : view === 'spent'
                ? (
                  <AnimatedAmount
                    value={amount}
                    animate={animateAmount}
                    onIntroComplete={completeIncomeIntro}
                  />
                )
                : formatInrFromPaise(amount)}
          </motion.div>
          {detail && <motion.p className="spending-limit" {...lineMotion(2)}>{detail}</motion.p>}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
