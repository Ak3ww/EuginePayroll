import { lazy } from "react";
import {
  Banknote,
  Briefcase,
  CalendarDays,
  Clock,
  HandCoins,
  LayoutDashboard,
  Percent,
  Receipt,
  ScrollText,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { NAV_GROUP_ORDER, type ModuleManifest, type ModuleNavItem, type ModuleRoute, type NavGroup, type Role, type SearchCommand } from "./types";

const DashboardPage = lazy(() => import("./platform/pages/DashboardPage"));
const AuditLogPage = lazy(() => import("./platform/pages/AuditLogPage"));
const UsersSecurityPage = lazy(() => import("./platform/pages/UsersSecurityPage"));
const EmployeesPage = lazy(() => import("./people/pages/EmployeesPage"));
const PositionsRolesPage = lazy(() => import("./people/pages/PositionsRolesPage"));
const AttendancePage = lazy(() => import("./time/pages/AttendancePage"));
const LeavePage = lazy(() => import("./leave/pages/LeavePage"));
const ExpensesPage = lazy(() => import("./expenses/pages/ExpensesPage"));
const CashbonPage = lazy(() => import("./expenses/pages/CashbonPage"));
const PayrollSheetPage = lazy(() => import("./payroll/pages/PayrollSheetPage"));
const SalariesPage = lazy(() => import("./payroll/pages/SalariesPage"));
const TaxRulesPage = lazy(() => import("./payroll/pages/TaxRulesPage"));

const ALL_STAFF: Role[] = ["owner", "hr", "finance"];
const FINANCE: Role[] = ["owner", "finance"];

export const modules: ModuleManifest[] = [
  {
    id: "platform",
    routes: [
      { path: "/dashboard", element: <DashboardPage />, roles: ALL_STAFF },
      { path: "/audit-logs", element: <AuditLogPage />, roles: ALL_STAFF },
      { path: "/security", element: <UsersSecurityPage />, roles: ALL_STAFF },
    ],
    nav: [
      { key: "platform.dashboard", label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, group: "Overview", roles: ALL_STAFF, order: 1 },
      { key: "platform.audit", label: "Audit Log", href: "/audit-logs", icon: ScrollText, group: "Governance", roles: ALL_STAFF, order: 80 },
      { key: "platform.security", label: "Security & 2FA", href: "/security", icon: ShieldCheck, group: "Governance", roles: ALL_STAFF, order: 90 },
    ],
    commands: [
      { id: "cmd.dash", label: "Go to Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ALL_STAFF, keywords: ["home", "kpi"], group: "Overview" },
      { id: "cmd.sec", label: "Security & Two-Factor Auth", href: "/security", icon: ShieldCheck, roles: ALL_STAFF, keywords: ["2fa", "totp", "users"], group: "Governance" },
    ],
  },
  {
    id: "people",
    routes: [
      { path: "/people", element: <EmployeesPage />, roles: ALL_STAFF },
      { path: "/positions", element: <PositionsRolesPage />, roles: ALL_STAFF },
    ],
    nav: [
      { key: "people.list", label: "Employees", href: "/people", icon: Users, group: "People", roles: ALL_STAFF, order: 10 },
      { key: "people.positions", label: "Positions & Roles", href: "/positions", icon: Briefcase, group: "People", roles: ALL_STAFF, order: 15 },
    ],
    commands: [
      { id: "cmd.people", label: "Employee Directory", href: "/people", icon: Users, roles: ALL_STAFF, keywords: ["staff", "nik", "ptkp"], group: "People" },
      { id: "cmd.positions", label: "Positions & Role Levels", href: "/positions", icon: Briefcase, roles: ALL_STAFF, keywords: ["position", "department", "role"], group: "People" },
    ],
  },
  {
    id: "time",
    routes: [{ path: "/attendance", element: <AttendancePage />, roles: ALL_STAFF }],
    nav: [{ key: "time.attendance", label: "Attendance & OT", href: "/attendance", icon: Clock, group: "People", roles: ALL_STAFF, order: 20 }],
  },
  {
    id: "leave",
    routes: [{ path: "/leave", element: <LeavePage />, roles: ALL_STAFF }],
    nav: [{ key: "leave.requests", label: "Leave Requests", href: "/leave", icon: CalendarDays, group: "People", roles: ALL_STAFF, order: 30 }],
  },
  {
    id: "expenses",
    routes: [
      { path: "/expenses", element: <ExpensesPage />, roles: ALL_STAFF },
      { path: "/cashbon", element: <CashbonPage />, roles: ALL_STAFF },
    ],
    nav: [
      { key: "expenses.claims", label: "Expense Claims", href: "/expenses", icon: Receipt, group: "People", roles: ALL_STAFF, order: 40 },
      { key: "expenses.cashbon", label: "Cashbon", href: "/cashbon", icon: HandCoins, group: "People", roles: ALL_STAFF, order: 45 },
    ],
  },
  {
    id: "payroll",
    routes: [
      { path: "/payroll", element: <PayrollSheetPage />, roles: FINANCE },
      { path: "/payroll/salaries", element: <SalariesPage />, roles: FINANCE },
      { path: "/payroll/rules", element: <TaxRulesPage />, roles: FINANCE },
    ],
    nav: [
      { key: "payroll.sheet", label: "Payroll Sheet", href: "/payroll", icon: Wallet, group: "Pay", roles: FINANCE, order: 10 },
      { key: "payroll.salaries", label: "Salaries", href: "/payroll/salaries", icon: Banknote, group: "Pay", roles: FINANCE, order: 20 },
      { key: "payroll.rules", label: "Tax & Rules Engine", href: "/payroll/rules", icon: Percent, group: "Pay", roles: FINANCE, order: 30 },
    ],
    commands: [
      { id: "cmd.run", label: "Run Monthly Payroll", href: "/payroll", icon: Wallet, roles: FINANCE, keywords: ["payslip", "pph21", "bpjs"], group: "Pay" },
      { id: "cmd.rules", label: "Switch Indonesia / Custom Tax Rules", href: "/payroll/rules", icon: Percent, roles: FINANCE, keywords: ["tax", "custom", "indonesia"], group: "Pay" },
    ],
  },
];

const byOrder = <T extends { order?: number }>(a: T, b: T) => (a.order ?? 100) - (b.order ?? 100);

export const adminRoutes: ModuleRoute[] = modules.flatMap((m) => m.routes);
export const adminNav: ModuleNavItem[] = modules.flatMap((m) => m.nav);
export const searchCommands: SearchCommand[] = modules.flatMap((m) => m.commands ?? []);

export interface NavSection {
  group: NavGroup;
  items: ModuleNavItem[];
}

export function navForRole(role: Role | null): NavSection[] {
  if (!role) return [];
  return NAV_GROUP_ORDER.map((group) => ({
    group,
    items: adminNav.filter((n) => n.group === group && n.roles.includes(role)).sort(byOrder),
  })).filter((s) => s.items.length > 0);
}

export function homeForRole(role: Role | null): string {
  const first = navForRole(role)[0]?.items[0];
  return first?.href ?? "/dashboard";
}

export function matchNav<T extends { href: string }>(items: T[], pathname: string): T | undefined {
  let best: T | undefined;
  for (const item of items) {
    const hit = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (hit && (!best || item.href.length > best.href.length)) best = item;
  }
  return best;
}
