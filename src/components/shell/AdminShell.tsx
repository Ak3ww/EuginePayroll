import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { LogOut, Menu, Search, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BrandLoader } from "@/components/kit";
import { matchNav, navForRole, searchCommands } from "@/modules/registry";
import type { Role } from "@/modules/types";

export function RequireStaff({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <BrandLoader fullScreen />;
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

export function RoleGate({
  roles,
  fallback,
  children,
}: {
  roles: Role[];
  fallback: ReactNode;
  children: ReactNode;
}) {
  const { role } = useAuth();
  if (!role || !roles.includes(role)) return <>{fallback}</>;
  return <>{children}</>;
}

export function Forbidden() {
  return (
    <div className="wb-card mx-auto my-12 max-w-lg p-8 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-accent">403 · Money & Role Isolation</p>
      <h2 className="mt-2 font-display text-xl font-bold text-ink">Access Restricted</h2>
      <p className="mt-2 text-sm text-muted">
        Your current role does not have permission to view this workspace module. Financial & payroll tables are
        isolated at the API layer.
      </p>
    </div>
  );
}

export function AdminShell() {
  const { user, role, company, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const mainRef = useRef<HTMLDivElement>(null);

  const sections = useMemo(() => navForRole(role), [role]);
  const allNavItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const activeNav = matchNav(allNavItems, location.pathname);

  const availableCommands = useMemo(
    () =>
      searchCommands.filter(
        (c) =>
          role &&
          c.roles.includes(role) &&
          (c.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
            c.keywords.some((k) => k.toLowerCase().includes(cmdQuery.toLowerCase())))
      ),
    [role, cmdQuery]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === "Escape") setCmdOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || !mainRef.current) return;
    try {
      const targets = mainRef.current.querySelectorAll(".gsap-stagger");
      if (targets.length === 0) return;
      gsap.fromTo(
        targets,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.32, stagger: 0.05, ease: "power3.out", clearProps: "all" }
      );
    } catch {
      // Fallback safely if GSAP cannot animate
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate("/auth");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-rule bg-paper-2">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-rule px-5">
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-accent font-mono text-xs font-bold text-accent-ink">
              EM
            </span>
            <div className="leading-none">
              <span className="block font-display text-sm font-bold tracking-tight text-ink">EuginePayroll</span>
              <span className="block font-mono text-[10px] uppercase tracking-wider text-muted">
                {company?.name ?? "Eugine Media"}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1.5 text-muted hover:bg-paper-3 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-5 px-3 py-5" aria-label="Primary navigation">
          {sections.map((section) => (
            <div key={section.group}>
              <div className="px-2.5 pb-1.5 font-mono text-[11px] font-medium uppercase tracking-widest text-muted">
                {section.group}
              </div>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav?.key === item.key;
                  return (
                    <li key={item.key}>
                      <Link
                        to={item.href}
                        className={`flex items-center gap-2.5 whitespace-nowrap rounded px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
                          isActive
                            ? "bg-accent-soft text-accent"
                            : "text-ink/80 hover:bg-paper-3 hover:text-ink"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-rule p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
            <p className="flex items-center gap-1 font-mono text-[11px] uppercase text-muted">
              <ShieldCheck className="h-3 w-3 text-accent" />
              {user?.role} {user?.totpEnabled ? "· 2FA" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-rule text-muted hover:bg-paper-3 hover:text-ink"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-paper text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[400] flex lg:hidden">
          <div className="w-72 max-w-[85vw] bg-paper-2">{sidebarContent}</div>
          <button
            type="button"
            className="flex-1 bg-ink/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-label="Close overlay"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* N13 Inline ⌘K Search Pill Top Bar */}
        <header className="sticky top-0 z-[200] flex h-16 items-center justify-between gap-4 border-b border-rule bg-paper-2/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded border border-rule text-ink lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-10 w-full max-w-xs items-center justify-between gap-6 rounded border border-rule bg-paper px-3 text-sm text-muted hover:border-neutral sm:w-72"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Search className="h-4 w-4" />
                <span>Jump to module…</span>
              </span>
              <kbd className="rounded border border-rule bg-paper-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/employee-login"
              className="hidden whitespace-nowrap rounded border border-rule px-3 py-1.5 font-mono text-xs text-muted hover:border-accent hover:text-accent sm:inline-flex"
            >
              Employee Portal →
            </Link>
          </div>
        </header>

        <main ref={mainRef} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>

        {/* Ft2 Inline Single-Line Footer */}
        <footer className="border-t border-rule px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted">
            <span>Eugine Media Group · Payroll &amp; People Platform</span>
            <span>Role: {role?.toUpperCase()} · RBAC &amp; Audit Enforced</span>
          </div>
        </footer>
      </div>

      {/* Command Palette Modal */}
      {cmdOpen && (
        <div className="fixed inset-0 z-[400] flex items-start justify-center bg-ink/30 px-4 pt-24 backdrop-blur-[2px]">
          <div className="wb-card w-full max-w-lg overflow-hidden shadow-lg">
            <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
              <Search className="h-4 w-4 text-muted" />
              <input
                autoFocus
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type a command or page…"
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="rounded px-1.5 py-0.5 font-mono text-xs text-muted hover:bg-paper-3"
              >
                ESC
              </button>
            </div>
            <ul className="max-h-72 overflow-y-auto p-2">
              {availableCommands.length === 0 ? (
                <li className="px-3 py-6 text-center text-sm text-muted">No matching commands.</li>
              ) : (
                availableCommands.map((cmd) => {
                  const Icon = cmd.icon;
                  return (
                    <li key={cmd.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCmdOpen(false);
                          setCmdQuery("");
                          navigate(cmd.href);
                        }}
                        className="flex w-full items-center justify-between rounded px-3 py-2.5 text-left text-sm text-ink hover:bg-accent-soft hover:text-accent"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4" />
                          <span>{cmd.label}</span>
                        </span>
                        <span className="font-mono text-xs text-muted">{cmd.group}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
