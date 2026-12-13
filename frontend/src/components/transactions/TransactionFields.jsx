import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { createPortal } from 'react-dom';
import { normalizeAmount } from '../../ui/amountInput.js';
import { getCategoriesByType } from '../../ui/categories.js';
import { PAYMENT_METHODS, getPaymentMethod } from '../../ui/paymentMethods.js';
import { PILL_SPRING } from '../../ui/animationSprings.js';
import { vibrate } from '../../ui/haptics.js';
import { PaymentMethodIcon } from '../ui/PaymentMethodIcon.jsx';
import { AnimatedSegmentedControl } from '../ui/AnimatedSegmentedControl.jsx';

const SHOW_METHOD_LABEL = true;
const REPEAT_OPTIONS = [
  { id: 'never', label: 'Never' },
  { id: 'monthly', label: 'Every month' },
];
const PAYMENT_METHOD_STORAGE_KEY = 'expense-payment-method';
const WALLET_BASELINE_OFFSET = 0;
export const TRANSACTION_TYPE_OPTIONS = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];

export function loadLastUsedPaymentMethod() {
  try {
    return getPaymentMethod(localStorage.getItem(PAYMENT_METHOD_STORAGE_KEY))?.id || 'upi';
  } catch {
    return 'upi';
  }
}

