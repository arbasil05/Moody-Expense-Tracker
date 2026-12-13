import { useLayoutEffect, useRef, useState } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { PILL_SPRING, SQUISH_OVERSHOOT, SQUISH_SCALE_X, SQUISH_SCALE_Y } from '../../ui/animationSprings.js';

export function useSegmentedThumb(position, reduceMotion) {
  const compression = useMotionValue(0);
  const scaleX = useTransform(compression, [-0.28, 0, 1], [SQUISH_OVERSHOOT, 1, SQUISH_SCALE_X]);
  const scaleY = useTransform(compression, [-0.28, 0, 1], [SQUISH_OVERSHOOT, 1, SQUISH_SCALE_Y]);
  const animation = useRef(null);
  const sliding = useRef(false);

  useLayoutEffect(() => {
    if (reduceMotion) compression.set(0);
    return () => animation.current?.stop();
  }, [compression, reduceMotion]);

  function squish() {
    if (reduceMotion || sliding.current) return;
    animation.current?.stop();
    animation.current = animate(compression, 1, {
      duration: 0.065,
      ease: 'easeOut',
      onComplete: () => {
        // The return velocity gives the shared spring one small overshoot.
        animation.current = animate(compression, 0, { ...PILL_SPRING, velocity: -37 });
      },
    });
  }

  return {
    squish,
    trackProps: {
      animate: { x: position },
      style: { scaleX, scaleY, transformOrigin: 'center' },
      transition: reduceMotion ? { duration: 0 } : PILL_SPRING,
      onAnimationStart: () => {
        sliding.current = !reduceMotion;
        animation.current?.stop();
        compression.set(0);
      },
      onAnimationComplete: () => { sliding.current = false; },
    },
  };
}

export function AnimatedPillFill({ className }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.span
      className={className}
      initial={reduceMotion ? { opacity: 0 } : { scaleX: 1, scaleY: 1 }}
      animate={reduceMotion
        ? { opacity: 1 }
        : { scaleX: [1, 1.18, 0.94, 1], scaleY: [1, 0.86, 1.04, 1] }}
      transition={{ duration: reduceMotion ? 0.15 : 0.35, ease: 'easeOut' }}
    />
  );
}

export function AnimatedSegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  trackClassName,
  pillClassName,
  activeClassName,
  disabled = false,
}) {
  const controlRef = useRef(null);
  const trackRef = useRef(null);
  const optionRefs = useRef(new Map());
  const [indicator, setIndicator] = useState({ x: 0, width: 0 });
  const reduceMotion = useReducedMotion();
  const thumb = useSegmentedThumb(indicator.x, reduceMotion);

  useLayoutEffect(() => {
    const control = controlRef.current;
    const activeOption = optionRefs.current.get(value);
    if (!control || !trackRef.current || !activeOption) return undefined;

    function measureIndicator() {
      if (!activeOption.offsetWidth) return;
      const controlBounds = control.getBoundingClientRect();
      const optionBounds = activeOption.getBoundingClientRect();
      const next = {
        x: optionBounds.left - controlBounds.left - trackRef.current.offsetLeft,
        width: optionBounds.width,
      };
      setIndicator((current) =>
        Math.abs(current.x - next.x) < 0.5 && Math.abs(current.width - next.width) < 0.5
          ? current : next,
      );
    }

    measureIndicator();
    const observer = new ResizeObserver(measureIndicator);
    observer.observe(control);
    return () => observer.disconnect();
  }, [options, value]);

  return (
    <div ref={controlRef} className={className} role="group" aria-label={ariaLabel}>
      <motion.div
        key={indicator.width > 0 ? "ready" : "measuring"}
        initial={false}
        ref={trackRef}
        className={trackClassName}
        {...thumb.trackProps}
        style={{ ...thumb.trackProps.style, width: indicator.width }}
        aria-hidden="true"
      >
        <AnimatePresence initial={false}>
          <AnimatedPillFill key={value} className={pillClassName} />
        </AnimatePresence>
      </motion.div>
      {options.map((option) => (
        <button
          key={option.value}
          ref={(element) => {
            if (element) optionRefs.current.set(option.value, element);
            else optionRefs.current.delete(option.value);
          }}
          type="button"
          disabled={disabled}
          className={option.value === value ? activeClassName : ''}
          aria-pressed={option.value === value}
          data-segment-option=""
          onClick={() => {
            if (disabled) return;
            if (option.value === value) thumb.squish();
            else onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
