import { createContext, useContext, useState, type ReactNode } from 'react';
import type { AuthResponse, Role } from '../types';
import { setInMemoryToken } from '../api/axios';

interface AuthUser {
  token: string;
  email: string;
  role: Role;
}

interface AuthContextType {
  user: AuthUser | null;
  login: (data: AuthResponse) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const stored = localStorage.getItem('user');
      if (!stored) return null;
      const parsed: AuthUser = JSON.parse(stored);
      // Token geçerliliğini kontrol et
      const payload = JSON.parse(atob(parsed.token.split('.')[1]));
      if (payload.exp * 1000 < Date.now()) {
        // Token süresi dolmuş — localStorage'ı temizle ki expired token istek başlıklarına eklenmesin
        try {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        } catch { /* ignore */ }
        return null;
      }
      // Sayfa yenilendiğinde in-memory token'ı da doldur
      setInMemoryToken(parsed.token);
      return parsed;
    } catch {
      return null;
    }
  });

  const login = (data: AuthResponse) => {
    const authUser: AuthUser = {
      token: data.token,
      email: data.email,
      role: data.role as Role,
    };
    setInMemoryToken(data.token);
    try {
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(authUser));
    } catch {
      // Safari private mode throws QuotaExceededError — ignore, keep session in memory
    }
    setUser(authUser);
  };

  const logout = () => {
    setInMemoryToken(null);
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {
      // ignore Safari private mode errors
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
