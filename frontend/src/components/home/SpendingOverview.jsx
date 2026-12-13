import { useEffect, useState } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { formatInrFromPaise } from '../../hooks/useDashboard.js';
import { AnimatedAmount, hasAnimatedAmountIntroPlayed } from '../ui/AnimatedAmount.jsx';
import {
  FLICKER_OPACITY, FLICKER_PERIOD, JITTER_PERIOD_X, JITTER_PERIOD_Y, LABEL_OFFSET,
  LABEL_TRANSITION, MOODS, SOFT_RED, TWITCH_DELAY, TWITCH_DISTANCE, TWITCH_DURATION,
} from '../../judge/moodConfig.js';

let lastVisibleCopy;

export function SpendingOverview({
  totalSpent,
  periodSpent,
  todaySpent,
  left,
  isLoading,
  view,
  animateAmount = true,
  moodCopy,
  mood,
  pageVisible,
  jitter = 0,
}) {
  const reduceMotion = useReducedMotion();
  const [landed, setLanded] = useState(null);
  const [entry] = useState(() => ({ laterVisit: hasAnimatedAmountIntroPlayed(), moodCopy, totalSpent }));
  const { laterVisit } = entry;
  const [shownCopy, setShownCopy] = useState(() => laterVisit ? lastVisibleCopy ?? moodCopy : null);
  // Only the initial landing gates mood effects. Filter rolls keep them running.
  const settled = landed !== null;
  let copy = null;
  if (moodCopy && !isLoading) {
    if (settled || reduceMotion || (!animateAmount && laterVisit)) copy = moodCopy;
    else if (laterVisit && landed === null && entry.totalSpent === totalSpent) copy = shownCopy;
  }
  const severe = Boolean(MOODS[mood]?.severe);
  const jitterActive = view === 'spent' && !isLoading && settled && jitter > 0;
  const twitchX = useMotionValue(0);
  const twitchActive = severe && jitterActive && pageVisible;

  useEffect(() => {
    if (!twitchActive) return;
    let timer;
    let snap;
    function schedule() {
      const [min, max] = TWITCH_DELAY;
      timer = setTimeout(() => {
        if (document.hidden) return;
        const offset = Math.random() < 0.5 ? -TWITCH_DISTANCE : TWITCH_DISTANCE;
        snap = animate(twitchX, [0, offset, 0], { duration: TWITCH_DURATION });
        schedule();
      }, min + Math.random() * (max - min));
    }
    schedule();
    return () => {
      clearTimeout(timer);
      snap?.stop();
      twitchX.set(0);
    };
  }, [twitchActive, twitchX]);

  useEffect(() => {
    if (entry.laterVisit && animateAmount) setShownCopy(entry.moodCopy);
  }, [animateAmount, entry]);

  useEffect(() => {
    if (animateAmount && view === 'spent' && !isLoading) lastVisibleCopy = copy;
  }, [animateAmount, isLoading, copy, view]);

  const availableDetail = isLoading ? '— in hand' : `${formatInrFromPaise(left)} in hand`;
  const values = {
    spent: [copy?.top || "You've spent", periodSpent, availableDetail],
    left: [left < 0 ? "You're short by" : 'You have left', Math.abs(left), 'in hand'],
    today: ["Today you've spent", todaySpent, null],
  };
  const [viewLabel, amount, detail] = values[view];
  const spentLine = view === 'spent' ? copy?.spent : null;
  const flicker = severe && !isLoading && animateAmount && !reduceMotion && (view !== 'spent' || settled);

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
            <motion.div style={{ x: twitchX }}>
            <div className={jitterActive ? 'spending-jitter-x' : undefined} style={jitterActive ? {
              '--jitter-distance': `${jitter}px`,
              '--jitter-period-x': JITTER_PERIOD_X,
              '--jitter-period-y': JITTER_PERIOD_Y,
            } : undefined}>
            <div className={jitterActive ? 'spending-jitter-y' : undefined}>
            {isLoading || !Number.isFinite(amount) ? '—' : view === 'left'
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
          </motion.div>
          </div>
          <div className={view === 'left' ? 'spending-caption spending-caption--compact' : 'spending-caption'}>
            <AnimatePresence initial={false}>
              {spentLine && (
                <motion.span key={spentLine}
                  style={{ color: copy.state === 'panic' || MOODS[copy.state]?.severe ? SOFT_RED : undefined }}
                  initial={{ opacity: reduceMotion ? 1 : 0 }}
                  animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  transition={reduceMotion ? { duration: 0 } : LABEL_TRANSITION}
                >
                  {spentLine}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          {detail && (
            <motion.p className="spending-limit" {...lineMotion(2)}>
              <span className={flicker ? 'spending-limit-flicker' : undefined} style={{
                color: severe && !isLoading ? SOFT_RED : undefined,
                '--flicker-period': FLICKER_PERIOD,
                '--flicker-opacity': FLICKER_OPACITY,
              }}>
                {detail}
              </span>
            </motion.p>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
