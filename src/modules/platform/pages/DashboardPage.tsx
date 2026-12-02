import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatIDR } from "@/lib/format";
import { BrandLoader, Money, PageHeader, SectionCard, StatTile, StatusBadge } from "@/components/kit";

interface DashboardResponse {
  kpis: {
    activeEmployees: number;
    pendingLeaves: number;
    pendingExpenses: number;
    departments: number;
  };
  payrollSummary: {
    period_month: string;
    status: string;
    rule_mode: string;
    total_gross: number;
    total_deductions: number;
    total_net: number;
    employee_count: number;
  } | null;
  departmentBreakdown: Array<{ department: string; total_net: number }>;
}

export default function DashboardPage() {
  const { user, role } = useAuth();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["platform", "dashboard", role],
    queryFn: () => apiFetch<DashboardResponse>("/api/platform/dashboard"),
  });

  if (isLoading) return <BrandLoader />;
  if (isError || !data) {
    return (
      <div className="wb-card p-6 text-sm text-muted">
        Gagal memuat dashboard: {error instanceof Error ? error.message : "Terjadi kesalahan"}
      </div>
    );
  }

  const canSeeMoney = role === "owner" || role === "finance";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name}`}
        subtitle={`Eugine Media Group · Role: ${role?.toUpperCase()}. ${
          role === "hr"
            ? "People, attendance, leave & approvals workspace (financial data isolated)."
            : "Full ledger visibility across payroll runs, tax rules, and disbursements."
        }`}
        actions={
          canSeeMoney ? (
            <Link
              to="/payroll"
              className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95"
            >
              <span>Run Payroll</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <Link
              to="/people"
              className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95"
            >
              <span>Open Directory</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )
        }
      />

      {/* Asymmetric 4-up KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Active Employees" value={data.kpis.activeEmployees} hint="Across all media units" />
        <StatTile label="Departments" value={data.kpis.departments} hint="Editorial, Video, Eng, Ops" />
        <StatTile label="Pending Leaves" value={data.kpis.pendingLeaves} hint="Awaiting HR review" accent />
        <StatTile label="Open Expense Claims" value={data.kpis.pendingExpenses} hint="Pending approval / payout" />
      </div>

      {canSeeMoney ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionCard
            title="Base Payroll Commitment by Department"
            description="Monthly base salary allocation across Eugine Media Group units"
            className="lg:col-span-7"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.departmentBreakdown} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                  <XAxis dataKey="department" tick={{ fontSize: 11 }} interval={0} angle={-10} textAnchor="end" height={48} />
                  <YAxis tickFormatter={(v) => `${Math.round(Number(v) / 1_000_000)}M`} tick={{ fontSize: 11 }} width={44} />
                  <Tooltip formatter={(value) => formatIDR(Number(value))} />
                  <Bar dataKey="total_net" fill="#074db7" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            title="Latest Payroll Run"
            description={data.payrollSummary ? `Period ${data.payrollSummary.period_month}` : "No payroll run generated yet"}
            className="lg:col-span-5"
          >
            {data.payrollSummary ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <span className="font-mono text-xs text-muted">STATUS</span>
                  <StatusBadge status={data.payrollSummary.status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted">Rule Engine</span>
                  <span className="font-mono text-xs font-semibold text-ink">{data.payrollSummary.rule_mode}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted">Total Gross</span>
                  <Money amount={data.payrollSummary.total_gross} className="text-sm font-medium text-ink" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted">Total Deductions</span>
                  <Money amount={data.payrollSummary.total_deductions} className="text-sm text-muted" />
                </div>
                <div className="flex items-center justify-between border-t border-rule pt-3">
                  <span className="text-sm font-semibold text-ink">Net Take Home</span>
                  <Money amount={data.payrollSummary.total_net} className="text-base font-bold text-accent" />
                </div>
              </div>
            ) : (
              <div className="py-6 text-sm text-muted">
                No payroll run has been generated yet. Go to{" "}
                <Link to="/payroll" className="font-medium text-accent underline">
                  Payroll Sheet
                </Link>{" "}
                to prepare this month&apos;s run.
              </div>
            )}
          </SectionCard>
        </div>
      ) : (
        <SectionCard title="HR Security Boundary" description="Role-based money isolation active">
          <div className="flex items-start gap-3 text-sm text-muted">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            <p>
              As HR, you manage employee profiles, attendance, overtime hours, leave approvals, and initial expense
              reviews. Salary figures, PPh 21 tax slabs, and payslips are strictly restricted to Finance &amp; Owner.
            </p>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