export function PaymentMethodPicker({
  value,
  onChange,
  onOpenChange,
  disabled,
  baselineRef,
  persistSelection = true,
  frequency = false,
  periodOptions,
}) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const itemRefs = useRef([]);
  const closeTimerRef = useRef(null);
  const historyEntryRef = useRef(false);
  const historyStateRef = useRef(null);
  const historyUrlRef = useRef('');
  const onOpenChangeRef = useRef(onOpenChange);
  const reduceMotion = useReducedMotion();
  const options = periodOptions ?? (frequency ? REPEAT_OPTIONS : PAYMENT_METHODS);
  const label = periodOptions ? 'Spending period' : frequency ? 'Repeat' : 'Payment method';

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const setOpenState = useCallback((next) => {
    setOpen(next);
    onOpenChangeRef.current?.(next);
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const shouldRestoreFocus = restoreFocus && menuRef.current?.contains(document.activeElement);
    setOpenState(false);
    if (shouldRestoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  }, [setOpenState]);

  const openMenu = useCallback(() => {
    setActiveIndex(Math.max(0, options.findIndex((method) => method.id === value)));
    setMenuPosition(null);
    setOpenState(true);
  }, [options, setOpenState, value]);

  function chooseMethod(methodId) {
    clearTimeout(closeTimerRef.current);
    if (methodId !== value) {
      onChange(methodId);
      if (persistSelection) {
        try {
          localStorage.setItem(PAYMENT_METHOD_STORAGE_KEY, methodId);
        } catch {
          // The current selection remains usable if browser storage is unavailable.
        }
      }
      vibrate(8);
      if (!periodOptions && triggerRef.current) {
        animate(triggerRef.current, { scale: [1, 1.06, 1] }, { duration: 0.24, ease: 'easeOut' });
      }
    }
    closeTimerRef.current = setTimeout(() => closeMenu(true), 120);
  }

  function focusOption(index) {
    const nextIndex = (index + options.length) % options.length;
    setActiveIndex(nextIndex);
    itemRefs.current[nextIndex]?.focus();
  }

  useLayoutEffect(() => {
    if (!open) return undefined;
    const positionMenu = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;

      const triggerRect = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const minLeft = (viewport?.offsetLeft || 0) + 8;
      const maxRight = (viewport?.offsetLeft || 0) + (viewport?.width || window.innerWidth) - 8;
      const minTop = (viewport?.offsetTop || 0) + 8;
      const maxBottom = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight) - 8;
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      const centerX = triggerRect.left + triggerRect.width / 2;
      const left = Math.max(minLeft, Math.min(maxRight - width, (frequency || periodOptions ? triggerRect.right - width : centerX - width / 2)));
      let top = triggerRect.bottom + 8;
      let originY = 'top';

      if (top + height > maxBottom && triggerRect.top - height - 8 >= minTop) {
        top = triggerRect.top - height - 8;
        originY = 'bottom';
      }
      top = Math.max(minTop, Math.min(maxBottom - height, top));
      setMenuPosition({
        left,
        top,
        transformOrigin: `${Math.min(width - 16, Math.max(16, centerX - left))}px ${originY}`,
      });
    };

    positionMenu();
    window.addEventListener('resize', positionMenu);
    window.visualViewport?.addEventListener('resize', positionMenu);
    window.visualViewport?.addEventListener('scroll', positionMenu);
    return () => {
      window.removeEventListener('resize', positionMenu);
      window.visualViewport?.removeEventListener('resize', positionMenu);
      window.visualViewport?.removeEventListener('scroll', positionMenu);
    };
  }, [frequency, open, periodOptions]);

  useEffect(() => {
    if (!open) return undefined;

    const onOutsidePointerDown = (event) => {
      if (menuRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
      if (periodOptions) event.stopPropagation();
      closeMenu();
    };
    const onPopState = (event) => {
      if (!historyEntryRef.current) return;
      event.stopImmediatePropagation();
      window.history.pushState(historyStateRef.current, '', historyUrlRef.current);
      closeMenu(true);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    };

    historyStateRef.current = window.history.state;
    historyUrlRef.current = window.location.href;
    window.history.pushState(historyStateRef.current, '', historyUrlRef.current);
    historyEntryRef.current = true;
    document.addEventListener('pointerdown', onOutsidePointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('popstate', onPopState, true);
    return () => {
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('popstate', onPopState, true);
      if (historyEntryRef.current) {
        historyEntryRef.current = false;
        window.history.back();
      }
    };
  }, [open, closeMenu, periodOptions]);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  return (
    <>
      <motion.button
        ref={triggerRef}
        className={`${periodOptions ? 'home-period' : frequency ? 'add-repeat-value' : 'add-payment-trigger'}${open ? ' open' : ''}`}
        type="button"
        aria-label={periodOptions ? label + ': ' + options.find(item => item.id === value)?.label : label}
        aria-haspopup={periodOptions ? 'listbox' : 'menu'}
        aria-expanded={open}
        disabled={disabled}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => open ? closeMenu() : openMenu()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) openMenu();
            requestAnimationFrame(() => focusOption(
              event.key === 'ArrowUp' ? options.length - 1 : 0,
            ));
          }
        }}
      >
        {periodOptions ? (
          <>
            <span className="home-period-label">
              <AnimatePresence initial={false}>
                <motion.span key={value} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  {options.find(option => option.id === value)?.label}
                </motion.span>
              </AnimatePresence>
            </span>
            <motion.svg viewBox="0 0 16 16" aria-hidden="true" initial={false}
              animate={{ rotate: open && !reduceMotion ? 180 : 0 }} transition={PILL_SPRING}>
              <path d="m4 6 4 4 4-4" />
            </motion.svg>
          </>
        ) : frequency ? (
          <>
            {options.find((option) => option.id === value)?.label}
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
          </>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H21v13H5.5A2.5 2.5 0 0 1 3 16.5z" />
            <path d="M3 9h18M16 13h3" />
          </svg>
        )}
      </motion.button>
      {!frequency && !periodOptions && (
        <span className="add-payment-label">
          {SHOW_METHOD_LABEL && getPaymentMethod(value)?.label}
          <span ref={baselineRef} className="add-baseline-marker" aria-hidden="true" />
        </span>
      )}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              key="payment-method-menu"
              className={periodOptions ? "add-payment-menu home-period-menu" : frequency ? "add-payment-menu add-repeat-options" : "add-payment-menu"}
              role={periodOptions ? "listbox" : "menu"}
              aria-label={label}
              style={{
                position: 'fixed',
                left: menuPosition?.left ?? 8,
                top: menuPosition?.top ?? 8,
                transformOrigin: menuPosition?.transformOrigin || 'center top',
                visibility: menuPosition ? 'visible' : 'hidden',
              }}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduceMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : { opacity: 0, scale: 0.92, transition: periodOptions ? PILL_SPRING : { duration: 0.15, ease: 'easeIn' } }}
              transition={reduceMotion ? { duration: 0.12 } : PILL_SPRING}
              onPointerDown={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                const targetIndex = Number(event.target.dataset.paymentIndex);
                const index = Number.isInteger(targetIndex) ? targetIndex : activeIndex;
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  focusOption(index + (event.key === 'ArrowDown' ? 1 : -1));
                } else if (event.key === 'Home' || event.key === 'End') {
                  event.preventDefault();
                  focusOption(event.key === 'Home' ? 0 : options.length - 1);
                }
              }}
            >
              {options.map((method, index) => (
                <motion.button
                  key={method.id}
                  ref={(element) => { itemRefs.current[index] = element; }}
                  className={`add-payment-option${value === method.id ? ' selected' : ''}`}
                  type="button"
                  role={periodOptions ? 'option' : 'menuitemradio'}
                  aria-selected={periodOptions ? value === method.id : undefined}
                  aria-checked={periodOptions ? undefined : value === method.id}
                  data-payment-index={index}
                  tabIndex={activeIndex === index ? 0 : -1}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: reduceMotion ? 0.12 : 0.18, delay: reduceMotion ? 0 : index * 0.03 }}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => chooseMethod(method.id)}
                >
                  {!frequency && !periodOptions && <PaymentMethodIcon methodId={method.id} className="add-payment-option-icon" />}
                  <span>{method.label}</span>
                  {value === method.id && (
                    <svg className="add-payment-check" viewBox="0 0 16 16" fill="none"
                      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
                      strokeLinejoin="round" aria-hidden="true">
                      <path d="m3 8 3.2 3.2L13 4.5" />
                    </svg>
                  )}
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

