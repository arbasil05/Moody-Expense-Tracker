import { useId, useLayoutEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PILL_SPRING } from '../../ui/animationSprings.js';
import './PopDialog.css';

export function PopDialog({ title, children, onClose, onConfirm, confirmLabel, disabled, busy }) {
  const modal = useRef(null);
  const titleId = useId();
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const node = modal.current;
    node.showModal();
    const input = node.querySelector('input');
    input?.setSelectionRange(input.value.length, input.value.length);
    return () => node.close();
  }, []);

  return (
    <motion.dialog ref={modal} className="pop-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.1 : 0.18 }}>
      <motion.form
        initial={reduceMotion ? false : { scale: 0.9, rotate: -2 }}
        animate={reduceMotion ? undefined : { scale: 1, rotate: [-2, 1, -0.4, 0] }}
        exit={reduceMotion ? undefined : { scale: 0.9, rotate: [0, -0.4, 1, -2], transition: { duration: 0.18 } }}
        transition={{ scale: PILL_SPRING, rotate: { duration: 0.32 } }}
        onSubmit={event => {
          event.preventDefault();
          if (!disabled && !busy) onConfirm();
        }}>
        <strong id={titleId}>{title}</strong>
        {children}
        <div>
          <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" disabled={disabled || busy}>{confirmLabel}</button>
        </div>
      </motion.form>
    </motion.dialog>
  );
}
