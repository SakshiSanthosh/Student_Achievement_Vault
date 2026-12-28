import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { setAuthToken, clearAuthToken } from '../services/apiClient';
import { supabase } from '../services/supabaseClient';
import { STORAGE_KEYS, saveToStorage } from '../services/storage';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [initializing, setInitializing] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // 1. Initial session restoration from Supabase Auth
    authService.restoreSession()
      .then((restored) => {
        if (isMounted) {
          setUser(restored || null);
        }
      })
      .catch((err) => {
        console.warn('Failed to restore Supabase session:', err?.message || err);
        if (isMounted) setUser(null);
      })
      .finally(() => {
        if (isMounted) setInitializing(false);
      });

    // 2. React to Supabase Auth state changes (ignoring intermediate login transitions)
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (authService.isAuthTransitionInProgress()) {
        return;
      }

      if (event === 'INITIAL_SESSION') {
        if (session?.access_token) {
          setAuthToken(session.access_token);
        } else {
          clearAuthToken();
          saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
          if (isMounted) setUser(null);
        }
        return;
      }

      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.access_token) {
        setAuthToken(session.access_token);
        if (event === 'TOKEN_REFRESHED') {
          return;
        }
        const restored = await authService.restoreSession();
        if (isMounted) {
          setUser(restored || null);
        }
      } else if (event === 'SIGNED_OUT') {
        clearAuthToken();
        saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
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

  const register = async (studentData) => {
    setLoading(true);
    try {
      const registered = await authService.register(studentData);
      if (!registered?.requiresEmailVerification) {
        setUser(registered);
      }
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
    setUser(refreshed || null);
    return refreshed || null;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isAuthenticated: !!user,
        initializing,
        loading,
        login,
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
