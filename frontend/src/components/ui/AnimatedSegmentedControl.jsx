import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PILL_SPRING } from '../../ui/animationSprings.js';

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

  useLayoutEffect(() => {
    const control = controlRef.current;
    const track = trackRef.current;
    const activeOption = optionRefs.current.get(value);
    if (!control || !track || !activeOption) return undefined;

    function measureIndicator() {
      const controlBounds = control.getBoundingClientRect();
      const optionBounds = activeOption.getBoundingClientRect();
      const next = {
        x: optionBounds.left - controlBounds.left - track.offsetLeft,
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
        ref={trackRef}
        className={trackClassName}
        style={{ width: indicator.width }}
        animate={{ x: indicator.x }}
        transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
        aria-hidden="true"
      >
        <AnimatedPillFill key={value} className={pillClassName} />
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
          onClick={() => {
            if (!disabled) onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
