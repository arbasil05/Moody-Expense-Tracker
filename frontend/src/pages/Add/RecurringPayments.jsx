import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, AnimatePresence, motion, useIsPresent, useMotionValue, usePresence, useReducedMotion, useTransform } from 'motion/react';
import { useAuth } from '../../hooks/useAuth.js';
import { readRecurringSnapshot, writeRecurringSnapshot } from '../../core/snapshot.js';
import { deleteRecurringRule, getRecurringRules, setRecurringActive, setRecurringAmount } from '../../services/recurringService.js';
import { normalizeAmount } from '../../ui/amountInput.js';
import { PopDialog } from '../../components/ui/PopDialog.jsx';
import { AnimatedAmount } from '../../components/ui/AnimatedAmount.jsx';
import { PILL_SPRING, SQUISH_SCALE_X, SQUISH_SCALE_Y, SQUISH_OVERSHOOT } from '../../ui/animationSprings.js';
import { getCategory } from '../../ui/categories.js';
import { PaymentIcon } from '../../ui/PaymentIcon.jsx';
import { formatPaymentName, getPaymentIcon } from '../../ui/expenseIcons.js';
import './RecurringPayments.css';

const SORT_DELAY_MS = 350;
const DELETE_THRESHOLD = 0.8;
const STRETCH_X = 1.18;
const REVEAL_DURATION_MS = 580;
const REVEAL_CLOSE_DURATION_MS = 450;
const REVEAL_EASING = 'cubic-bezier(0.42, 0, 0.2, 1)';
const CLOSE_EASING = 'cubic-bezier(0.8, 0, 0.58, 1)';
const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0,
});

function ordered(rules) {
  return [...rules].sort((a, b) =>
    Number(b.active) - Number(a.active) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function SwitchThumb({ active, reduceMotion }) {
  const thumb = useRef(null);
  const previous = useRef(active);
  useLayoutEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    if (reduceMotion) return;
    const stretch = `scale(${STRETCH_X}, ${SQUISH_SCALE_X})`;
    const settle = thumb.current.animate([
      { transform: stretch },
      { transform: stretch, offset: 0.35 },
      { transform: `scale(${1 / SQUISH_OVERSHOOT}, ${SQUISH_OVERSHOOT})`, offset: 0.78 },
      { transform: 'scale(1)' },
    ], { duration: SORT_DELAY_MS, easing: 'ease-out' });
    return () => settle.cancel();
  }, [active, reduceMotion]);

  return (
    <motion.span className="recurring-switch-thumb" initial={false}
      animate={{ x: active ? 17 : 0 }} transition={reduceMotion ? { duration: 0 } : PILL_SPRING}>
      <span ref={thumb} style={{ '--stretch': STRETCH_X, '--press': SQUISH_SCALE_Y }} />
    </motion.span>
  );
}

function MonthlyTotal({ rules, animate }) {
  const active = rules.filter(rule => rule.active && rule.type === 'expense');
  const total = active.reduce((sum, rule) => sum + rule.amount, 0);
  return (
    <div className="recurring-total">
      <strong className={total % 100 ? 'with-paise' : undefined}>
        <AnimatedAmount changeOnly animate={animate} value={total - total % 100} />
        {total % 100 !== 0 && '.' + String(total % 100).padStart(2, '0')}
      </strong>
      <span className="recurring-count">
        {active.length} {active.length === 1 ? 'Payment' : 'Payments'}
      </span>
    </div>
  );
}

function AmountEditor({ payment, onClose, onSave }) {
  const [value, setValue] = useState(String(payment.amount / 100));
  const amount = Math.round(Number(value) * 100);

  return (
    <PopDialog title={payment.name} confirmLabel="Save" disabled={!(amount > 0)}
      onClose={onClose} onConfirm={() => onSave(amount)}>
      <label>₹<input aria-label="Payment amount" inputMode="decimal" value={value}
        onChange={event => setValue(normalizeAmount(event.target.value, value))} /></label>
    </PopDialog>
  );
}

