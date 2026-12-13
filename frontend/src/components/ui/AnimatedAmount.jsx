import {
  animate,
  motion,
  useAnimate,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export const ROLL_DURATION = 1200;
export const STAGGER = 20;
export const MAX_BLUR = 4;
export const MAX_STRETCH = 1.15;
export const BOUNCE_SCALE = 1.12;
export const BOUNCE_UNDERSHOOT = 0.97;
export const BOUNCE_DURATION = 450;
export const USE_GHOST_BLUR_FALLBACK = false;
export const NEW_SESSION_AFTER_MS = null;

const SMALL_EFFECT_FACTOR = 0.6;
const MAX_DIGIT_SPEED = 1000;
const STRIP_BASE_INDEX = 50;
const DIGIT_STRIP = Array.from({ length: 120 }, (_, index) => String(index % 10));
const amountFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

let introPlayed = false;
let lastShownValue = null;
let backgroundedAt = null;

export function hasAnimatedAmountIntroPlayed() {
  return introPlayed;
}

function resetSessionState() {
  introPlayed = false;
  lastShownValue = null;
  backgroundedAt = null;
}

export function resetAnimatedAmountSessionForTesting() {
  if (import.meta.env.DEV) resetSessionState();
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__resetAnimatedAmountSessionForTesting = resetAnimatedAmountSessionForTesting;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      backgroundedAt = Date.now();
      return;
    }

    if (backgroundedAt === null) return;
    const elapsed = Date.now() - backgroundedAt;
    backgroundedAt = null;
    if (NEW_SESSION_AFTER_MS !== null && elapsed > NEW_SESSION_AFTER_MS) {
      resetSessionState();
    }
  });
}

function toWholeRupees(value) {
  return Math.round((Number(value) || 0) / 100);
}

function formatAmount(value) {
  return amountFormatter.format(value);
}

function getDigitSteps(from, to, direction) {
  if (from === to || direction === 0) return 0;
  if (direction > 0) return (to - from + 10) % 10;
  return -((from - to + 10) % 10);
}

function getInitialRoll(target, shouldAnimate) {
  if (!shouldAnimate) return { from: target, kind: 'static', markIntro: false };
  if (!introPlayed) {
    return target === 0
      ? { from: target, kind: 'static', markIntro: true }
      : { from: 0, kind: 'intro', markIntro: false };
  }
  if (lastShownValue !== null && target !== lastShownValue) {
    return { from: lastShownValue, kind: 'small', markIntro: false };
  }
  return { from: target, kind: 'static', markIntro: false };
}

function createRoll(fromValue, toValue, id, kind, markIntro = false) {
  const from = Math.max(0, fromValue);
  const to = Math.max(0, toValue);
  const fromDigits = String(from);
  const toDigits = String(to);
  const direction = Math.sign(to - from);
  const intensity = kind === 'intro' ? 1 : kind === 'small' ? SMALL_EFFECT_FACTOR : 0;
  const parts = amountFormatter.formatToParts(to);
  const units = [];
  let digitIndex = 0;

  parts.forEach((part, partIndex) => {
    if (part.type !== 'integer') {
      units.push({
        type: 'static',
        key: `part-${partIndex}`,
        value: part.value,
      });
      return;
    }

    for (const digit of part.value) {
      const place = toDigits.length - digitIndex - 1;
      const fromDigit = Number(fromDigits[fromDigits.length - place - 1] || 0);
      units.push({
        type: 'digit',
        key: `digit-${place}`,
        place,
        fromDigit,
        toDigit: Number(digit),
      });
      digitIndex += 1;
    }
  });

  return {
    id,
    from,
    to,
    direction,
    intensity,
    duration: kind === 'small' ? ROLL_DURATION * 0.55 : ROLL_DURATION,
    hasChanged: from !== to && kind !== 'static',
    kind,
    markIntro,
    units,
  };
}

function DigitStrip() {
  return DIGIT_STRIP.map((digit, index) => (
    <span className="animated-digit" key={index}>{digit}</span>
  ));
}

