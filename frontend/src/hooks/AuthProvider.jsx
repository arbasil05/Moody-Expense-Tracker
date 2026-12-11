import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { login as loginRequest, getCurrentUser } from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials, { deferUserUpdate = false } = {}) => {
    const authenticatedUser = await loginRequest(credentials);
    if (!deferUserUpdate) setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const completeLogin = useCallback((authenticatedUser) => {
    setUser(authenticatedUser);
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  const finishOnboarding = useCallback((profile) => {
    setUser(profile);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, completeLogin, logout, finishOnboarding }),
    [user, loading, login, completeLogin, logout, finishOnboarding],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
