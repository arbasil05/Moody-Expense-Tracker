import { useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { vibrate } from '../ui/haptics.js';
import { dismissToast, endToastTransition, startToastTransition } from '../judge/toastStore.js';

export const OPEN_FROM_TAP_X = false;

function SwipeOverlayTarget({ path, activeTarget, children }) {
  const display = useTransform(activeTarget, (target) =>
    target === path || target.startsWith(`${path}?`) ? 'block' : 'none');
  return <motion.div style={{ display }}>{children}</motion.div>;
}

export function useSwipeUp(
  routes,
  previews,
  { blockSelector, onCommit, canSwipeUp, onNavigate } = {},
) {
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const progress = useMotionValue(0);
  const fingerX = useMotionValue(window.innerWidth / 2);
  const activeDirection = useMotionValue(Object.keys(routes)[0]);
  const activeTarget = useMotionValue(Object.values(routes)[0]);
  const direction = useRef(null);
  const wasAboveThreshold = useRef(false);
  const movedRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const blockedRef = useRef(false);
  const upEnabledRef = useRef(true);
  const activePointers = useRef(new Set());
  const multiTouchRef = useRef(false);
  const animationRef = useRef(null);

  const opacity = useTransform(progress, [0, 0.25, 0.5, 0.8, 1], [1, 0.75, 0.4, 0.1, 0]);
  const x = useTransform([progress, activeDirection], ([amount, axis]) =>
    reduceMotion ? 0 : axis === 'left' ? -18 * amount : axis === 'right' ? 18 * amount : 0);
  const y = useTransform([progress, activeDirection], ([amount, axis]) =>
    reduceMotion ? 0 : axis === 'up' ? -18 * amount : axis === 'down' ? 18 * amount : 0);
  const clipPath = useTransform([progress, fingerX, activeDirection], ([amount, x, axis]) => {
    const horizontal = axis === 'left' || axis === 'right';
    const width = horizontal ? window.innerHeight : window.innerWidth;
    const height = horizontal ? window.innerWidth : window.innerHeight;
    const tipY = height * (1 - amount);
    const edgeY = Math.min(height, tipY + height * 0.75 * Math.sin(Math.PI * amount) * (1 - amount));
    const halfWidth = width * Math.min(1, amount * 1.5);
    const left = Math.max(0, x - halfWidth);
    const right = Math.min(width, x + halfWidth);
    const point = (cross, main) => horizontal
      ? `${axis === 'right' ? height - main : main} ${cross}`
      : `${cross} ${axis === 'down' ? height - main : main}`;
    return `path('M ${point(0, height)} L ${point(0, edgeY)} C ${point(left, edgeY)}, ${point(x - halfWidth * 0.35, tipY)}, ${point(x, tipY)} C ${point(x + halfWidth * 0.35, tipY)}, ${point(right, edgeY)}, ${point(width, edgeY)} L ${point(width, height)} Z')`;
  });

  function navigateAfterTransition(destination, axis, options = {}) {
    if (options.onComplete) {
      options.onComplete();
      return;
    }
    if (onNavigate) {
      onNavigate(destination, axis, options);
      return;
    }
    const defaultOptions = destination === '/add' && location.pathname !== '/'
      ? { state: { from: location.pathname } } : undefined;
    navigate(destination, options.navigateOptions || defaultOptions);
  }

  function animateCommittedTransition(destination, axis, options = {}) {
    if (isAnimatingRef.current) return false;
    isAnimatingRef.current = true;
    startToastTransition();
    activeDirection.set(axis);
    activeTarget.set(destination);
    onCommit?.(axis);
    const startProgress = progress.get();
    animationRef.current = animate(progress, 1, {
      duration: 0.35 + 0.45 * (1 - startProgress),
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        if (multiTouchRef.current) {
          isAnimatingRef.current = false;
          endToastTransition();
          return;
        }
        isAnimatingRef.current = false;
        animationRef.current = null;
        vibrate(18);
        navigateAfterTransition(destination, axis, options);
      },
    });
    return true;
  }

  function playTransition(destination, {
    direction: axis = 'up',
    startX,
    navigateOptions,
    onComplete,
  } = {}) {
    if (isAnimatingRef.current) return false;
    direction.current = axis;
    wasAboveThreshold.current = false;
    progress.set(0);
    activeDirection.set(axis);
    activeTarget.set(destination);
    fingerX.set(Number.isFinite(startX) ? startX : window.innerWidth / 2);
    return animateCommittedTransition(destination, axis, { navigateOptions, onComplete });
  }

  function openAdd({ editId, x } = {}) {
    if (typeof editId !== 'string' || !editId || isAnimatingRef.current) return false;
    return playTransition(`/add?edit=${encodeURIComponent(editId)}`, {
      direction: 'up',
      startX: OPEN_FROM_TAP_X && Number.isFinite(x) ? x : window.innerWidth / 2,
      navigateOptions: { state: { from: location.pathname } },
    });
  }

  function handlePan(event, info) {
    const distance = Math.hypot(info.offset.x, info.offset.y);
    if (distance > 8 && !movedRef.current) dismissToast();
    if (distance > 8) movedRef.current = true;
    if (multiTouchRef.current || isAnimatingRef.current || blockedRef.current) return;
    if (direction.current === null && distance > 8) {
      const vertical = Math.abs(info.offset.y) > Math.abs(info.offset.x);
      const candidate = vertical ? (info.offset.y < 0 ? 'up' : 'down')
        : info.offset.x < 0 ? 'left' : 'right';
      const allowed = routes[candidate] && (candidate !== 'up' || upEnabledRef.current);
      direction.current = allowed ? candidate : 'other';
      if (allowed) {
        startToastTransition();
        activeDirection.set(candidate);
        activeTarget.set(routes[candidate]);
      }
    }
    if (direction.current === null || direction.current === 'other') return;
    const horizontal = direction.current === 'left' || direction.current === 'right';
    const sign = direction.current === 'right' || direction.current === 'down' ? 1 : -1;
    fingerX.set(horizontal ? info.point.y : info.point.x);
    const next = Math.min(1, Math.max(0, sign * (horizontal ? info.offset.x : info.offset.y) /
      ((horizontal ? window.innerWidth : window.innerHeight) * 0.7)));
    progress.set(next);
    if (next > 0.35 && !wasAboveThreshold.current) vibrate(10);
    wasAboveThreshold.current = next > 0.35;
  }

  function finishPan(event, info) {
    if (multiTouchRef.current || isAnimatingRef.current || blockedRef.current) return;
    const wasUpward = direction.current !== null && direction.current !== 'other';
    const horizontal = direction.current === 'left' || direction.current === 'right';
    const sign = direction.current === 'right' || direction.current === 'down' ? 1 : -1;
    const destination = routes[direction.current];
    const committedDirection = direction.current;
    const shouldCommit = wasUpward && (progress.get() > 0.35 ||
      sign * (horizontal ? info.velocity.x : info.velocity.y) > 500);
    direction.current = null;
    wasAboveThreshold.current = false;
    if (!wasUpward) return;
    if (shouldCommit) {
      animateCommittedTransition(destination, committedDirection);
    } else if (progress.get() > 0) {
      isAnimatingRef.current = true;
      animationRef.current = animate(progress, 0, {
        type: 'spring', stiffness: 300, damping: 32,
        onComplete: () => {
          isAnimatingRef.current = false;
          animationRef.current = null;
          endToastTransition();
        },
      });
    } else {
      endToastTransition();
    }
  }

  function endPointer(event) {
    activePointers.current.delete(event.pointerId);
    if (activePointers.current.size === 0) multiTouchRef.current = false;
  }

  return {
    progress,
    movedRef,
    isAnimatingRef,
    playTransition,
    openAdd,
    contentStyle: { opacity, x, y },
    gestureProps: {
      onPointerDownCapture: (event) => {
        activePointers.current.add(event.pointerId);
        if (activePointers.current.size > 1) {
          multiTouchRef.current = true;
          movedRef.current = true;
          direction.current = null;
          wasAboveThreshold.current = false;
          blockedRef.current = true;
          animationRef.current?.stop();
          animationRef.current = null;
          if (progress.get() > 0) {
            isAnimatingRef.current = true;
            animationRef.current = animate(progress, 0, {
              type: 'spring',
              stiffness: 300,
              damping: 32,
              onComplete: () => {
                isAnimatingRef.current = false;
                animationRef.current = null;
                endToastTransition();
              },
            });
          } else {
            isAnimatingRef.current = false;
            endToastTransition();
          }
          return;
        }
        movedRef.current = false;
        direction.current = null;
        blockedRef.current = Boolean(blockSelector && event.target.closest(blockSelector));
        upEnabledRef.current = canSwipeUp ? canSwipeUp() : true;
      },
      onPointerUpCapture: endPointer,
      onPointerCancelCapture: endPointer,
      onPan: handlePan,
      onPanEnd: finishPan,
      onClickCapture: (event) => {
        if (movedRef.current || isAnimatingRef.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
    },
    overlay: Object.keys(previews).length ? (
      <motion.div
        aria-hidden="true"
        inert
        style={{ position: 'fixed', inset: 0, zIndex: 10, pointerEvents: 'none', clipPath }}
      >
        {Object.entries(previews).map(([path, content]) => (
          <SwipeOverlayTarget key={path} path={path} activeTarget={activeTarget}>
            {content}
          </SwipeOverlayTarget>
        ))}
      </motion.div>
    ) : null,
  };
}