function PaymentRow({ rule, enabled, swipeRef, onEdit, onDelete, onToggle, reduceMotion }) {
  const category = getCategory(rule.categoryId, rule.type);
  const match = getPaymentIcon(rule.note, category);
  const name = formatPaymentName(rule.note || category.label, match);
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
    (event.target.closest('button') || event.currentTarget).setPointerCapture(event.pointerId);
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
    <div className="recurring-swipe" inert={!present} onPointerDown={start} onPointerMove={move}
      onPointerUp={finish} onPointerCancel={finish}
      onClickCapture={event => {
        if (moved.current && (event.detail || event.nativeEvent.pointerType)) event.stopPropagation();
      }}>
      <motion.svg className="recurring-trash" style={{ opacity }} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 7l1 13q0 1 1 1h10q1 0 1-1l1-13M10 10v7m4-7v7" />
        <motion.path d="M3 6h18M9 6V3h6v3" style={{ rotate: reduceMotion ? 0 : lid, transformOrigin: '0% 100%' }} />
      </motion.svg>
      <motion.div style={{ x }} className={rule.active ? 'recurring-rule' : 'recurring-rule is-inactive'}>
        <button type="button" className="recurring-edit" disabled={!enabled}
          onClick={() => onEdit({ id: rule.id, name, amount: rule.amount })}>
          <span className="recurring-category" style={{ backgroundColor: `${category.color}18` }}>
            <PaymentIcon match={match} />
          </span>
          <span className="recurring-rule-details">
            <strong>{name}</strong>
            <span className="recurring-detail">Monthly · <span className={rule.type === 'income' ? 'recurring-income' : undefined}>
              {rule.type === 'income' ? '+' : ''}{currency.format(rule.amount / 100)}
            </span></span>
          </span>
        </button>
        <button type="button" className="recurring-switch" role="switch" aria-label={name}
          aria-checked={rule.active} disabled={!enabled} onClick={onToggle}>
          <span className="recurring-switch-track">
            <span className="recurring-switch-on" />
            <SwitchThumb active={rule.active} reduceMotion={reduceMotion} />
          </span>
        </button>
      </motion.div>
    </div>
  );
}

