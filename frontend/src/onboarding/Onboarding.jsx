import { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { refreshHomeOverview } from '../hooks/useDashboard.js';
import { saveOpeningBalance } from '../services/authService.js';
import { normalizeAmount } from '../ui/amountInput.js';
import { vibrate } from '../ui/haptics.js';
import { Home } from '../pages/Home/Home.jsx';
import './Onboarding.css';

export function Onboarding() {
  const { finishOnboarding } = useAuth();
  const navigate = useNavigate();
  const [amount, setAmount] = useState('');
  const amountInputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const lockedRef = useRef(false);
  const savedUserRef = useRef(null);
  const opacity = useMotionValue(1);
  const homeOpacity = useTransform(opacity, [1, 0], [0, 1]);
  const [whole, decimal] = amount.split('.');
  const displayed = Number(whole || 0).toLocaleString('en-IN') +
    (decimal !== undefined ? `.${decimal}` : '');

  function enterAmount(event) {
    if (lockedRef.current) return;
    setError('');
    const value = event.target.value;
    setAmount((current) => normalizeAmount(value, current));
  }

  async function complete(skip = false) {
    if (lockedRef.current) return;
    lockedRef.current = true;
    setBusy(true);
    setError('');
    try {
      savedUserRef.current = await saveOpeningBalance(skip ? 0 : Number(amount));
      await refreshHomeOverview({ force: true });
      setReady(true);
    } catch {
      lockedRef.current = false;
      setBusy(false);
      setError("Couldn't save. Try again.");
    }
  }

  useEffect(() => {
    if (!ready) return;
    vibrate(12);
    const animation = animate(opacity, 0, {
      duration: 0.3,
      onComplete: () => {
        vibrate(18);
        navigate('/', { replace: true });
        finishOnboarding(savedUserRef.current);
      },
    });
    return () => animation.stop();
  }, [ready, opacity, navigate, finishOnboarding]);

  return (
    <main className="onboarding-page" onClick={(event) => {
      if (!lockedRef.current && !event.target.closest('button, input')) amountInputRef.current?.focus();
    }}>
      <motion.div className="onboarding-content" style={{ opacity }}>
        <p className="onboarding-label">Right now you have</p>
        <div className="onboarding-amount" style={{ fontSize: displayed.length > 10 ? 36 : displayed.length > 7 ? 48 : 64 }}>
          <span aria-hidden="true">₹{displayed}</span><span className="onboarding-cursor" />
          <input ref={amountInputRef} className="onboarding-amount-input" type="text" inputMode="decimal"
            aria-label="Opening balance in rupees" autoComplete="off"
            value={amount} onChange={enterAmount} disabled={busy} />
        </div>
        <button className="onboarding-continue" type="button" disabled={busy || !/\d/.test(amount)}
          aria-busy={busy} onClick={() => complete()}>Continue</button>
        {error && <p className="onboarding-error" role="alert">{error}</p>}
        <button className="onboarding-skip" type="button" disabled={busy} onClick={() => complete(true)}>Skip for now</button>
      </motion.div>
      {ready && (
        <motion.div className="onboarding-home" style={{ opacity: homeOpacity }} inert aria-hidden="true">
          <Home preview />
        </motion.div>
      )}
    </main>
  );
}
