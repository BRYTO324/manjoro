'use client';

import React, { useState, useEffect } from 'react';
import ClientApp from '../components/ClientApp';
import LoginView from '../views/LoginView';
import { getAccessToken, getStoredUser, clearTokens, authApi } from '../lib/api';

export default function Page() {
  const [isLogged, setIsLogged] = useState(false);
  const [role, setRole] = useState('super_admin');
  const [supportOfficerContext, setSupportOfficerContext] = useState({
    country: 'Kenya',
    supportTask: 'stays',
  });

  // Restore session on mount
  useEffect(() => {
    const token = getAccessToken();
    const user = getStoredUser();
    if (token && user) {
      // Map backend role to frontend role string
      const mappedRole =
        user.role === 'SUPER_ADMIN' ? 'super_admin' :
        user.role === 'ADMIN' ? 'customer_support' :
        'super_admin';
      setRole(mappedRole);
      setIsLogged(true);
    }
  }, []);

  const handleLogin = (userRole, task) => {
    setRole(userRole);
    if (userRole === 'customer_support' && task) {
      setSupportOfficerContext((prev) => ({ ...prev, supportTask: task }));
    }
    setIsLogged(true);
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore — clear tokens regardless
    } finally {
      clearTokens();
      setIsLogged(false);
    }
  };

  if (!isLogged) {
    return <LoginView onLogin={handleLogin} />;
  }

  return (
    <ClientApp
      role={role}
      supportOfficerContext={supportOfficerContext}
      setIsLogged={handleLogout}
    />
  );
}
