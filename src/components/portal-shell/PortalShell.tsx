import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Banknote, CalendarDays, FileText, Home, LogOut, Receipt } from "lucide-react";
import { useEmployeeAuth } from "@/context/EmployeeAuthContext";
import { BrandLoader } from "@/components/kit";

// Employee self-clocking is hidden (kept intact in routes/API); Attendance & OT are managed by Owner/HR.
const PORTAL_ITEMS = [
  { label: "Home", href: "/portal", icon: Home },
  { label: "Payslips", href: "/portal/payslips", icon: FileText },
  { label: "Leave", href: "/portal/leave", icon: CalendarDays },
  { label: "Expenses", href: "/portal/expenses", icon: Receipt },
  { label: "Cashbon", href: "/portal/cashbon", icon: Banknote },
];

export function PortalGuard() {
  const { employee, loading } = useEmployeeAuth();
  if (loading) return <BrandLoader fullScreen />;
  if (!employee) return <Navigate to="/employee-login" replace />;
  return <PortalShell />;
}

export function PortalShell() {
  const { employee, logout } = useEmployeeAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/employee-login");
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-paper pb-16 text-ink md:flex-row md:pb-0">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-rule bg-paper-2 md:flex">
        <div>
          <div className="flex h-16 items-center gap-2.5 border-b border-rule px-5">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-accent font-mono text-xs font-bold text-accent-ink">
              EM
            </span>
            <div className="leading-none">
              <span className="block font-display text-sm font-bold text-ink">Employee Portal</span>
              <span className="block font-mono text-[10px] uppercase text-muted">Eugine Media Group</span>
            </div>
          </div>
          <nav className="space-y-1 p-3" aria-label="Employee navigation">
            {PORTAL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.href;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded px-3 py-2 text-sm font-medium ${
                    active ? "bg-accent-soft text-accent" : "text-ink/80 hover:bg-paper-3"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-rule p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{employee?.full_name}</p>
              <p className="font-mono text-xs text-muted">{employee?.employee_code}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 w-9 items-center justify-center rounded border border-rule text-muted hover:bg-paper-3"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-[200] flex h-16 items-center justify-around border-t border-rule bg-paper-2 md:hidden"
        aria-label="Mobile navigation"
      >
        {PORTAL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.href;
          return (
            <Link
              key={item.href}
              to={item.href}
              className={`flex min-h-[44px] flex-col items-center justify-center px-2 text-[11px] font-medium ${
                active ? "text-accent" : "text-muted"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="mt-0.5">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
