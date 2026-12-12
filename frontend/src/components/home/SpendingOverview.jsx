import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatInrFromPaise } from '../../hooks/useDashboard.js';
import { AnimatedAmount, hasAnimatedAmountIntroPlayed } from '../ui/AnimatedAmount.jsx';
import {
  JITTER_PERIOD_X, JITTER_PERIOD_Y, LABEL_OFFSET, LABEL_TRANSITION,
} from '../../judge/moodConfig.js';

let lastVisibleLine;

export function SpendingOverview({
  totalSpent,
  todaySpent,
  left,
  isLoading,
  view,
  animateAmount = true,
  moodLine,
  jitter = 0,
}) {
  const reduceMotion = useReducedMotion();
  const [landed, setLanded] = useState(null);
  const [entry] = useState(() => ({ laterVisit: hasAnimatedAmountIntroPlayed(), moodLine }));
  const { laterVisit } = entry;
  const [shownMoodLine, setShownMoodLine] = useState(() =>
    laterVisit ? lastVisibleLine ?? moodLine : null);
  const settled = landed === Math.round(totalSpent / 100);
  const label = !moodLine || isLoading ? "You've spent"
    : (!animateAmount || reduceMotion) && laterVisit ? moodLine
      : shownMoodLine || "You've spent";

  useEffect(() => {
    if (entry.laterVisit && animateAmount) setShownMoodLine(entry.moodLine);
  }, [animateAmount, entry]);

  useEffect(() => {
    if (settled || reduceMotion) setShownMoodLine(moodLine);
  }, [moodLine, reduceMotion, settled]);

  useEffect(() => {
    if (animateAmount && view === 'spent' && !isLoading) lastVisibleLine = label;
  }, [animateAmount, isLoading, label, view]);

  const availableDetail = isLoading ? '— in hand' : `${formatInrFromPaise(left)} in hand`;
  const values = {
    spent: [label, totalSpent, availableDetail],
    left: [left < 0 ? "You're short by" : 'You have left', Math.abs(left), 'in hand'],
    today: ["Today you've spent", todaySpent, null],
  };
  const [viewLabel, amount, detail] = values[view];
  const jitterActive = view === 'spent' && !isLoading && settled && jitter > 0;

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
          <div className="spending-figure">
          <motion.div className="spending-label-slot" {...lineMotion(0)}>
            <AnimatePresence initial={false}>
              <motion.p key={viewLabel} className="spending-label"
                initial={{ opacity: reduceMotion ? 1 : 0, y: reduceMotion ? 0 : LABEL_OFFSET }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={reduceMotion ? { duration: 0 } : LABEL_TRANSITION}
              >
                {viewLabel}
              </motion.p>
            </AnimatePresence>
          </motion.div>
          <motion.div className="spending-amount" {...lineMotion(1)}>
            <div className={jitterActive ? 'spending-jitter-x' : undefined} style={jitterActive ? {
              '--jitter-distance': `${jitter}px`,
              '--jitter-period-x': JITTER_PERIOD_X,
              '--jitter-period-y': JITTER_PERIOD_Y,
            } : undefined}>
            <div className={jitterActive ? 'spending-jitter-y' : undefined}>
            {isLoading ? '—' : view === 'left'
              ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount / 100)
              : view === 'spent'
                ? (
                  <AnimatedAmount
                    value={amount}
                    animate={animateAmount}
                    onRollComplete={setLanded}
                  />
                )
                : formatInrFromPaise(amount)}
            </div>
            </div>
          </motion.div>
          </div>
          {detail && <motion.p className="spending-limit" {...lineMotion(2)}>{detail}</motion.p>}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
