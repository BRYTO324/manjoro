'use client';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  authApi,
  setTokens,
  clearTokens,
  getStoredUser,
  setStoredUser,
  getAccessToken,
} from '@/lib/api';

const AuthContext = createContext(undefined);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true); // hydrating from storage
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [onSuccessAction, setOnSuccessAction] = useState(null);

  // ─── Hydrate from localStorage on mount ──────────────────────────────────
  useEffect(() => {
    const stored = getStoredUser();
    const token = getAccessToken();
    if (stored && token) {
      setUser(stored);
      // Silently refresh profile in background
      authApi
        .me()
        .then((res) => {
          const fresh = res?.data ?? res;
          if (fresh) {
            setUser(fresh);
            setStoredUser(fresh);
          }
        })
        .catch(() => {
          // Token may be expired — clear and let user re-login
          clearTokens();
          setUser(null);
        });
    }
    setIsLoading(false);
  }, []);

  // ─── Login with email/password ────────────────────────────────────────────
  const login = useCallback(async (method, credentials = {}) => {
    if (method === 'email') {
      const { email, password } = credentials;
      const res = await authApi.login(email, password);
      const data = res?.data ?? res;
      setTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      setStoredUser(data.user);
      setIsAuthModalOpen(false);
      if (onSuccessAction) {
        onSuccessAction();
        setOnSuccessAction(null);
      }
      return data.user;
    }

    if (method === 'google' || method === 'apple') {
      // Social login — caller must pass a Firebase ID token
      const { token } = credentials;
      const res = await authApi.loginSocial(method, token);
      const data = res?.data ?? res;
      setTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      setStoredUser(data.user);
      setIsAuthModalOpen(false);
      if (onSuccessAction) {
        onSuccessAction();
        setOnSuccessAction(null);
      }
      return data.user;
    }
  }, [onSuccessAction]);

  // ─── Register ─────────────────────────────────────────────────────────────
  const register = useCallback(async (type, profileData) => {
    const res = await authApi.register(type, profileData);
    const data = res?.data ?? res;
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setStoredUser(data.user);
    setIsAuthModalOpen(false);
    if (onSuccessAction) {
      onSuccessAction();
      setOnSuccessAction(null);
    }
    return data.user;
  }, [onSuccessAction]);

  // ─── Logout ───────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore — clear locally regardless
    }
    clearTokens();
    setUser(null);
  }, []);

  // ─── Modal helpers ────────────────────────────────────────────────────────
  const openAuthModal = useCallback((onSuccess) => {
    if (onSuccess) setOnSuccessAction(() => onSuccess);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setOnSuccessAction(null);
  }, []);

  // ─── Refresh user profile ─────────────────────────────────────────────────
  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.me();
      const fresh = res?.data ?? res;
      if (fresh) {
        setUser(fresh);
        setStoredUser(fresh);
      }
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        isAuthModalOpen,
        login,
        register,
        logout,
        openAuthModal,
        closeAuthModal,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
