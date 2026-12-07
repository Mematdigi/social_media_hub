import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
<<<<<<< HEAD
import { authAPI, deviceTokenStore } from '../services/api';
=======
import { authAPI } from '../services/api';
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('socialhub_token'));
  const [loading, setLoading] = useState(true);

  const fetchUser = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const response = await authAPI.getMe();
      setUser(response.data);
    } catch (error) {
      console.error('Failed to fetch user:', error);
      localStorage.removeItem('socialhub_token');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

<<<<<<< HEAD
  // Save the session once the server hands us a token
  const startSession = (newToken, userData) => {
=======
  const login = async (email, password) => {
    const response = await authAPI.login({ email, password });
    const { token: newToken, user: userData } = response.data;
    
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
    localStorage.setItem('socialhub_token', newToken);
    localStorage.setItem('socialhub_user_id', userData.id);
    setToken(newToken);
    setUser(userData);
<<<<<<< HEAD
    return userData;
  };

  // 🆕 Two-step verification: login/register may answer with { otpRequired, challengeId, email, … }
  //    instead of a token. In that case the page shows the code screen and calls verifyOtp().
  const login = async (email, password) => {
    const response = await authAPI.login({ email, password, deviceToken: deviceTokenStore.get(email) });
    if (response.data?.otpRequired) return { ...response.data, loginEmail: email };
    return startSession(response.data.token, response.data.user);
  };

  const register = async (name, email, password) => {
    const response = await authAPI.register({ name, email, password });
    if (response.data?.otpRequired) return { ...response.data, loginEmail: email };
    return startSession(response.data.token, response.data.user);
  };

  const verifyOtp = async ({ challengeId, code, rememberDevice = false, email }) => {
    const response = await authAPI.verifyOtp({ challengeId, code, rememberDevice });
    const { token: newToken, user: userData, deviceToken } = response.data;
    if (deviceToken) deviceTokenStore.set(email || userData.email, deviceToken);
    return startSession(newToken, userData);
  };

  const resendOtp = async (challengeId) => (await authAPI.resendOtp(challengeId)).data;

=======
    
    return userData;
  };

  const register = async (name, email, password) => {
    const response = await authAPI.register({ name, email, password });
    const { token: newToken, user: userData } = response.data;
    
    localStorage.setItem('socialhub_token', newToken);
    localStorage.setItem('socialhub_user_id', userData.id);
    setToken(newToken);
    setUser(userData);
    
    return userData;
  };

>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
  const logout = () => {
    localStorage.removeItem('socialhub_token');
    localStorage.removeItem('socialhub_user_id');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      login,
      register,
<<<<<<< HEAD
      verifyOtp,
      resendOtp,
=======
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
      logout,
      isAuthenticated: !!user,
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

export default AuthContext;
