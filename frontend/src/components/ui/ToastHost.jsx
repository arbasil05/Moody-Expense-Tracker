import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { MOODS } from '../../judge/moodConfig.js';
import { TOAST_ENTER_Y, TOAST_EXIT, TOAST_EXIT_Y } from '../../judge/toastConfig.js';
import { dismissToast, getToast, setToastVisit, subscribeToasts } from '../../judge/toastStore.js';
import { PILL_SPRING } from '../../ui/animationSprings.js';
import './ToastHost.css';

export function ToastHost() {
  const { key, pathname, search } = useLocation();
  const reduceMotion = useReducedMotion();
  const toast = useSyncExternalStore(subscribeToasts, getToast);

  useLayoutEffect(() => {
    setToastVisit(key, pathname, search);
  }, [key, pathname, search]);

  useEffect(() => {
    function visibilityChanged() {
      if (document.hidden) dismissToast();
    }
    function layoutChanged() {
      if (getToast()) dismissToast();
    }
    document.addEventListener('visibilitychange', visibilityChanged);
    document.addEventListener('scroll', layoutChanged, true);
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', layoutChanged);
    viewport?.addEventListener('scroll', layoutChanged);
    return () => {
      document.removeEventListener('visibilitychange', visibilityChanged);
      document.removeEventListener('scroll', layoutChanged, true);
      viewport?.removeEventListener('resize', layoutChanged);
      viewport?.removeEventListener('scroll', layoutChanged);
    };
  }, []);

  return (
    <div className="judge-toast-host" hidden={pathname === '/'}>
      <AnimatePresence>
        {toast?.visitKey === key && toast.path === pathname && (
          <motion.div className={`judge-toast is-${toast.anchor.edge}`}
            role="status" aria-live="polite"
            style={{
              '--toast-accent': (MOODS[toast.moodState] ?? MOODS.fine).color,
              '--toast-offset': `${toast.anchor.offset}px`,
            }}
            initial={{ opacity: 0, y: reduceMotion ? 0 : TOAST_ENTER_Y }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : TOAST_EXIT_Y, transition: { duration: TOAST_EXIT } }}
            transition={reduceMotion ? { duration: TOAST_EXIT } : PILL_SPRING}
          >
            <span>{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