export function TransactionRepeatPicker({ monthly, onChange, ...props }) {
  return <PaymentMethodPicker {...props} frequency persistSelection={false}
    value={monthly ? 'monthly' : 'never'} onChange={(next) => onChange(next === 'monthly')} />;
}

export function TransactionAmountPayment({
  amount,
  onChange,
  amountInputRef,
  amountContainerRef,
  paymentMethod,
  onPaymentMethodChange,
  onPaymentMenuOpenChange,
  showPaymentMethod = true,
  disabled = false,
  compact = false,
  persistPaymentMethod = true,
}) {
  const rowRef = useRef(null);
  const amountBaselineRef = useRef(null);
  const paymentControlRef = useRef(null);
  const paymentBaselineRef = useRef(null);
  const [paymentControlPosition, setPaymentControlPosition] = useState(null);
  const [whole, decimal] = amount.split('.');
  const displayedAmount = Number(whole || 0).toLocaleString('en-IN') +
    (decimal !== undefined ? `.${decimal}` : '');
  const preferredFontSize = compact
    ? displayedAmount.length > 10 ? 26 : displayedAmount.length > 7 ? 32 : 40
    : displayedAmount.length > 10 ? 32 : displayedAmount.length > 7 ? 40 : 56;
  const [fontSize, setFontSize] = useState(preferredFontSize);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const amountElement = amountContainerRef.current;
    const amountBaseline = amountBaselineRef.current;
    const control = showPaymentMethod ? paymentControlRef.current : null;
    const controlBaseline = showPaymentMethod ? paymentBaselineRef.current : null;
    if (!row || !amountElement || (showPaymentMethod && (!amountBaseline || !control || !controlBaseline))) {
      return undefined;
    }

    const measure = () => {
      const rowRect = row.getBoundingClientRect();
      const amountRect = amountElement.getBoundingClientRect();
      const availableWidth = showPaymentMethod
        ? Math.max(0, rowRect.width - 2 * (8 + control.offsetWidth))
        : rowRect.width;
      const preferredWidth = amountRect.width * preferredFontSize / Math.max(1, fontSize);
      const nextFontSize = Math.max(
        18,
        preferredFontSize * Math.min(1, availableWidth / Math.max(1, preferredWidth)),
      );
      setFontSize((current) =>
        Math.abs(current - nextFontSize) < 0.25 ? current : nextFontSize,
      );

      if (!showPaymentMethod) return;
      const amountBaselineRect = amountBaseline.getBoundingClientRect();
      const controlRect = control.getBoundingClientRect();
      const controlBaselineRect = controlBaseline.getBoundingClientRect();
      const nextPosition = {
        left: amountRect.right - rowRect.left + 8,
        top: amountBaselineRect.top - rowRect.top -
          (controlBaselineRect.top - controlRect.top) + WALLET_BASELINE_OFFSET,
      };
      setPaymentControlPosition((current) => current &&
        Math.abs(current.left - nextPosition.left) < 0.25 &&
        Math.abs(current.top - nextPosition.top) < 0.25
        ? current : nextPosition);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(amountElement);
    if (control) observer.observe(control);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [amountContainerRef, fontSize, preferredFontSize, showPaymentMethod, displayedAmount]);

  function handleAmountChange(event) {
    onChange(normalizeAmount(event.target.value, amount));
  }

  return (
    <div ref={rowRef} className="add-amount-row">
      <div
        ref={amountContainerRef}
        className="add-amount"
        style={{ fontSize }}
      >
        <span aria-hidden="true">₹{displayedAmount}</span>
        {showPaymentMethod && (
          <span ref={amountBaselineRef} className="add-baseline-marker" aria-hidden="true" />
        )}
        <span className="add-cursor" />
        <input
          ref={amountInputRef}
          className="add-amount-input"
          type="text"
          inputMode="decimal"
          aria-label="Amount in rupees"
          autoComplete="off"
          value={amount}
          onChange={handleAmountChange}
          disabled={disabled}
        />
      </div>
      {showPaymentMethod && (
        <div
          ref={paymentControlRef}
          className="add-payment-control"
          style={{
            left: paymentControlPosition?.left ?? 0,
            top: paymentControlPosition?.top ?? 0,
            visibility: paymentControlPosition ? 'visible' : 'hidden',
          }}
        >
          <PaymentMethodPicker
            value={paymentMethod}
            onChange={onPaymentMethodChange}
            onOpenChange={onPaymentMenuOpenChange}
            disabled={disabled}
            baselineRef={paymentBaselineRef}
            persistSelection={persistPaymentMethod}
          />
        </div>
      )}
    </div>
  );
}

