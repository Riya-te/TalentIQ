import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/auth.service';
import { registerSessionExpiredHandler, setAccessToken } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setOrganization(null);
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      clearSession();
    });
    return () => registerSessionExpiredHandler(null);
  }, [clearSession]);

  // Restore session silently from HttpOnly refresh cookie on page reload.
  // authService.refresh() shares one in-flight promise so StrictMode never double-rotates.
  useEffect(() => {
    let active = true;
    authService
      .refresh()
      .then((data) => {
        if (!active) return;
        setUser(data?.user || null);
        setOrganization(data?.organization || null);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession]);

  const applyAuthData = useCallback((data) => {
    setUser(data?.user || null);
    setOrganization(data?.organization || null);
    return data;
  }, []);

  const login = useCallback(
    async (credentials) => {
      const data = await authService.login(credentials);
      return applyAuthData(data);
    },
    [applyAuthData]
  );

  const registerCandidate = useCallback(
    async (payload) => {
      const data = await authService.registerCandidate(payload);
      return applyAuthData(data);
    },
    [applyAuthData]
  );

  const registerRecruiter = useCallback(
    async (payload) => {
      const data = await authService.registerRecruiter(payload);
      return applyAuthData(data);
    },
    [applyAuthData]
  );

  const acceptInvitation = useCallback(
    async (payload) => {
      const data = await authService.acceptInvitation(payload);
      return applyAuthData(data);
    },
    [applyAuthData]
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const data = await authService.getMe();
    setUser(data?.user || null);
    setOrganization(data?.organization || null);
    return data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      organization,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      registerCandidate,
      registerRecruiter,
      acceptInvitation,
      logout,
      refreshUser,
      setUser,
      setOrganization,
      clearSession,
    }),
    [
      user,
      organization,
      isLoading,
      login,
      registerCandidate,
      registerRecruiter,
      acceptInvitation,
      logout,
      refreshUser,
      clearSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
