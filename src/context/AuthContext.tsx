import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import type { Role } from "@/modules/types";

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  totpEnabled: boolean;
}

export interface CompanyInfo {
  id: string;
  name: string;
  slug: string;
  npwp?: string | null;
  address?: string | null;
  require_2fa?: number;
  working_days_per_month?: number;
}

interface AuthContextValue {
  user: StaffUser | null;
  role: Role | null;
  company: CompanyInfo | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const data = await apiFetch<{ user: StaffUser; company: CompanyInfo }>("/api/auth/me");
      setUser(data.user);
      setCompany(data.company);
    } catch {
      setUser(null);
      setCompany(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const p = window.location.pathname;
    if (p.startsWith("/portal") || p === "/employee-login") {
      setLoading(false);
    } else {
      void refresh();
    }
  }, []);

  const logout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setCompany(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, role: user?.role ?? null, company, loading, refresh, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
