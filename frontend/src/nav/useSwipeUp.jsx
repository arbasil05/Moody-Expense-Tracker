import { useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { vibrate } from '../ui/haptics.js';

export function useSwipeUp(targetPath, content, { initialProgress = 0, blockSelector, onCommit } = {}) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const progress = useMotionValue(initialProgress);
  const fingerX = useMotionValue(window.innerWidth / 2);
  const direction = useRef(null);
  const wasAboveThreshold = useRef(false);
  const movedRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const blockedRef = useRef(false);

  const opacity = useTransform(progress, [0, 0.25, 0.5, 0.8, 1], [1, 0.75, 0.4, 0.1, 0]);
  const y = useTransform(progress, [0, 1], [0, reduceMotion ? 0 : -18]);
  const clipPath = useTransform([progress, fingerX], ([amount, x]) => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const tipY = height * (1 - amount);
    const edgeY = Math.min(height, tipY + height * 0.75 * Math.sin(Math.PI * amount) * (1 - amount));
    const halfWidth = width * Math.min(1, amount * 1.5);
    const left = Math.max(0, x - halfWidth);
    const right = Math.min(width, x + halfWidth);
    return `path('M 0 ${height} L 0 ${edgeY} C ${left} ${edgeY}, ${x - halfWidth * 0.35} ${tipY}, ${x} ${tipY} C ${x + halfWidth * 0.35} ${tipY}, ${right} ${edgeY}, ${width} ${edgeY} L ${width} ${height} Z')`;
  });

  function handlePan(event, info) {
    const distance = Math.hypot(info.offset.x, info.offset.y);
    if (distance > 8) movedRef.current = true;
    if (isAnimatingRef.current || blockedRef.current) return;
    if (direction.current === null && distance > 8) {
      direction.current = Math.abs(info.offset.y) > Math.abs(info.offset.x) && info.offset.y < 0
        ? 'up'
        : 'other';
    }
    if (direction.current !== 'up') return;
    fingerX.set(info.point.x);
    const next = Math.min(1, Math.max(0, -info.offset.y / (window.innerHeight * 0.7)));
    progress.set(next);
    if (next > 0.35 && !wasAboveThreshold.current) vibrate(10);
    wasAboveThreshold.current = next > 0.35;
  }

  function finishPan(event, info) {
    if (isAnimatingRef.current || blockedRef.current) return;
    const wasUpward = direction.current === 'up';
    const shouldCommit = wasUpward && (progress.get() > 0.35 || info.velocity.y < -500);
    direction.current = null;
    wasAboveThreshold.current = false;
    if (!wasUpward) return;
    if (shouldCommit) {
      isAnimatingRef.current = true;
      onCommit?.();
      animate(progress, 1, {
        duration: 0.35 + 0.45 * (1 - progress.get()),
        ease: [0.22, 1, 0.36, 1],
        onComplete: () => {
          isAnimatingRef.current = false;
          vibrate(18);
          navigate(targetPath);
        },
      });
    } else if (progress.get() > 0) {
      isAnimatingRef.current = true;
      animate(progress, 0, {
        type: 'spring', stiffness: 300, damping: 32,
        onComplete: () => { isAnimatingRef.current = false; },
      });
    }
  }

  return {
    progress,
    movedRef,
    isAnimatingRef,
    contentStyle: { opacity, y },
    gestureProps: {
      onPointerDownCapture: (event) => {
        movedRef.current = false;
        direction.current = null;
        blockedRef.current = Boolean(blockSelector && event.target.closest(blockSelector));
      },
      onPan: handlePan,
      onPanEnd: finishPan,
      onClickCapture: (event) => {
        if (movedRef.current || isAnimatingRef.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
    },
    overlay: content ? (
      <motion.div
        aria-hidden="true"
        inert
        style={{ position: 'fixed', inset: 0, zIndex: 10, pointerEvents: 'none', clipPath }}
      >
        {content}
      </motion.div>
    ) : null,
  };
}
