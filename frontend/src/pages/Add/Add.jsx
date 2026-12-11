import { useEffect, useId, useRef, useState } from 'react';
import { animate, LayoutGroup, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { vibrate } from '../../ui/haptics.js';
import { normalizeAmount } from '../../ui/amountInput.js';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import { Transactions } from '../Transactions/Transactions.jsx';
import { Analytics, markAnalyticsRevealed } from '../Analytics/Analytics.jsx';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import { refreshHomeOverview } from '../../hooks/useDashboard.js';
import './Add.css';

let cachedCategories = [];

const pillSpring = { type: 'spring', stiffness: 420, damping: 32 };

function PillFill({ className }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.span className={className}
      initial={reduceMotion ? { opacity: 0 } : { scaleX: 1, scaleY: 1 }}
      animate={reduceMotion ? { opacity: 1 } : { scaleX: [1, 1.18, 0.94, 1], scaleY: [1, 0.86, 1.04, 1] }}
      transition={{ duration: reduceMotion ? 0.15 : 0.35, ease: 'easeOut' }} />
  );
}

export function buildTransactionPayload({ type, amount, categoryId, note }, categories) {
  const category = categories.find((item) => item.id === categoryId);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return {
    type,
    amount: Math.round(Number(amount) * 100),
    categoryId,
    description: note.trim() || category?.name || '',
    paymentMethod: 'UPI',
    date: today.toISOString(),
    clientId: crypto.randomUUID(),
  };
}

