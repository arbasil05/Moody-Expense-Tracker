import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { login as loginRequest, logout as logoutRequest, getCurrentUser } from '../services/authService.js';
import { readSnapshotAccount, setSnapshotAccount } from '../core/snapshot.js';

const AuthContext = createContext(null);
const cachedAccount = readSnapshotAccount();
if (cachedAccount) setSnapshotAccount(cachedAccount);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(cachedAccount);
  const [loading, setLoading] = useState(!cachedAccount);
  const [sessionReady, setSessionReady] = useState(false);
  const authVersion = useRef(0);
  const updateUser = useCallback((next) => {
    authVersion.current += 1;
    setSnapshotAccount(next);
    setUser(next);
    setSessionReady(Boolean(next));
  }, []);

  useEffect(() => {
    let active = true;
    let needsRestore = true;
    function restore() {
      if (!needsRestore) return;
      needsRestore = false;
      const version = authVersion.current;
      getCurrentUser()
        .then((currentUser) => {
          if (active && version === authVersion.current) updateUser(currentUser);
        })
        .catch(() => {
          // Retry session verification on reconnect while the cached account is visible.
          needsRestore = active && version === authVersion.current;
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    restore();
    function expireSession() {
      updateUser(null);
    }
    window.addEventListener('expense:session-expired', expireSession);
    window.addEventListener('online', restore);
    return () => {
      active = false;
      window.removeEventListener('expense:session-expired', expireSession);
      window.removeEventListener('online', restore);
    };
  }, [updateUser]);

  const login = useCallback(async (credentials, { deferUserUpdate = false } = {}) => {
    const authenticatedUser = await loginRequest(credentials);
    if (!deferUserUpdate) updateUser(authenticatedUser);
    return authenticatedUser;
  }, [updateUser]);

  const completeLogin = useCallback((authenticatedUser) => {
    updateUser(authenticatedUser);
  }, [updateUser]);

  const logout = useCallback(async () => {
    await logoutRequest();
    updateUser(null);
  }, [updateUser]);

  const finishOnboarding = useCallback((profile) => {
    updateUser(profile);
  }, [updateUser]);

  const value = useMemo(
    () => ({ user, loading, sessionReady, login, completeLogin, logout, finishOnboarding }),
    [user, loading, sessionReady, login, completeLogin, logout, finishOnboarding],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
