import React, { createContext, useState, useContext, useCallback } from 'react';

const AuthContext = createContext();

const DEFAULT_USER = {
  id: "auto-admin",
  email: "admin@system.local",
  full_name: "Administrator",
  role: "Super Admin",
  first_name: "Admin",
  last_name: "User",
  force_password_change: false,
  profile: {
    full_name: "Administrator",
    role: "Super Admin",
    status: "active",
  },
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(true);

  const checkUserAuth = useCallback(async () => {
    setUser(DEFAULT_USER);
    setIsAuthenticated(true);
    setAuthChecked(true);
    setIsLoadingAuth(false);
    setAuthError(null);
  }, []);

  const logout = useCallback(async () => {
    setUser(DEFAULT_USER);
    setIsAuthenticated(true);
  }, []);

  const navigateToLogin = useCallback(() => {
    // No-op: authentication is disabled
  }, []);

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
