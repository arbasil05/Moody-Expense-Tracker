import { useEffect, useRef, useState } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useLocation, useNavigate, useOutlet, useSearchParams } from 'react-router-dom';
import { vibrate } from '../../ui/haptics.js';
import { getCsrfToken } from '../../services/authService.js';
import { beginTransactionWrite, setSaveError as publishSaveError } from '../../core/transactionWrites.js';
import { useAuth } from '../../hooks/useAuth.js';
import { AMOUNT_DEBOUNCE } from '../../judge/toastConfig.js';
import { endToastTransition, offerToast, prepareSaveToast, setToastDropdown, startToastTransition } from '../../judge/toastStore.js';
import { getCategoriesByType, getCategory } from '../../ui/categories.js';
import { suggestedCategory } from '../../ui/expenseIcons.js';
import {
  loadLastUsedPaymentMethod,
  TransactionAmountPayment,
  TransactionCategoryChips,
  TransactionNoteInput,
  TransactionRepeatPicker,
  TransactionTypeToggle,
} from '../../components/transactions/TransactionFields.jsx';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import {
  invalidateTransactions,
  markTransactionUpdated,
  prefetchTransactions,
  Transactions,
  updateCachedTransaction,
} from '../Transactions/Transactions.jsx';
import { invalidateAnalytics, prefetchAnalytics } from '../Analytics/Analytics.jsx';
import { getDashboardSummary, updateHomeForTransaction, refreshHomeOverview } from '../../hooks/useDashboard.js';
import { swipeRoutes } from '../../nav/swipeRoutes.js';
import './Add.css';

export function buildTransactionPayload({ type, amount, categoryId, note, paymentMethod = 'upi' }) {
  const category = getCategory(categoryId, type);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return {
    type,
    amount: Math.round(Number(amount) * 100),
    categoryId,
    description: note.trim() || category.label,
    paymentMethod,
    date: today.toISOString(),
    clientId: crypto.randomUUID(),
  };
}