export function TransactionCategoryChips({
  type,
  categoryId,
  onChange,
  disabled = false,
  containerRef,
  gestureProps,
  isAnimatingRef,
  movedRef,
}) {
  const reduceMotion = useReducedMotion();
  const rowRef = useRef(null);
  const axisRef = useRef(null);
  const scrollAnimation = useRef(null);
  const previousType = useRef(null);
  const chips = getCategoriesByType(type);
  const position = useMotionValue(0);
  const width = useMotionValue(0);
  const period = useMotionValue(1);
  // Keep all three copies in sync, including across the Other / Food boundary.
  const x = useTransform(() => {
    const size = period.get();
    return ((position.get() % size) + size) % size;
  });

  useLayoutEffect(() => {
    const row = rowRef.current;
    const group = row.children[1];
    function align(immediate) {
      const bounds = row.getBoundingClientRect();
      const set = group.getBoundingClientRect();
      const chip = group.querySelector('[aria-pressed="true"]');
      if (!chip || !set.width) return;
      const rect = chip.getBoundingClientRect();
      const size = set.width;
      const left = rect.left - set.left;
      const current = position.get();
      period.set(size);
      scrollAnimation.current?.stop();
      if (previousType.current !== type) row.scrollLeft = size;
      previousType.current = type;
      const center = row.scrollLeft + bounds.width / 2;
      const visibleCopy = (start, w) => start + Math.round((center - start - w / 2) / size) * size;
      const origin = visibleCopy(current, width.get());
      const destination = visibleCopy(left, rect.width);
      const nearest = destination - row.scrollLeft;
      const delta = nearest < 0 ? nearest : Math.max(0, nearest + rect.width - bounds.width);
      if (immediate || reduceMotion) {
        position.jump(left);
        width.jump(rect.width);
      } else {
        const target = current + destination - origin;
        animate(position, target, PILL_SPRING);
        animate(width, rect.width, PILL_SPRING);
      }

      if (Math.abs(delta) < 1) return;
      if (immediate || reduceMotion) row.scrollLeft += delta;
      else {
        const start = row.scrollLeft;
        scrollAnimation.current = animate(start, start + delta, {
          duration: 0.24, ease: [0.22, 1, 0.36, 1],
          onUpdate: value => { row.scrollLeft = value; },
        });
      }
    }

    align(previousType.current !== type);
    let rowWidth = row.clientWidth;
    const resize = () => {
      if (rowWidth === row.clientWidth && period.get() === group.getBoundingClientRect().width) return;
      rowWidth = row.clientWidth;
      align(true);
    };
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      scrollAnimation.current?.stop();
    };
  }, [type, categoryId, reduceMotion, period, position, width]);

  return (
    <motion.div
      ref={(element) => {
        rowRef.current = element;
        if (containerRef) containerRef.current = element;
      }}
      className="add-categories"
      role="group"
      aria-label="Category"
      onPointerDown={(event) => {
        event.stopPropagation();
        scrollAnimation.current?.stop();
        axisRef.current = null;
      }}
      onPan={(event, info) => {
        if (isAnimatingRef?.current) return;
        if (!axisRef.current && Math.hypot(info.offset.x, info.offset.y) > 8) {
          axisRef.current = Math.abs(info.offset.x) > Math.abs(info.offset.y)
            ? 'horizontal' : 'vertical';
        }
        if (axisRef.current === 'horizontal') {
          if (movedRef) movedRef.current = true;
          rowRef.current.scrollLeft -= info.delta.x;
        } else if (axisRef.current === 'vertical') {
          gestureProps?.onPan?.(event, info);
        }
      }}
      onPanEnd={(event, info) => {
        if (axisRef.current === 'vertical') gestureProps?.onPanEnd?.(event, info);
      }}
      onWheel={(event) => {
        scrollAnimation.current?.stop();
        rowRef.current.scrollLeft += event.deltaX || event.deltaY;
      }}
      onScroll={(event) => {
        const row = event.currentTarget;
        const size = period.get();
        if (row.scrollLeft < size / 2) row.scrollLeft += size;
        else if (row.scrollLeft > size * 1.5) row.scrollLeft -= size;
      }}
    >
      {[0, 1, 2].map((copy) => (
        <div className="add-category-set" key={copy} aria-hidden={copy !== 1 ? true : undefined}>
          <motion.span className="add-category-pill" aria-hidden="true" style={{ x, width }} />
          {chips.map((category) => (
            <button
              className={categoryId === category.id ? 'selected' : ''}
              key={category.id}
              onClick={() => {
                if (disabled) return;
                onChange(category.id);
              }}
              disabled={disabled}
              tabIndex={copy === 1 ? 0 : -1}
              aria-pressed={categoryId === category.id}
              type="button"
            >
              <span className="add-category-label">{category.label}</span>
            </button>
          ))}
        </div>
      ))}
    </motion.div>
  );
}

export function TransactionNoteInput({
  value,
  onChange,
  inputRef,
  disabled = false,
  className = 'add-note',
}) {
  return (
    <input
      ref={inputRef}
      disabled={disabled}
      className={className}
      placeholder="Add a note"
      aria-label="Add a note"
      maxLength={100}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function TransactionTypeToggle({ value, onChange, disabled = false, className = 'add-toggle' }) {
  return (
    <AnimatedSegmentedControl
      options={TRANSACTION_TYPE_OPTIONS}
      value={value}
      onChange={onChange}
      ariaLabel="Transaction type"
      className={className}
      trackClassName="add-toggle-track"
      pillClassName="add-toggle-pill"
      activeClassName="selected"
      disabled={disabled}
    />
  );
}