function RollingDigit({
  filterId,
  fromDigit,
  toDigit,
  place,
  direction,
  rollId,
  duration,
  intensity,
  totalDigits,
  shouldBounce,
  kind,
  onVelocity,
  onAnimationStart,
  onSettled,
}) {
  const windowRef = useRef(null);
  const heightRef = useRef(0);
  const initializedRef = useRef(false);
  const targetIndexRef = useRef(STRIP_BASE_INDEX + fromDigit);
  const lastDigitRef = useRef(fromDigit);
  const y = useMotionValue(0);
  const stretch = useMotionValue(1);
  const ghostOneY = useMotionValue(0);
  const ghostTwoY = useMotionValue(0);
  const ghostOneOpacity = useMotionValue(0);
  const ghostTwoOpacity = useMotionValue(0);

  useLayoutEffect(() => {
    const height = windowRef.current?.getBoundingClientRect().height || 0;
    heightRef.current = height;
    if (height && !initializedRef.current) {
      targetIndexRef.current = STRIP_BASE_INDEX + fromDigit;
      lastDigitRef.current = fromDigit;
      y.set(-targetIndexRef.current * height);
      initializedRef.current = true;
    }
  }, [fromDigit, y]);

  useEffect(() => {
    const height = heightRef.current;
    if (!height || !initializedRef.current) return undefined;

    const previousDigit = lastDigitRef.current;
    const steps = getDigitSteps(previousDigit, toDigit, direction);
    lastDigitRef.current = toDigit;

    let currentIndex = -y.get() / height;
    const cycleShift = Math.round((currentIndex - STRIP_BASE_INDEX) / 10) * 10;
    if (cycleShift !== 0) {
      y.set(y.get() + cycleShift * height);
      targetIndexRef.current -= cycleShift;
      currentIndex -= cycleShift;
    }

    if (steps !== 0) {
      if (direction > 0) {
        const nextIndex = Math.ceil(currentIndex - 0.0001);
        targetIndexRef.current =
          nextIndex + ((toDigit - (nextIndex % 10) + 10) % 10);
      } else {
        const previousIndex = Math.floor(currentIndex + 0.0001);
        targetIndexRef.current =
          previousIndex - ((previousIndex % 10 - toDigit + 10) % 10);
      }
    }

    const targetY = -targetIndexRef.current * height;
    if (Math.abs(targetY - y.get()) < 0.5) {
      y.set(targetY);
      stretch.set(1);
      onVelocity(rollId, place, 0);
      onSettled(rollId, place, totalDigits, shouldBounce, kind);
      return undefined;
    }

    const unsubscribe = y.on('change', (value) => {
      const speed = y.getVelocity();
      const strength = Math.min(1, Math.abs(speed) / MAX_DIGIT_SPEED) * intensity;
      const ghostDirection = speed < 0 ? 1 : -1;

      onAnimationStart(rollId, kind);
      onVelocity(rollId, place, strength);
      stretch.set(1 + (MAX_STRETCH - 1) * strength);

      if (USE_GHOST_BLUR_FALLBACK) {
        ghostOneY.set(value + ghostDirection * height * 0.05);
        ghostTwoY.set(value + ghostDirection * height * 0.1);
        ghostOneOpacity.set(strength * 0.2);
        ghostTwoOpacity.set(strength * 0.1);
      }
    });

    const controls = animate(y, targetY, {
      type: 'spring',
      duration: duration / 1000,
      bounce: 0.04,
      delay: (place * STAGGER) / 1000,
      onComplete: () => {
        unsubscribe();
        y.set(-(STRIP_BASE_INDEX + toDigit) * height);
        targetIndexRef.current = STRIP_BASE_INDEX + toDigit;
        stretch.set(1);
        ghostOneOpacity.set(0);
        ghostTwoOpacity.set(0);
        onVelocity(rollId, place, 0);
        onSettled(rollId, place, totalDigits, shouldBounce, kind);
      },
    });

    return () => {
      controls.stop();
      unsubscribe();
      onVelocity(rollId, place, 0);
    };
  }, [
    direction,
    duration,
    fromDigit,
    intensity,
    kind,
    onAnimationStart,
    onSettled,
    onVelocity,
    place,
    rollId,
    shouldBounce,
    totalDigits,
    toDigit,
    y,
    stretch,
    ghostOneOpacity,
    ghostOneY,
    ghostTwoOpacity,
    ghostTwoY,
  ]);

  return (
    <span className="animated-digit-window" ref={windowRef} aria-hidden="true">
      <motion.span
        className="animated-digit-strip"
        style={{ y, scaleY: stretch, filter: !intensity || USE_GHOST_BLUR_FALLBACK ? 'none' : `url(#${filterId})` }}
      >
        <DigitStrip />
      </motion.span>
      {USE_GHOST_BLUR_FALLBACK && (
        <>
          <motion.span
            className="animated-digit-strip animated-digit-ghost"
            style={{ y: ghostOneY, opacity: ghostOneOpacity }}
          >
            <DigitStrip />
          </motion.span>
          <motion.span
            className="animated-digit-strip animated-digit-ghost"
            style={{ y: ghostTwoY, opacity: ghostTwoOpacity }}
          >
            <DigitStrip />
          </motion.span>
        </>
      )}
    </span>
  );
}

