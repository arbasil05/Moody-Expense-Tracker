import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, usePresence, useReducedMotion } from 'motion/react';
import { useAuth } from '../../hooks/useAuth.js';
import { readRecurringSnapshot, writeRecurringSnapshot } from '../../core/snapshot.js';
import { getRecurringRules, setRecurringActive } from '../../services/recurringService.js';
import { AnimatedAmount } from '../../components/ui/AnimatedAmount.jsx';
import { PILL_SPRING, SQUISH_SCALE_X, SQUISH_SCALE_Y, SQUISH_OVERSHOOT } from '../../ui/animationSprings.js';
import { getCategory } from '../../ui/categories.js';
import { PaymentIcon } from '../../ui/PaymentIcon.jsx';
import { formatPaymentName, getPaymentIcon } from '../../ui/expenseIcons.js';
import './RecurringPayments.css';

const SORT_DELAY_MS = 350;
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

  async function toggleRule(rule) {
    revision.current += 1;
    setError('');
    const current = () => rulesRef.current.find(item => item.id === rule.id);
    const replace = (value, changed) =>
      storeRules(rulesRef.current.map(item => item.id === rule.id ? value : item), changed);

    replace({ ...rule, active: !rule.active }, true);
    // Serialize writes per rule while letting further taps change the desired state.
    if (saving.current.has(rule.id)) return;
    saving.current.add(rule.id);
    let confirmed = rule;
    try {
      while (current().active !== confirmed.active) {
        confirmed = await setRecurringActive(rule.id, current().active);
      }
      replace(confirmed, false);
    } catch {
      replace(confirmed, true);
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
            {rules?.map((rule) => {
              const category = getCategory(rule.categoryId, rule.type);
              const match = getPaymentIcon(rule.note, category);
              const name = formatPaymentName(rule.note || category.label, match);
              return (
                <motion.li key={rule.id} layout={reduceMotion ? false : 'position'}
                  transition={{ layout: PILL_SPRING }} className={rule.active ? 'recurring-rule' : 'recurring-rule is-inactive'}>
                  <span className="recurring-category" style={{ color: category.color, backgroundColor: `${category.color}18` }}>
                    <PaymentIcon match={match} />
                  </span>
                  <div className="recurring-rule-details">
                    <strong>{name}</strong>
                    <p>Monthly · <span className={rule.type === 'income' ? 'recurring-income' : undefined}>
                      {rule.type === 'income' ? '+' : ''}{currency.format(rule.amount / 100)}
                    </span></p>
                  </div>
                  <button type="button" className="recurring-switch" role="switch" aria-label={name}
                    aria-checked={rule.active} disabled={!ready || !sessionReady}
                    onClick={() => toggleRule(rule)}
                  >
                    <span className="recurring-switch-track">
                      <span className="recurring-switch-on" />
                      <SwitchThumb active={rule.active} reduceMotion={reduceMotion} />
                    </span>
                  </button>
                </motion.li>
              );
            })}
          </ul>
        </div>
      </motion.section>
    </div>,
    document.body,
  );
}
