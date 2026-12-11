import { useState } from 'react';
import { LoginForm } from '../../components/login/LoginForm.jsx';
import { LoginHeader } from '../../components/login/LoginHeader.jsx';
import { LoginIllustration } from '../../components/login/LoginIllustration.jsx';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import './Login.css';

export function Login() {
  const { login, completeLogin } = useAuth();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { playTransition, overlay } = useSwipeUp(
    { up: '/' },
    { '/': <Home preview /> },
  );

  const handleLogin = async (credentials) => {
    setIsLoading(true);
    setError('');
    try {
      const authenticatedUser = await login(credentials, { deferUserUpdate: true });
      if (!authenticatedUser) throw new Error('Unable to verify this account.');

      if (!authenticatedUser.onboarded) {
        completeLogin(authenticatedUser);
        return;
      }

      const started = playTransition('/', {
        direction: 'up',
        onComplete: () => {
          setIsLoading(false);
          completeLogin(authenticatedUser);
          navigate('/', { replace: true });
        },
      });
      if (!started) throw new Error('Unable to reveal Home. Please try again.');
    } catch (err) {
      setError(err.message || 'Authentication failed');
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
      {overlay}
    </main>
  );
}
