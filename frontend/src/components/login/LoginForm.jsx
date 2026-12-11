import { useState } from 'react';
import { AuthInput } from './AuthInput.jsx';
import { LoginButton } from './LoginButton.jsx';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm({ onSubmit, isLoading, authError, onClearError }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ email: '', password: '' });

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (fieldErrors.email) {
      setFieldErrors((prev) => ({ ...prev, email: '' }));
    }
    if (authError) onClearError();
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: '' }));
    }
    if (authError) onClearError();
  };

  const validate = () => {
    const errors = { email: '', password: '' };
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Email address is required';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address';
    }

    if (!password) {
      errors.password = 'Password is required';
    }

    setFieldErrors(errors);
    return !errors.email && !errors.password;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    if (!validate()) return;

    await onSubmit({ email: email.trim(), password });
  };

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {authError && (
        <div className="login-error-banner" role="alert">
          {authError}
        </div>
      )}

      <AuthInput
        id="email"
        label="Email address"
        type="email"
        icon="user"
        value={email}
        onChange={handleEmailChange}
        placeholder="Enter your email address"
        autoComplete="email"
        error={fieldErrors.email}
        disabled={isLoading}
      />

      <AuthInput
        id="password"
        label="Password"
        type="password"
        icon="lock"
        value={password}
        onChange={handlePasswordChange}
        placeholder="Enter your password"
        autoComplete="current-password"
        error={fieldErrors.password}
        disabled={isLoading}
      />

      <LoginButton isLoading={isLoading} />
    </form>
  );
}
