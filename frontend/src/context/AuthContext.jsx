import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { supabase } from '../services/supabaseClient';
import { STORAGE_KEYS } from '../services/storage';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // 1. Initial session restoration from Supabase Auth
    authService.restoreSession()
      .then((restored) => {
        if (isMounted && restored) {
          setUser(restored);
        }
      })
      .catch((err) => {
        console.warn('Failed to restore Supabase session:', err?.message || err);
      });

    // 2. React to Supabase Auth state changes
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'SIGNED_IN' && session) {
        const restored = await authService.restoreSession();
        if (isMounted && restored) {
          setUser(restored);
        }
      } else if (event === 'SIGNED_OUT') {
        if (isMounted) {
          setUser(null);
        }
      }
    });

    // 3. React to local vault storage updates
    const handleStorageUpdate = (e) => {
      if (e.detail && e.detail.key === STORAGE_KEYS.CURRENT_USER) {
        setUser(e.detail.value);
      }
    };
    window.addEventListener('vault_storage_update', handleStorageUpdate);

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
      window.removeEventListener('vault_storage_update', handleStorageUpdate);
    };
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
    return authService.demoLogin(role);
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

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  const reloadUser = async () => {
    const refreshed = await authService.restoreSession();
    setUser(refreshed || authService.getCurrentUser());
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