export function RecurringPayments() {
  const trigger = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();
  const origin = location.state?.origin;
  const { user, sessionReady } = useAuth();
  const userId = user.id;
  const reduceMotion = useReducedMotion();
  const [isPresent, remove] = usePresence();
  const [interactive, setInteractive] = useState(false);
  const [rules, setRules] = useState(() => {
    const cached = readRecurringSnapshot(userId);
    return cached && ordered(cached);
  });
  const [settledRules, setSettledRules] = useState(rules);
  const sortTimer = useRef(null);
  const [error, setError] = useState('');
  const saving = useRef(new Set());
  const swipeRef = useRef(null);
  const [editing, setEditing] = useState(null);
  const rulesRef = useRef(rules);
  const revision = useRef(0);
  const dialog = useRef(null);
  const layer = useRef(null);
  const animation = useRef(null);
  const opening = useRef(true);

  useEffect(() => () => clearTimeout(sortTimer.current), []);

  function settle() {
    const next = ordered(rulesRef.current);
    rulesRef.current = next;
    setRules(next);
    setSettledRules(next);
  }

  function storeRules(next, changed = false) {
    rulesRef.current = next;
    setRules(next);
    writeRecurringSnapshot(userId, next);
    if (changed) {
      clearTimeout(sortTimer.current);
      if (reduceMotion) settle();
      else sortTimer.current = setTimeout(settle, SORT_DELAY_MS);
    }
  }

  useEffect(() => {
    if (!sessionReady) return;
    let current = true;
    const started = revision.current;
    getRecurringRules().then((next) => {
      if (!current || revision.current !== started) return;
      rulesRef.current = ordered(next);
      setRules(rulesRef.current);
      setSettledRules(rulesRef.current);
      writeRecurringSnapshot(userId, next);
    }).catch(() => {
      if (current && !rulesRef.current) setError('Could not load recurring payments.');
    });
    return () => { current = false; };
  }, [sessionReady, userId]);

  useLayoutEffect(() => {
    const page = layer.current;
    const running = animation.current;
    if (running) {
      running.onfinish = isPresent ? finishOpen : finishClose;
      if (opening.current !== isPresent) running.reverse();
      opening.current = isPresent;
      return;
    }
    if (!isPresent && !page.style.visibility) {
      const frame = requestAnimationFrame(remove);
      return () => cancelAnimationFrame(frame);
    }

    function finishOpen() {
      page.style.clipPath = '';
      page.style.opacity = '';
      page.style.willChange = '';
      animation.current.cancel();
      animation.current = null;
      setInteractive(true);
    }

    function finishClose() {
      page.style.visibility = 'hidden';
      remove();
    }

    const rect = trigger.current.getBoundingClientRect();
    const { x, y } = isPresent && origin ? origin : {
      x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
    };
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y),
    ) + 2;
    const frames = reduceMotion
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [0, radius].map(r => ({ clipPath: `circle(${r}px at ${x}px ${y}px)` }));

    opening.current = isPresent;
    if (!isPresent) frames.reverse();
    Object.assign(page.style, frames[0]);
    const frame = requestAnimationFrame(() => {
      page.style.visibility = 'visible';
      if (!reduceMotion) page.style.willChange = 'clip-path';
      animation.current = page.animate(frames, {
        duration: reduceMotion ? 150 : isPresent ? REVEAL_DURATION_MS : REVEAL_CLOSE_DURATION_MS,
        easing: isPresent ? REVEAL_EASING : CLOSE_EASING,
        fill: 'forwards',
      });
      animation.current.onfinish = isPresent ? finishOpen : finishClose;
    });
    return () => cancelAnimationFrame(frame);
  }, [isPresent, origin, trigger, reduceMotion, remove]);

  async function changeRule(rule, changes) {
    revision.current += 1;
    setError('');
    const current = () => rulesRef.current.find(item => item.id === rule.id);
    const next = changes
      ? rulesRef.current.map(item => item.id === rule.id ? { ...item, ...changes } : item)
      : rulesRef.current.filter(item => item.id !== rule.id);
    const toggle = changes?.active !== undefined;
    storeRules(next, toggle);
    if (!toggle) setSettledRules(next);

    // Serialize writes to this rule while keeping the latest desired state visible.
    if (saving.current.has(rule.id)) return;
    saving.current.add(rule.id);
    let confirmed = rule;
    try {
      while (current()) {
        const desired = current();
        if (desired.active !== confirmed.active) {
          confirmed = await setRecurringActive(rule.id, desired.active);
        } else if (desired.amount !== confirmed.amount) {
          confirmed = await setRecurringAmount(rule.id, desired.amount);
        } else {
          storeRules(rulesRef.current.map(item => item.id === rule.id ? confirmed : item));
          return;
        }
      }
      await deleteRecurringRule(rule.id);
    } catch {
      const restored = current()
        ? rulesRef.current.map(item => item.id === rule.id ? confirmed : item)
        : ordered([...rulesRef.current, confirmed]);
      storeRules(restored, true);
      setSettledRules(restored);
      setError("Couldn't save. Try again.");
    } finally {
      saving.current.delete(rule.id);
    }
  }

  const ready = interactive && isPresent;
  useEffect(() => {
    if (ready) dialog.current?.focus({ preventScroll: true });
  }, [ready]);

  function onBack() {
    if (location.state?.from === '/add') navigate(-1);
    else navigate('/add', { replace: true });
  }

  return createPortal(
    <div ref={layer} className="recurring-layer" style={{ pointerEvents: ready ? 'auto' : 'none' }}>
      <motion.section layoutScroll ref={dialog} tabIndex={-1} className="recurring-page" role="dialog" aria-modal="true"
        onKeyDown={event => { if (event.key === 'Escape') onBack(); }}
        aria-label="Recurring Payments" inert={!ready}>
        <button className="add-recurring-button" type="button" aria-label="Close recurring payments"
          disabled={!ready} onClick={onBack}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <div className="recurring-content">
          <header className="recurring-header">
            <h1>Recurring Payments</h1>
          </header>
          {settledRules?.length > 0 && (
            <MonthlyTotal rules={settledRules} animate={ready && !reduceMotion} />
          )}
          {error && <p className="add-field-error" role="alert">{error}</p>}
          {rules && !rules.length && (
            <div className="recurring-empty">
              <p>No recurring payments yet</p>
              <p>Turn on Repeat when adding a payment.</p>
            </div>
          )}
          <ul className="recurring-rules">
            <AnimatePresence initial={false}>
              {rules?.map(rule => (
                <motion.li key={rule.id} layout={reduceMotion ? false : 'position'}
                  transition={{ layout: PILL_SPRING }}
                  exit={reduceMotion ? { opacity: 0, transition: { duration: 0.1 } } : {
                    height: 0, marginBottom: 0, opacity: 0,
                    transition: { delay: 0.12, duration: 0.2, ease: 'easeInOut' },
                  }}>
                  <PaymentRow rule={rule} enabled={ready && sessionReady} swipeRef={swipeRef}
                    onEdit={setEditing} onDelete={() => changeRule(rule, null)}
                    onToggle={() => changeRule(rule, { active: !rule.active })} reduceMotion={reduceMotion} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </motion.section>
      <AnimatePresence>
        {editing && ready && (
          <AmountEditor payment={editing} onClose={() => setEditing(null)}
            onSave={amount => {
              const rule = rulesRef.current.find(item => item.id === editing.id);
              setEditing(null);
              if (rule && amount !== rule.amount) changeRule(rule, { amount });
            }} />
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
