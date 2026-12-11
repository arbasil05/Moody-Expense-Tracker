import { Home } from './pages/Home/Home.jsx';
import { Login } from './pages/Login/Login.jsx';
import { useAuth } from './hooks/useAuth.js';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Add } from './pages/Add/Add.jsx';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div style={{ minHeight: '100dvh', background: '#0B1220' }} />;
  }

  if (!user) return <Login />;

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/add" element={<Add />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
