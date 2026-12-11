import { Home } from './pages/Home/Home.jsx';
import { Login } from './pages/Login/Login.jsx';
import { useAuth } from './hooks/useAuth.js';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Add } from './pages/Add/Add.jsx';
import { Transactions } from './pages/Transactions/Transactions.jsx';
import { Analytics } from './pages/Analytics/Analytics.jsx';
import { Onboarding } from './onboarding/Onboarding.jsx';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div style={{ minHeight: '100dvh', background: '#0B1220' }} />;
  }

  if (!user) return <Login />;
  if (!user.onboarded) return <Onboarding />;

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/add" element={<Add />} />
      <Route path="/transactions" element={<Transactions />} />
      <Route path="/analytics" element={<Analytics />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
