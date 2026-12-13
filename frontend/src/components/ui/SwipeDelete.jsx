import { useLayoutEffect, useRef } from 'react';
import { animate, motion, useIsPresent, useMotionValue, useTransform } from 'motion/react';
import { PILL_SPRING } from '../../ui/animationSprings.js';
import './SwipeDelete.css';

const DELETE_THRESHOLD = 0.8;

export function deleteExit(reduceMotion) {
  return reduceMotion ? { opacity: 0, transition: { duration: 0.1 } } : {
    height: 0, marginBottom: 0, opacity: 0,
    transition: { delay: 0.12, duration: 0.2, ease: 'easeInOut' },
  };
}

export function SwipeDelete({ enabled, swipeRef, onDelete, reduceMotion, children, ...rowProps }) {
  const present = useIsPresent();
  const x = useMotionValue(0);
  useLayoutEffect(() => {
    // A failed delete can bring the same row back before its exit finishes.
    if (present) x.jump(0);
  }, [present, x]);
  const opacity = useTransform(x, [0, 52], [0, 1]);
  const lid = useTransform(x, [20, 180], [0, -38]);
  const moved = useRef(false);

  function start(event) {
    if (!enabled || !event.isPrimary || event.button !== 0) return;
    swipeRef.current?.x.jump(0);
    moved.current = false;
    swipeRef.current = {
      x, id: event.pointerId, left: event.clientX, top: event.clientY,
      width: event.currentTarget.getBoundingClientRect().width,
    };
    (event.target.closest('button, [role="button"]') || event.currentTarget).setPointerCapture(event.pointerId);
  }

  function move(event) {
    const drag = swipeRef.current;
    if (drag?.x !== x || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.left;
    const dy = event.clientY - drag.top;
    if (!moved.current && Math.hypot(dx, dy) > 8) {
      moved.current = true;
      drag.right = dx > Math.abs(dy);
    }
    if (drag.right) x.set(Math.max(0, Math.min(dx, drag.width)));
  }

  function finish(event) {
    const drag = swipeRef.current;
    if (drag?.x !== x || drag.id !== event.pointerId) return;
    drag.id = null;
    const dx = event.clientX - drag.left;
    if (enabled && event.type === 'pointerup' && drag.right &&
        dx > drag.width * DELETE_THRESHOLD && dx > Math.abs(event.clientY - drag.top)) {
      if (!reduceMotion) animate(x, drag.width, { duration: 0.12 });
      swipeRef.current = null;
      onDelete();
    } else if (reduceMotion) x.jump(0);
    else animate(x, 0, { ...PILL_SPRING, velocity: 0 });
  }

  return (
    <div className="swipe-delete" inert={!present} onPointerDown={start} onPointerMove={move}
      onPointerUp={finish} onPointerCancel={finish}
      onClickCapture={event => {
        if (moved.current && (event.detail || event.nativeEvent.pointerType)) event.stopPropagation();
      }}>
      <motion.svg className="swipe-delete-trash" style={{ opacity }} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 7l1 13q0 1 1 1h10q1 0 1-1l1-13M10 10v7m4-7v7" />
        <motion.path d="M3 6h18M9 6V3h6v3" style={{ rotate: reduceMotion ? 0 : lid, transformOrigin: '0% 100%' }} />
      </motion.svg>
      <motion.div {...rowProps} style={{ x }}>
        {children}
      </motion.div>
    </div>
  );
}
