import { useState } from 'react';
import { LoginForm } from '../../components/login/LoginForm.jsx';
import { LoginHeader } from '../../components/login/LoginHeader.jsx';
import { LoginIllustration } from '../../components/login/LoginIllustration.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import './Login.css';

export function Login() {
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (credentials) => {
    setIsLoading(true);
    setError('');
    try {
      await login(credentials);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-layout">
        <div className="login-illustration-panel">
          <LoginIllustration />
        </div>
        <section className="login-form-panel" aria-label="Sign in">
          <div className="login-container">
            <LoginHeader />
            <LoginForm
              onSubmit={handleLogin}
              isLoading={isLoading}
              authError={error}
              onClearError={() => setError('')}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