export function Add({ preview = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [returnPath] = useState(() =>
    ['/', '/transactions', '/analytics'].includes(location.state?.from) ? location.state.from : '/',
  );

  useEffect(() => {
    if (!preview && location.state) navigate('/add', { replace: true, state: null });
  }, [preview, location.state, navigate]);
  const chipGroupId = useId();
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const amountInputRef = useRef(null);
  const [categoryId, setCategoryId] = useState(() =>
    (cachedCategories.find((item) => item.type === 'expense' && item.name.trim().toLowerCase() === 'food') ||
      cachedCategories.find((item) => item.type === 'expense'))?.id || '',
  );
  const [note, setNote] = useState('');
  const [categories, setCategories] = useState(cachedCategories);
  const [categoryError, setCategoryError] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [createError, setCreateError] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);
  const creatingCategoryRef = useRef(false);
  const chipAxisRef = useRef(null);

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [revealing, setRevealing] = useState(false);
  const isSavingRef = useRef(false);
  const saveButtonRef = useRef(null);
  const amountRef = useRef(null);
  const categoryRef = useRef(null);
  const noteRef = useRef(null);
  const buttonRect = useRef({ top: 0, right: 0, bottom: 0, left: 0, radius: 0 });
  const reduceMotion = useReducedMotion();
  const reveal = useMotionValue(0);
  const saveOpacity = useTransform(reveal, [0, 0.4, 1], [1, 0, 0]);
  const homeOpacity = useTransform(reveal, [0, 0.6, 1], [0, 0, 1]);
  const homeY = useTransform(reveal, [0, 0.6, 1], [reduceMotion ? 0 : 8, reduceMotion ? 0 : 8, 0]);
  const crossfade = useTransform(reveal, [0, 1], [0, 1]);
  const saveClip = useTransform(reveal, (value) => {
    if (reduceMotion) return 'inset(0px round 0px)';
    const rect = buttonRect.current;
    const remaining = 1 - value;
    return `inset(${rect.top * remaining}px ${rect.right * remaining}px ${rect.bottom * remaining}px ${rect.left * remaining}px round ${rect.radius * remaining}px)`;
  });


  useEffect(() => {
    let active = true;
    const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
    fetch(`${baseUrl}/categories`, { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data?.message || 'Could not load categories');
        if (active) {
          const loaded = data?.data?.categories || [];
          cachedCategories = loaded;
          setCategories(loaded);
        }
      })
      .catch(() => {
        if (active) setCategoryError('Could not load categories');
      });
    return () => { active = false; };
  }, [preview]);

  const expenseChips = [
        { name: 'Food', backendNames: ['food'] },
        { name: 'Travel', backendNames: ['travel', 'transportation'] },
        { name: 'Bills', backendNames: ['bills'] },
        { name: 'Shopping', backendNames: ['shopping'] },
        { name: 'Other', backendNames: ['other', 'others'] },
      ].map(({ name, backendNames }) => {
        const category = backendNames.map((backendName) => categories.find((item) =>
          item.type === type && item.name.trim().toLowerCase() === backendName,
        )).find(Boolean);
        return { name, id: category?.id };
      });
  const chips = type === 'expense'
    ? [...expenseChips, ...categories.filter((item) => item.type === type &&
        !expenseChips.some((chip) => chip.id === item.id)).map(({ name, id }) => ({ name, id }))]
    : categories.filter((item) => item.type === type).map(({ name, id }) => ({ name, id }));

  useEffect(() => {
    const row = categoryRef.current;
    if (row) row.scrollLeft = row.scrollWidth / 3;
  }, [type, categories]);

  async function createCategory() {
    if (creatingCategoryRef.current || !categoryName.trim()) return;
    creatingCategoryRef.current = true;
    setCreatingCategory(true);
    setCreateError('');
    try {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
      const csrfToken = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrfToken='))?.slice('csrfToken='.length) || '';
      const response = await fetch(`${baseUrl}/categories`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrfToken) },
        body: JSON.stringify({ name: categoryName.trim(), type, icon: 'circle-ellipsis', color: '#64748B' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message || 'Could not add category');
      const category = data.data.category;
      setCategories((current) => {
        cachedCategories = [...current, category];
        return cachedCategories;
      });
      setCategoryId(category.id);
      setErrors((current) => ({ ...current, category: '' }));
      setAddingCategory(false);
      setCategoryName('');
    } catch (error) {
      setCreateError(error.message || 'Could not add category');
    } finally {
      creatingCategoryRef.current = false;
      setCreatingCategory(false);
    }
  }


  useEffect(() => {
    setCategoryId((current) => {
      if (categories.some((item) => item.id === current && item.type === type)) return current;
      const available = categories.filter((item) => item.type === type);
      return (type === 'expense'
        ? available.find((item) => item.name.trim().toLowerCase() === 'food') || available[0]
        : available[0])?.id || '';
    });
  }, [categories, type]);

  function changeType(next) {
    if (next === type || isSavingRef.current || creatingCategoryRef.current) return;
    setAddingCategory(false);
    vibrate(8);
    setErrors((current) => ({ ...current, category: '' }));
    setType(next);
    setCategoryId(categories.find((item) => item.type === next)?.id || '');
  }

  function changeAmount(event) {
    const next = normalizeAmount(event.target.value, amount);
    if (next !== amount) {
      setAmount(next);
      setErrors((current) => ({ ...current, amount: '' }));
    }
  }

  const [whole, decimal] = amount.split('.');
  const displayedAmount = Number(whole || 0).toLocaleString('en-IN') +
    (decimal !== undefined ? `.${decimal}` : '');
  const { gestureProps, contentStyle, overlay, isAnimatingRef, movedRef } = useSwipeUp(
    { ...swipeRoutes['/add'], down: returnPath }, preview ? {} : {
      [returnPath]: returnPath === '/transactions' ? <Transactions preview />
        : returnPath === '/analytics' ? <Analytics preview /> : <Home preview />,
    },
    {
      blockSelector: 'input, textarea, .add-save',
      onCommit: () => {
        if (returnPath === '/analytics') markAnalyticsRevealed();
        if (document.activeElement?.matches('input, textarea')) document.activeElement.blur();
      },
    },
  );

  async function save() {
    if (preview || isSavingRef.current || creatingCategoryRef.current) return;
    const nextErrors = {};
    if (!(Number(amount) > 0)) nextErrors.amount = 'Enter an amount greater than 0';
    if (!categories.some((item) => item.id === categoryId && item.type === type)) {
      nextErrors.category = 'Select a category';
    }
    if (note.length > 100) nextErrors.note = 'Keep the note within 100 characters';
    setErrors(nextErrors);
    setSaveError('');
    if (Object.keys(nextErrors).length) {
      vibrate(20);
      if (!reduceMotion) {
        for (const [field, ref] of [['amount', amountRef], ['category', categoryRef], ['note', noteRef]]) {
          if (nextErrors[field]) animate(ref.current, { x: [0, -6, 6, -4, 0] }, { duration: 0.25 });
        }
      }
      return;
    }
    isSavingRef.current = true;
    isAnimatingRef.current = true;
    setSaving(true);
    try {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
      const csrfToken = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrfToken='))?.slice('csrfToken='.length) || '';
      const response = await fetch(`${baseUrl}/transactions`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrfToken) },
        body: JSON.stringify(buildTransactionPayload({ type, amount, categoryId, note }, categories)),
      });
      if (!response.ok) throw new Error('Save failed');
    } catch {
      isSavingRef.current = false;
      isAnimatingRef.current = false;
      setSaving(false);
      setSaveError("Couldn't save. Try again.");
      return;
    }
    try {
      await refreshHomeOverview();
    } catch {
      // Use the last overview if revalidation fails after a successful save.
    }
    document.activeElement?.blur();
    const rect = saveButtonRef.current.getBoundingClientRect();
    buttonRect.current = {
      top: rect.top, left: rect.left,
      right: window.innerWidth - rect.right,
      bottom: window.innerHeight - rect.bottom,
      radius: parseFloat(getComputedStyle(saveButtonRef.current).borderRadius),
    };
    if (!reduceMotion) {
      const bounds = buttonRect.current;
      saveClip.set(`inset(${bounds.top}px ${bounds.right}px ${bounds.bottom}px ${bounds.left}px round ${bounds.radius}px)`);
    }
    setRevealing(true);
  }

  useEffect(() => {
    if (!revealing) return;
    vibrate(12);
    const animation = animate(reveal, 1, {
      duration: reduceMotion ? 0.18 : 0.55,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        vibrate(18);
        navigate('/');
      },
    });
    return () => animation.stop();
  }, [revealing, reduceMotion, reveal, navigate]);

  return (
    <motion.main
      className="add-page"
      style={{ pointerEvents: preview ? 'none' : undefined }}
      inert={preview ? true : undefined}
      {...(preview ? {} : gestureProps)}
      onClick={(event) => {
        if (!preview && !isSavingRef.current && !event.target.closest('button, input, textarea')) {
          amountInputRef.current?.focus();
        }
      }}
    >
      <motion.div className="add-save-content" style={{ opacity: saveOpacity }}>
      <motion.div className="add-content" style={contentStyle}>
        <div className="add-toggle" role="group" aria-label="Transaction type">
          <motion.div className="add-toggle-track"
            animate={{ x: type === 'income' ? '100%' : '0%' }}
            transition={reduceMotion ? { duration: 0 } : pillSpring}>
            <PillFill key={type} className="add-toggle-pill" />
          </motion.div>
          {['Expense', 'Income'].map((option) => (
            <button
              className={type === option.toLowerCase() ? 'selected' : ''}
              key={option}
              onClick={() => changeType(option.toLowerCase())}
              type="button"
            >
              {option}
            </button>
          ))}
        </div>
        <div ref={amountRef} className="add-amount" style={{ fontSize: displayedAmount.length > 10 ? 32 : displayedAmount.length > 7 ? 40 : 56 }}>
          <span aria-hidden="true">₹{displayedAmount}</span><span className="add-cursor" />
          <input
            ref={amountInputRef}
            className="add-amount-input"
            type="text"
            inputMode="decimal"
            aria-label="Amount in rupees"
            autoComplete="off"
            value={amount}
            onChange={changeAmount}
            disabled={preview || saving}
          />
        </div>
        {errors.amount && <p className="add-field-error">{errors.amount}</p>}
        <LayoutGroup id={chipGroupId}>
          <motion.div ref={categoryRef} className="add-categories" role="group" aria-label="Category"
            layoutScroll
            onPointerDown={(event) => { event.stopPropagation(); chipAxisRef.current = null; }}
            onPan={(event, info) => {
              if (isAnimatingRef.current) return;
              if (!chipAxisRef.current && Math.hypot(info.offset.x, info.offset.y) > 8) {
                chipAxisRef.current = Math.abs(info.offset.x) > Math.abs(info.offset.y) ? 'horizontal' : 'vertical';
              }
              if (chipAxisRef.current === 'horizontal') {
                movedRef.current = true;
                categoryRef.current.scrollLeft -= info.delta.x;
              } else if (chipAxisRef.current === 'vertical') gestureProps.onPan(event, info);
            }}
            onPanEnd={(event, info) => {
              if (chipAxisRef.current === 'vertical') gestureProps.onPanEnd(event, info);
            }}
            onWheel={(event) => {
              categoryRef.current.scrollLeft += event.deltaX || event.deltaY;
            }}
            onScroll={(event) => {
              const row = event.currentTarget;
              const period = row.scrollWidth / 3;
              if (row.scrollLeft < period / 2) row.scrollLeft += period;
              else if (row.scrollLeft > period * 1.5) row.scrollLeft -= period;
            }}>
            {[0, 1, 2].map((copy) => (
              <div className="add-category-set" key={copy} aria-hidden={copy !== 1 ? true : undefined}>
                {chips.map((category) => (
                  <button
                    className={categoryId && categoryId === category.id ? 'selected' : ''}
                    key={category.id || category.name}
                    onClick={() => {
                      if (categoryId === category.id || isSavingRef.current) return;
                      vibrate(8);
                      setCategoryId(category.id);
                      setErrors((current) => ({ ...current, category: '' }));
                    }}
                    disabled={!category.id || saving || creatingCategory}
                    tabIndex={copy === 1 ? 0 : -1}
                    aria-pressed={Boolean(categoryId && categoryId === category.id)}
                    type="button">
                    {categoryId && categoryId === category.id && (
                      <motion.span className="add-category-pill" layoutId={`category-pill-${copy}`}
                        transition={{ layout: reduceMotion ? { duration: 0 } : pillSpring }}>
                        <PillFill key={category.id} className="add-category-fill" />
                      </motion.span>
                    )}
                    <span className="add-category-label">{category.name}</span>
                  </button>
                ))}
                <button type="button" aria-label="Add category" tabIndex={copy === 1 ? 0 : -1}
                  disabled={saving || creatingCategory}
                  onClick={() => { setAddingCategory(true); setCreateError(''); }}>+</button>
              </div>
            ))}
          </motion.div>
        </LayoutGroup>
        {addingCategory && (
          <div className="add-category-editor">
            <input aria-label="New category name" placeholder="Category name" maxLength={50}
              value={categoryName} disabled={creatingCategory}
              onChange={(event) => { setCategoryName(event.target.value); setCreateError(''); }}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); createCategory(); } }} />
            <button type="button" disabled={creatingCategory || !categoryName.trim()} onClick={createCategory}>Add</button>
            <button type="button" disabled={creatingCategory} onClick={() => setAddingCategory(false)}>Cancel</button>
            {createError && <p className="add-field-error" role="alert">{createError}</p>}
          </div>
        )}
        {errors.category && <p className="add-field-error">{errors.category}</p>}
        {categoryError && <p className="add-category-error">{categoryError}</p>}
        <input ref={noteRef} disabled={saving} className="add-note" placeholder="Add a note" aria-label="Add a note" value={note} onChange={(event) => { setNote(event.target.value); setErrors((current) => ({ ...current, note: '' })); }} />
        {errors.note && <p className="add-field-error">{errors.note}</p>}
        <button ref={saveButtonRef} className="add-save" onClick={save} type="button" disabled={saving || creatingCategory} aria-busy={saving}>
          <span style={{ opacity: saving ? 0.55 : 1 }}>Save</span>
        </button>
        {saveError && <p className="add-field-error" role="alert">{saveError}</p>}
      </motion.div>
      </motion.div>
      {overlay}
      {revealing && (
        <motion.div className="add-save-reveal" inert aria-hidden="true"
          style={{ clipPath: saveClip, opacity: reduceMotion ? crossfade : 1 }}>
          <Home preview textStyle={{ opacity: reduceMotion ? 1 : homeOpacity, y: homeY }} />
        </motion.div>
      )}
    </motion.main>
  );
}
