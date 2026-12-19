'use client';

import { createContext, useCallback, useEffect, useRef, useState, ReactNode } from 'react';
import api, { setAccount } from '@/lib/api';
import { User, LoginCredentials, RegisterData, AuthResponse, UserResponse } from '@/types';

export interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  fetchCurrentUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setLoading] = useState(true);
  const revision = useRef(0);
  const change = useCallback((account: User | null) => {
    revision.current++;
    setAccount(account?.id || '');
    setUser(account);
    setLoading(false);
  }, []);
  const fetchCurrentUser = useCallback(async () => {
    const version = ++revision.current;
    try {
      const {data} = await api.get<UserResponse>('/auth/me');
      if (version === revision.current) change(data.user);
    } catch {
      if (version === revision.current) change(null);
    }
  }, [change]);
  useEffect(() => {
    try { localStorage.removeItem('drecs_user'); localStorage.removeItem('drecs_token'); }
    catch { /* Storage may be unavailable in private browsing. */ }
    const expired = () => change(null);
    window.addEventListener('drecs:expired', expired);
    void fetchCurrentUser();
    return () => { window.removeEventListener('drecs:expired', expired); };
  }, [change, fetchCurrentUser]);

  async function signIn(path: string, body: LoginCredentials | RegisterData) {
    revision.current++;
    setLoading(true);
    try {
      const {data} = await api.post<AuthResponse>(path, body);
      if (!data.user) throw Error('Sign-in failed.');
      change(data.user);
    } finally { setLoading(false); }
  }
  async function logout() {
    await api.post('/auth/logout', {});
    change(null);
  }
  return <AuthContext.Provider value={{
    user, isLoading, isAuthenticated: !!user, logout, fetchCurrentUser,
    login: body => signIn('/auth/login', body),
    register: body => signIn('/auth/register', body),
  }}>{children}</AuthContext.Provider>;
}