export function Add({ preview = false, previewTransaction = null }) {
  const { sessionReady } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const editId = location.pathname === '/add' ? searchParams.get('edit') : null;
  const originPath = location.state?.from === '/transactions'
    ? '/transactions' : location.state?.from === '/' ? '/' : editId ? '/transactions' : '/';
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const addPageRef = useRef(null);
  const amountInputRef = useRef(null);
  const isEditHistoryEntryRef = useRef(false);
  const returnFromEditRef = useRef(false);
  const paymentMenuOpenRef = useRef(false);
  const editHistoryStateRef = useRef(null);
  const editHistoryUrlRef = useRef('');
  const playTransitionRef = useRef(null);
  const returnToOriginRef = useRef(null);
  const [categoryId, setCategoryId] = useState(null);
  const [note, setNote] = useState('');
  const [repeat, setRepeat] = useState(false);
  const recurringButton = useRef(null);
  const recurringPage = useOutlet(recurringButton);
  const recurringOpen = !preview && Boolean(recurringPage);
  const [paymentMethod, setPaymentMethod] = useState(loadLastUsedPaymentMethod);
  const [paymentMenuOpen, setPaymentMenuOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editLoadError, setEditLoadError] = useState(null);

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [revealing, setRevealing] = useState(false);
  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef(null);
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

  const editMode = Boolean(
    editId && editingTransaction?.id === editId && editForm?.id === editId,
  );
  const editLoadErrorMessage = editLoadError?.id === editId ? editLoadError.message : '';
  const editLoading = Boolean(
    editId && (!editForm || editForm.id !== editId) && !editLoadErrorMessage,
  );
  const previewMode = preview && Boolean(previewTransaction);
  const isInitialTransaction = (editMode || previewMode) &&
    (editMode ? editingTransaction : previewTransaction).isInitial === true;
  const formType = editMode ? editForm.type : previewMode ? previewTransaction.type : type;
  const formAmount = editMode ? editForm.amount : previewMode
    ? String(previewTransaction.amount / 100) : amount;
  const formCategoryId = editMode ? editForm.categoryId
    : previewMode ? previewTransaction.categoryId : suggestedCategory(type, note, categoryId);
  const formNote = editMode ? editForm.note
    : previewMode ? previewTransaction.description || '' : note;
  const formRepeat = editMode ? editForm.repeat
    : previewMode ? previewTransaction.isRecurring === true : repeat;
  const canEditRepeat = !isInitialTransaction && (!editMode || editingTransaction.canEditRepeat !== false);
  const formPaymentMethod = editMode ? editForm.paymentMethod
    : previewMode ? previewTransaction.paymentMethod || '' : paymentMethod;
  const amountRupees = Number(formAmount);
  const amountPaise = Math.round(amountRupees * 100);
  const validAmount = Number.isFinite(amountRupees) && amountRupees > 0 &&
    Number.isSafeInteger(amountPaise) && Math.abs(amountRupees * 100 - amountPaise) < 1e-6;
  useEffect(() => {
    if (preview || editId || paymentMenuOpen || saving || !validAmount || formType !== 'expense') return;
    const timer = setTimeout(() => offerToast('amount', {
      amount: amountPaise, type: formType, categoryId: formCategoryId,
    }, location.key), AMOUNT_DEBOUNCE);
    return () => clearTimeout(timer);
  }, [amountPaise, editId, formCategoryId, formType, location.key, paymentMenuOpen, preview, saving, validAmount]);

  const editChanged = editMode && (
    amountPaise !== editingTransaction.amount ||
    (!isInitialTransaction && (
      formType !== editingTransaction.type ||
      formCategoryId !== editingTransaction.categoryId ||
      formNote !== (editingTransaction.description || '') ||
      (canEditRepeat && formRepeat !== (editingTransaction.isRecurring === true)) ||
      formPaymentMethod !== (editingTransaction.paymentMethod || '')
    ))
  );

  useEffect(() => {
    let active = true;
    if (!editId || !sessionReady) return undefined;

    const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
    fetch(`${baseUrl}/transactions/${encodeURIComponent(editId)}`, { credentials: 'include' })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.message || 'Could not load this transaction.');
        const transaction = result?.data?.transaction;
        if (!transaction || transaction.id !== editId) {
          throw new Error('This transaction is no longer available.');
        }
        return transaction;
      })
      .then((transaction) => {
        if (!active) return;
        setEditingTransaction(transaction);
        setEditForm({
          id: transaction.id,
          type: transaction.type,
          amount: String(transaction.amount / 100),
          categoryId: transaction.categoryId,
          paymentMethod: transaction.paymentMethod || '',
          note: transaction.description || '',
          repeat: transaction.isRecurring === true,
        });
      })
      .catch((error) => {
        if (!active) return;
        setEditingTransaction(null);
        setEditForm(null);
        setEditLoadError({
          id: editId,
          message: error instanceof Error
            ? error.message : 'Could not load this transaction. Add a new entry instead.',
        });
        setSearchParams((current) => {
          const next = new URLSearchParams(current);
          next.delete('edit');
          return next;
        }, { replace: true, state: location.state });
      });

    return () => { active = false; };
  }, [editId, location.state, sessionReady, setSearchParams]);

  function setFormAmount(next) {
    if (editMode) setEditForm((current) => ({ ...current, amount: next }));
    else setAmount(next);
  }

  function setFormPaymentMethod(next) {
    if (editMode) setEditForm((current) => ({ ...current, paymentMethod: next }));
    else setPaymentMethod(next);
  }

  function changeType(next) {
    if (next === formType || isSavingRef.current || isInitialTransaction) return;
    vibrate(8);
    setErrors((current) => ({ ...current, category: '' }));
    if (editMode) {
      setEditForm((current) => ({
        ...current,
        type: next,
        categoryId: getCategoriesByType(next).some((item) => item.id === current.categoryId)
          ? current.categoryId : next === 'expense' ? 'other' : 'other_income',
      }));
    } else {
      setType(next);
      setCategoryId(null);
    }
  }

  const updateFormCategory = (nextCategoryId) => {
    if (editMode) setEditForm((current) => ({ ...current, categoryId: nextCategoryId }));
    else setCategoryId(nextCategoryId);
  };

  const updateFormNote = (nextNote) => {
    if (editMode) setEditForm((current) => ({ ...current, note: nextNote }));
    else setNote(nextNote);
  };

  function returnToEditOrigin() {
    if (returnFromEditRef.current) return;
    returnFromEditRef.current = true;
    const historyIndex = window.history.state?.idx;
    if (location.state?.from === originPath && Number.isInteger(historyIndex) && historyIndex > 0) {
      window.history.go(-2);
    } else {
      navigate(originPath, { replace: true });
    }
  }

  const swipeRoutesForPage = editMode
    ? { up: originPath, down: originPath }
    : swipeRoutes['/add'];
  const swipePreviews = preview ? {} : editMode
    ? { [originPath]: originPath === '/transactions' ? <Transactions preview /> : <Home preview /> }
    : { '/': <Home preview /> };

  const { gestureProps, contentStyle, overlay, isAnimatingRef, movedRef, playTransition } = useSwipeUp(
    swipeRoutesForPage,
    swipePreviews,
    {
      blockSelector: 'input, textarea, .add-repeat-row, .add-save, .add-payment-control, .add-payment-menu',
      canSwipeUp: () => !paymentMenuOpen,
      onCommit: () => {
        if (document.activeElement?.matches('input, textarea')) document.activeElement.blur();
      },
      onNavigate: editMode
        ? () => returnToOriginRef.current?.()
        : undefined,
    },
  );

  useEffect(() => {
    playTransitionRef.current = playTransition;
  }, [playTransition]);

  useEffect(() => {
    returnToOriginRef.current = returnToEditOrigin;
  });

  useEffect(() => {
    if (!editMode || preview) return undefined;
    if (!isEditHistoryEntryRef.current) {
      editHistoryStateRef.current = {
        ...(window.history.state || {}),
        addEditGuard: true,
      };
      editHistoryUrlRef.current = window.location.href;
      window.history.pushState(editHistoryStateRef.current, '', editHistoryUrlRef.current);
      isEditHistoryEntryRef.current = true;
    }

    const handlePopState = (event) => {
      if (returnFromEditRef.current || event.state?.addEditGuard || paymentMenuOpenRef.current) return;
      event.stopImmediatePropagation();
      window.history.pushState(editHistoryStateRef.current, '', editHistoryUrlRef.current);
      playTransitionRef.current?.(originPath, {
        direction: 'up',
        onComplete: () => returnToOriginRef.current?.(),
      });
    };

    window.addEventListener('popstate', handlePopState, true);
    return () => window.removeEventListener('popstate', handlePopState, true);
  }, [editMode, originPath, preview]);

  useEffect(() => {
    if (!recurringOpen) return;
    addPageRef.current.inert = true;
    startToastTransition();
  }, [recurringOpen]);

  useEffect(() => {
    if (preview || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const page = addPageRef.current;
    function fitKeyboard() {
      const field = document.activeElement;
      const open = window.innerHeight - viewport.height > 120 &&
        page.contains(field) && field.matches('input, textarea');
      page.classList.toggle('is-keyboard-open', open);
      if (!open) return;
      page.style.setProperty('--add-visible-height', `${viewport.height}px`);
      page.style.setProperty('--add-visible-top', `${viewport.offsetTop}px`);
      field.scrollIntoView({ block: 'nearest' });
    }
    viewport.addEventListener('resize', fitKeyboard);
    return () => viewport.removeEventListener('resize', fitKeyboard);
  }, [preview]);

  function openRecurring(event) {
    if (addPageRef.current.inert || isAnimatingRef.current || paymentMenuOpen || isSavingRef.current) return;
    const button = event.currentTarget.getBoundingClientRect();
    const origin = { x: button.left + button.width / 2, y: button.top + button.height / 2 };
    document.activeElement?.blur();
    navigate('/add/recurring-payments', { state: { from: '/add', origin } });
  }

  function onDropdownOpenChange(open) {
    if (!preview) setToastDropdown(open);
    paymentMenuOpenRef.current = open;
    setPaymentMenuOpen(open);
  }

  function save() {
    if (preview || isSavingRef.current || editLoading) return;
    const nextErrors = {};
    if (!validAmount) nextErrors.amount = 'Enter an amount greater than 0';
    if (!isInitialTransaction && !getCategoriesByType(formType)
      .some((item) => item.id === formCategoryId)) {
      nextErrors.category = 'Select a category';
    }
    if (!isInitialTransaction && editMode &&
      formNote !== (editingTransaction.description || '') && formNote.length > 100) {
      nextErrors.note = 'Keep the note within 100 characters';
    }
    if (!editMode && formNote.length > 100) nextErrors.note = 'Keep the note within 100 characters';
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

    if (editMode && !editChanged) return;
    const previous = editMode ? editingTransaction : null;
    let payload;
    if (editMode) {
      payload = { amount: amountPaise };
      if (!isInitialTransaction) {
        if (formType !== previous.type) payload.type = formType;
        if (formCategoryId !== previous.categoryId) payload.categoryId = formCategoryId;
        if (formNote !== (previous.description || '')) {
          payload.description = formNote.trim() || getCategory(formCategoryId, formType).label;
        }
        if (formPaymentMethod !== (previous.paymentMethod || '') && formPaymentMethod) {
          payload.paymentMethod = formPaymentMethod;
        }
      }
    } else {
      payload = buildTransactionPayload({
        type: formType,
        amount: formAmount,
        categoryId: formCategoryId,
        note: formNote,
        paymentMethod: formPaymentMethod,
      });
    }

    if (editMode && canEditRepeat && formRepeat !== (previous.isRecurring === true)) payload.repeat = formRepeat;
    if (!editMode && formRepeat) payload.repeat = true;
    if (payload.repeat === true) {
      const localTime = new Date();
      payload.tzOffsetMinutes = -localTime.getTimezoneOffset();
      payload.timeOfDay = [localTime.getHours(), localTime.getMinutes()]
        .map((part) => String(part).padStart(2, '0')).join(':');
    }

    const write = beginTransactionWrite();
    startToastTransition();
    const notifySaved = prepareSaveToast(editMode ? originPath : '/');
    const before = getDashboardSummary();
    const optimistic = {
      ...previous,
      ...payload,
      id: previous?.id ?? `pending:${payload.clientId}`,
      pending: true,
      isRecurring: formRepeat,
    };
    publishSaveError('');
    updateCachedTransaction(previous?.id, optimistic);
    const now = new Date();
    updateHomeForTransaction({ previous, next: optimistic }, { now });
    const after = getDashboardSummary();
    if (previous) markTransactionUpdated(previous.id);
    pendingSaveRef.current = () =>
      submitTransaction(write, previous, optimistic, payload, now, notifySaved, before, after);
    isSavingRef.current = true;
    isAnimatingRef.current = true;
    setSaving(true);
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

  async function submitTransaction(write, previous, optimistic, payload, now, notifySaved, before, after) {
    try {
      if (!sessionReady) throw new Error("Couldn't save. Try again.");
      const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
      const path = previous ? `/transactions/${encodeURIComponent(previous.id)}` : '/transactions';
      const response = await fetch(`${baseUrl}${path}`, {
        method: previous ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': getCsrfToken() },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);
      const transaction = result?.data?.transaction;
      if (!response.ok || !transaction) {
        throw new Error(previous ? result?.message || 'Could not save this transaction.' : "Couldn't save. Try again.");
      }
      if (!write.isCurrent()) return;
      updateCachedTransaction(optimistic.id, transaction);
      updateHomeForTransaction({ previous: optimistic, next: transaction }, { confirmed: true, now });
      notifySaved({ transaction, editing: Boolean(previous), before, after });
    } catch (error) {
      if (!write.isCurrent()) return;
      const remainingRows = updateCachedTransaction(optimistic.id, previous);
      updateHomeForTransaction({ previous: optimistic, next: previous }, { remainingRows, now });
      notifySaved(null);
      publishSaveError(previous && error instanceof Error && error.message !== 'Failed to fetch'
        ? error.message : "Couldn't save. Try again.");
    } finally {
      if (write.finish() && sessionReady) {
        invalidateTransactions();
        invalidateAnalytics();
        refreshHomeOverview({ force: true }).catch(() => {});
        prefetchTransactions({ force: true }).catch(() => {});
        prefetchAnalytics().catch(() => {});
      }
    }
  }

  useEffect(() => {
    if (!revealing) return;
    vibrate(12);
    const animation = animate(reveal, 1, {
      duration: reduceMotion ? 0.18 : 0.55,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        vibrate(18);
        if (editMode) returnToOriginRef.current?.();
        else navigate('/');
      },
    });
    const submit = pendingSaveRef.current;
    pendingSaveRef.current = null;
    submit?.();
    return () => animation.stop();
  }, [revealing, reduceMotion, reveal, navigate, editMode]);

  return (
    <>
    <motion.main
      ref={addPageRef}
      className="add-page"
      style={{ pointerEvents: preview ? 'none' : undefined }}
      inert={preview || undefined}
      {...(preview ? {} : gestureProps)}
      onPointerDownCapture={(event) => {
        if (preview) return;
        gestureProps.onPointerDownCapture(event);
        const input = amountInputRef.current;
        if (input && document.activeElement === input && !event.target.closest('.add-amount')) {
          input.blur();
        }
      }}
    >
      {!editId && !previewTransaction && (
        <button ref={recurringButton} className="add-recurring-button" type="button"
          aria-label="Manage recurring payments" disabled={preview || saving || paymentMenuOpen}
          onClick={openRecurring}
        >
          <svg aria-hidden="true"><use href="/icons.svg#calendar-icon" /></svg>
        </button>
      )}
      <motion.div className="add-save-content" style={{ opacity: saveOpacity }}>
        <motion.div className="add-content" style={contentStyle}>
          {editMode && (
            <p className="add-editing-label">
              {isInitialTransaction ? 'Editing opening balance' : 'Editing'}
            </p>
          )}
          {editId && editLoading && <p className="add-editing-label">Loading transaction…</p>}
          {editLoadErrorMessage && (
            <p className="add-editing-error" role="alert">{editLoadErrorMessage}</p>
          )}
          <TransactionTypeToggle
            value={formType}
            onChange={changeType}
            disabled={preview || saving || editLoading || isInitialTransaction}
          />
          <TransactionAmountPayment
            amount={formAmount}
            onChange={(next) => {
              if (next !== formAmount) {
                setFormAmount(next);
                setErrors((current) => ({ ...current, amount: '' }));
              }
            }}
            amountInputRef={amountInputRef}
            amountContainerRef={amountRef}
            paymentMethod={formPaymentMethod}
            onPaymentMethodChange={setFormPaymentMethod}
            onPaymentMenuOpenChange={onDropdownOpenChange}
            persistPaymentMethod={!editMode}
            showPaymentMethod={!isInitialTransaction}
            disabled={preview || saving || editLoading}
          />
          {errors.amount && <p className="add-field-error add-amount-error">{errors.amount}</p>}
          {isInitialTransaction ? (
            <div className="add-initial-category">Opening balance</div>
          ) : (
            <TransactionCategoryChips
              type={formType}
              categoryId={formCategoryId}
              containerRef={categoryRef}
              gestureProps={gestureProps}
              isAnimatingRef={isAnimatingRef}
              movedRef={movedRef}
              disabled={preview || saving || editLoading}
              onChange={(nextCategoryId) => {
                if (isSavingRef.current) return;
                if (nextCategoryId !== formCategoryId) vibrate(8);
                updateFormCategory(nextCategoryId);
                setErrors((current) => ({ ...current, category: '' }));
              }}
            />
          )}
          {errors.category && <p className="add-field-error">{errors.category}</p>}
          {!isInitialTransaction && (
            <TransactionNoteInput
              inputRef={noteRef}
              disabled={saving || editLoading}
              value={formNote}
              onChange={(next) => {
                updateFormNote(next);
                setErrors((current) => ({ ...current, note: '' }));
              }}
            />
          )}
          {errors.note && <p className="add-field-error">{errors.note}</p>}
          {!isInitialTransaction && !editLoading && (
            <div className="add-repeat-row">
              <svg className="add-repeat-icon" aria-hidden="true"><use href="/icons.svg#repeat-icon" /></svg>
              <span>Repeat</span>
              <TransactionRepeatPicker monthly={formRepeat}
                disabled={preview || saving || !canEditRepeat}
                onOpenChange={onDropdownOpenChange}
                onChange={(monthly) => {
                  if (editMode) setEditForm((current) => ({ ...current, repeat: monthly }));
                  else setRepeat(monthly);
                }}
              />
            </div>
          )}
          <button
            ref={saveButtonRef}
            className="add-save"
            onClick={save}
            type="button"
            disabled={saving || editLoading || (editMode && (!editChanged || !validAmount))}
            aria-busy={saving}
          >
            <span style={{ opacity: saving ? 0.55 : 1 }}>
              {saving ? 'Saving…' : editMode ? 'Save changes' : 'Save'}
            </span>
          </button>
          {saveError && <p className="add-field-error" role="alert">{saveError}</p>}
        </motion.div>
      </motion.div>
      {overlay}
      {revealing && (
        <motion.div className="add-save-reveal" inert aria-hidden="true"
          style={{ clipPath: saveClip, opacity: reduceMotion ? crossfade : 1 }}>
          {editMode ? <Transactions preview />
            : <Home preview textStyle={{ opacity: reduceMotion ? 1 : homeOpacity, y: homeY }} />}
        </motion.div>
      )}
    </motion.main>
    <AnimatePresence onExitComplete={() => {
      addPageRef.current.inert = false;
      endToastTransition();
      requestAnimationFrame(() => recurringButton.current?.focus({ preventScroll: true }));
    }}>
      {!preview && recurringPage}
    </AnimatePresence>
    </>
  );
}
