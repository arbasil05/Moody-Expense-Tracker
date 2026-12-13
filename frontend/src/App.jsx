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
    function refresh() {
      if (document.visibilityState !== 'visible' || Date.now() - lastRefresh < 30_000) return;
      lastRefresh = Date.now();
      refreshHomeOverview().catch(() => {});
      prefetchTransactions({ force: true }).catch(() => {});
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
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
