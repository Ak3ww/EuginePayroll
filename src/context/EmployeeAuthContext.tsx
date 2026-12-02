import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api";

export interface PortalEmployee {
  id: string;
  employee_code: string;
  nik: string;
  npwp?: string | null;
  ptkp_status: string;
  full_name: string;
  email: string;
  phone?: string | null;
  position_title: string;
  department_name?: string | null;
  join_date: string;
  bank_name?: string | null;
  bank_account?: string | null;
}

interface EmployeeAuthContextValue {
  employee: PortalEmployee | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const EmployeeAuthContext = createContext<EmployeeAuthContextValue | null>(null);

export function EmployeeAuthProvider({ children }: { children: ReactNode }) {
  const [employee, setEmployee] = useState<PortalEmployee | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const data = await apiFetch<{ employee: PortalEmployee }>("/api/portal/me");
      setEmployee(data.employee);
    } catch {
      setEmployee(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const p = window.location.pathname;
    if (p.startsWith("/portal") || p === "/employee-login") {
      void refresh();
    } else {
      setLoading(false);
    }
  }, []);

  const logout = async () => {
    try {
      await apiFetch("/api/portal/logout", { method: "POST" });
    } finally {
      setEmployee(null);
    }
  };

  return (
    <EmployeeAuthContext.Provider value={{ employee, loading, refresh, logout }}>
      {children}
    </EmployeeAuthContext.Provider>
  );
}

export function useEmployeeAuth(): EmployeeAuthContextValue {
  const ctx = useContext(EmployeeAuthContext);
  if (!ctx) throw new Error("useEmployeeAuth must be used inside EmployeeAuthProvider");
  return ctx;
}
