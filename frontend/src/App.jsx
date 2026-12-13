import { useEffect } from 'react';
import { Home } from './pages/Home/Home.jsx';
import { Login } from './pages/Login/Login.jsx';
import { useAuth } from './hooks/useAuth.js';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RecurringPayments } from './pages/Add/RecurringPayments.jsx';
import { Add } from './pages/Add/Add.jsx';
import { Transactions, prefetchTransactions } from './pages/Transactions/Transactions.jsx';
import { refreshHomeOverview } from './hooks/useDashboard.js';
import { Analytics } from './pages/Analytics/Analytics.jsx';
import { Onboarding } from './onboarding/Onboarding.jsx';
import { ToastHost } from './components/ui/ToastHost.jsx';

export default function App() {
  const { user, loading, sessionReady } = useAuth();
  const userId = user?.onboarded ? user.id : null;

  useEffect(() => {
    if (!userId || !sessionReady) return;
    let lastRefresh = 0;
    let midnight;
    function scheduleMidnight() {
      clearTimeout(midnight);
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      midnight = setTimeout(() => {
        refreshHomeOverview({ boundariesOnly: true }).catch(() => {});
        scheduleMidnight();
      }, tomorrow - now);
    }
    function refresh() {
      if (document.visibilityState !== 'visible') return;
      scheduleMidnight();
      if (Date.now() - lastRefresh < 30_000) {
        refreshHomeOverview({ boundariesOnly: true }).catch(() => {});
        return;
      }
      lastRefresh = Date.now();
      refreshHomeOverview().catch(() => {});
      prefetchTransactions({ force: true }).catch(() => {});
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(midnight);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId, sessionReady]);

  if (loading) {
    return <div style={{ minHeight: '100dvh', background: '#0B1220' }} />;
  }

  if (!user) return <Login />;
  if (!user.onboarded) return <Onboarding />;

  return (
    <>
      <Routes key={user.id}>
        <Route path="/" element={<Home />} />
        <Route path="/add" element={<Add />}>
          <Route path="recurring-payments" element={<RecurringPayments />} />
        </Route>
        <Route path="/transactions" element={<Transactions />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastHost />
    </>
  );
}
