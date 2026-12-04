import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchCurrentUserRequest,
  loginRequest,
  logoutRequest
} from '../services/auth.service.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetchCurrentUserRequest();
      setUser(response.data?.user || null);
      setPermissions(response.data?.permissions || []);
    } catch {
      setUser(null);
      setPermissions([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setPermissions([]);
    };
    window.addEventListener('resolveiq:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('resolveiq:unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const response = await loginRequest({ email, password });
    const nextUser = response.data?.user || null;
    const nextPermissions = response.data?.permissions || [];
    setUser(nextUser);
    setPermissions(nextPermissions);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
      setPermissions([]);
    }
  }, []);

  const hasPermission = useCallback(
    (permission) => {
      if (!permission) return true;
      return permissions.includes(permission);
    },
    [permissions]
  );

  const value = useMemo(
    () => ({
      user,
      permissions,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      logout,
      refreshUser,
      hasPermission
    }),
    [user, permissions, isLoading, login, logout, refreshUser, hasPermission]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