export function AnimatedAmount({
  value,
  animate: shouldAnimate = true,
  changeOnly = false,
  onRollComplete,
}) {
  const target = toWholeRupees(value);
  const [roll, setRoll] = useState(() => {
    const plan = getInitialRoll(target, shouldAnimate && !changeOnly);
    return createRoll(plan.from, target, 0, plan.kind, plan.markIntro);
  });
  const [previousTarget, setPreviousTarget] = useState(target);
  const [bounceId, setBounceId] = useState(null);
  const reducedMotion = useReducedMotion();
  const filterId = useId().replace(/:/g, '');
  const filterRef = useRef(null);
  const velocitiesRef = useRef(new Map());
  const settledPlacesRef = useRef(new Set());
  const activeRollIdRef = useRef(roll.id);
  const latestTargetRef = useRef(target);
  const shouldAnimateRef = useRef(shouldAnimate);
  const unmountTokenRef = useRef(null);
  const [scope, animateScope] = useAnimate();
  const digitCount = roll.units.filter((unit) => unit.type === 'digit').length;
  const displayValue = formatAmount(target);

  if (target !== previousTarget) {
    const from = previousTarget;
    const id = roll.id + 1;
    let nextRoll;

    if (!shouldAnimate) {
      nextRoll = createRoll(target, target, id, 'static');
    } else if (reducedMotion) {
      nextRoll = createRoll(target, target, id, 'static', !introPlayed);
    } else {
      nextRoll = createRoll(from, target, id, 'small');
    }

    setRoll(nextRoll);
    setPreviousTarget(target);
    if (bounceId !== null) setBounceId(null);
  }

  useLayoutEffect(() => {
    if (shouldAnimate && roll.kind === 'intro') introPlayed = true;
    activeRollIdRef.current = roll.id;
    velocitiesRef.current.clear();
    settledPlacesRef.current.clear();
    filterRef.current?.setAttribute('stdDeviation', '0 0');
  }, [roll.id, roll.kind, shouldAnimate]);

  useLayoutEffect(() => {
    latestTargetRef.current = target;
    shouldAnimateRef.current = shouldAnimate && !changeOnly;
  }, [changeOnly, shouldAnimate, target]);

  useEffect(() => {
    if (changeOnly || !shouldAnimate || roll.to !== target) return;
    if (reducedMotion || roll.kind === 'static') {
      if (roll.markIntro || roll.kind === 'intro' || !introPlayed) introPlayed = true;
      lastShownValue = target;
      onRollComplete?.(target);
    }
  }, [changeOnly, onRollComplete, reducedMotion, roll, shouldAnimate, target]);

  useEffect(() => {
    const token = {};
    unmountTokenRef.current = token;
    return () => {
      queueMicrotask(() => {
        if (unmountTokenRef.current === token && shouldAnimateRef.current) {
          lastShownValue = latestTargetRef.current;
        }
      });
    };
  }, []);

  const onVelocity = useCallback((rollId, place, strength) => {
    if (rollId !== activeRollIdRef.current) return;
    velocitiesRef.current.set(place, strength);
    const peak = Math.max(0, ...velocitiesRef.current.values());
    const blur = MAX_BLUR * peak;
    filterRef.current?.setAttribute(
      'stdDeviation',
      blur > 0 ? `0 ${blur.toFixed(2)}` : '0 0',
    );
  }, []);

  const onAnimationStart = useCallback((rollId, kind) => {
    if (rollId === activeRollIdRef.current && kind === 'intro') {
      introPlayed = true;
    }
  }, []);

  const onSettled = useCallback((rollId, place, total, shouldBounce) => {
    if (rollId !== activeRollIdRef.current) return;
    settledPlacesRef.current.add(place);
    if (settledPlacesRef.current.size >= total) {
      if (shouldBounce && !reducedMotion) setBounceId(rollId);
    }
  }, [reducedMotion]);

  useEffect(() => {
    if (
      bounceId !== roll.id
      || reducedMotion
      || !roll.hasChanged
      || roll.kind === 'static'
    ) return undefined;
    const peak = 1 + (BOUNCE_SCALE - 1) * roll.intensity;
    const undershoot = 1 - (1 - BOUNCE_UNDERSHOOT) * roll.intensity;
    const controls = animateScope(
      scope.current,
      { scale: [1, peak, undershoot, 1] },
      {
        type: 'spring',
        duration: BOUNCE_DURATION / 1000,
        bounce: 0.28,
        onComplete: () => {
          if (activeRollIdRef.current !== roll.id) return;
          if (roll.kind === 'intro') {
            introPlayed = true;
          }
          lastShownValue = latestTargetRef.current;
          onRollComplete?.(latestTargetRef.current);
        },
      },
    );
    return () => controls.stop();
  }, [animateScope, bounceId, onRollComplete, reducedMotion, roll, scope]);

  if (!shouldAnimate || reducedMotion || roll.kind === 'static') {
    return (
      <span className="animated-amount" aria-label={displayValue} aria-live="off">
        {displayValue}
      </span>
    );
  }

  return (
    <>
      {!changeOnly && !USE_GHOST_BLUR_FALLBACK && (
        <svg className="animated-amount-filter" aria-hidden="true" focusable="false">
          <defs>
            <filter
              id={filterId}
              x="-20%"
              y="-50%"
              width="140%"
              height="200%"
            >
              <feGaussianBlur
                ref={filterRef}
                in="SourceGraphic"
                stdDeviation="0 0"
              />
            </filter>
          </defs>
        </svg>
      )}
      <motion.span
        ref={scope}
        className="animated-amount"
        aria-label={displayValue}
        aria-live="off"
      >
        {roll.units.map((unit) => (
          unit.type === 'digit' ? (
            <RollingDigit
              key={unit.key}
              filterId={filterId}
              fromDigit={unit.fromDigit}
              toDigit={unit.toDigit}
              place={unit.place}
              direction={roll.direction}
              rollId={roll.id}
              duration={roll.duration}
              intensity={changeOnly ? 0 : roll.intensity}
              totalDigits={digitCount}
              shouldBounce={!changeOnly && roll.hasChanged}
              kind={roll.kind}
              onVelocity={onVelocity}
              onAnimationStart={onAnimationStart}
              onSettled={onSettled}
            />
          ) : (
            <span className="animated-amount-static" key={unit.key} aria-hidden="true">
              {unit.value}
            </span>
          )
        ))}
      </motion.span>
    </>
  );
}

export default AnimatedAmount;
