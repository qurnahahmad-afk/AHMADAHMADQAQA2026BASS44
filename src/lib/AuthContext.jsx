import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabaseClient';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const AUTO_LOGIN_EMAIL = "ahmad.qurnah@crystel.co";
  const AUTO_LOGIN_PASSWORD = "QMaster@2026!";

  const checkUserAuth = useCallback(async () => {
    try {
      setIsLoadingAuth(true);
      setAuthError(null);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        try {
          await base44.auth.loginViaEmailPassword(AUTO_LOGIN_EMAIL, AUTO_LOGIN_PASSWORD);
        } catch (loginErr) {
          setUser(null);
          setIsAuthenticated(false);
          setAuthChecked(true);
          setIsLoadingAuth(false);
          setAuthError({ type: 'auth_required', message: loginErr.message || 'Auto-login failed' });
          return;
        }
      }
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthChecked(true);
      setIsLoadingAuth(false);
    } catch (error) {
      setUser(null);
      setIsAuthenticated(false);
      setAuthChecked(true);
      setIsLoadingAuth(false);
      if (error?.status === 401 || error?.status === 403 || error?.message?.includes('not authenticated') || error?.message?.includes('Profile not found') || error?.message?.includes('inactive')) {
        setAuthError({ type: 'auth_required', message: error.message || 'Authentication required' });
      }
    }
  }, []);

  useEffect(() => {
    checkUserAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      (async () => {
        if (event === 'SIGNED_OUT' || !session) {
          try {
            await base44.auth.loginViaEmailPassword(AUTO_LOGIN_EMAIL, AUTO_LOGIN_PASSWORD);
            const currentUser = await base44.auth.me();
            setUser(currentUser);
            setIsAuthenticated(true);
          } catch (e) {
            setUser(null);
            setIsAuthenticated(false);
          }
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          try {
            const currentUser = await base44.auth.me();
            setUser(currentUser);
            setIsAuthenticated(true);
            setAuthError(null);
          } catch (e) {
            // Profile might not be loaded yet
          }
        }
      })();
    });

    return () => subscription.unsubscribe();
  }, [checkUserAuth]);

  const logout = useCallback(async (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    await base44.auth.logout(shouldRedirect ? '/' : undefined);
  }, []);

  const navigateToLogin = useCallback(() => {
    checkUserAuth();
  }, [checkUserAuth]);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      authError,
      authChecked,
      logout,
      navigateToLogin,
      checkUserAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
