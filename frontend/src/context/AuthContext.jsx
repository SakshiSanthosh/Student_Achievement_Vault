import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { STORAGE_KEYS, getFromStorage } from '../services/storage';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleStorageUpdate = (e) => {
      if (e.detail && e.detail.key === STORAGE_KEYS.CURRENT_USER) {
        setUser(e.detail.value);
      }
    };
    window.addEventListener('vault_storage_update', handleStorageUpdate);
    return () => window.removeEventListener('vault_storage_update', handleStorageUpdate);
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const loggedIn = await authService.login(email, password);
      setUser(loggedIn);
      return loggedIn;
    } finally {
      setLoading(false);
    }
  };

  const demoLogin = (role) => {
    setLoading(true);
    try {
      const demoUser = authService.demoLogin(role);
      setUser(demoUser);
      return demoUser;
    } finally {
      setLoading(false);
    }
  };

  const register = async (studentData) => {
    setLoading(true);
    try {
      const registered = await authService.register(studentData);
      setUser(registered);
      return registered;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    authService.logout();
    setUser(null);
  };

  const reloadUser = () => {
    setUser(authService.getCurrentUser());
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isAuthenticated: !!user,
        loading,
        login,
        demoLogin,
        register,
        logout,
        reloadUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
