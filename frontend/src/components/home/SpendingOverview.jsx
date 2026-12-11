import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatInrFromPaise } from '../../hooks/useDashboard.js';

export function SpendingOverview({
  totalSpent,
  todaySpent,
  left,
  perDayLeft,
  monthlyLimit,
  isLoading,
  view,
}) {
  const reduceMotion = useReducedMotion();
  const values = {
    spent: ["You've spent", totalSpent, `of ${formatInrFromPaise(monthlyLimit)}`],
    left: ['You have left', left, `of ${formatInrFromPaise(monthlyLimit)}`],
    today: ["Today you've spent", todaySpent, `${formatInrFromPaise(perDayLeft)}/day left`],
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
            {isLoading ? '—' : formatInrFromPaise(amount)}
          </motion.div>
          <motion.p className="spending-limit" {...lineMotion(2)}>{detail}</motion.p>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
