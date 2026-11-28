import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Download, FileSpreadsheet, Play } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { downloadPayslipPdf, formatMonthLabel } from "@/lib/format";
import { BrandLoader, EmptyState, Money, MonthPicker, PageHeader, SectionCard, StatTile, StatusBadge } from "@/components/kit";

interface PayrollRun {
  id: string;
  period_month: string;
  status: string;
  rule_mode: string;
  total_gross: number;
  total_deductions: number;
  total_net: number;
  employee_count: number;
}

interface PayslipRow {
  id: string;
  payroll_run_id: string;
  employee_code: string;
  full_name: string;
  position_title: string;
  department_name: string;
  bank_name: string | null;
  bank_account: string | null;
  period_month: string;
  base_salary: number;
  allowances: number;
  overtime_hours: number;
  overtime_pay: number;
  bonus: number;
  reimbursements: number;
  unpaid_leave_deduction: number;
  gross_salary: number;
  pph21_tax: number;
  bpjs_kes_employee: number;
  bpjs_tk_employee: number;
  other_deductions: number;
  total_deductions: number;
  net_salary: number;
  rule_mode_used: string;
  breakdown_note: string | null;
  status: string;
}

export default function PayrollSheetPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const runsQuery = useQuery({
    queryKey: ["payroll", "runs"],
    queryFn: () => apiFetch<{ runs: PayrollRun[] }>("/api/payroll/runs"),
  });

  const payslipsQuery = useQuery({
    queryKey: ["payroll", "payslips", month],
    queryFn: () => apiFetch<{ payslips: PayslipRow[] }>(`/api/payroll/runs/${month}/payslips`),
  });

  const generateMut = useMutation({
    mutationFn: () => apiFetch("/api/payroll/runs/generate", { method: "POST", body: JSON.stringify({ periodMonth: month }) }),
    onSuccess: () => {
      toast.success(`Payroll calculated for ${formatMonthLabel(month)}`);
      void qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "finalized" | "paid" }) =>
      apiFetch(`/api/payroll/runs/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }),
    onSuccess: (_d, vars) => {
      toast.success(`Payroll run marked as ${vars.status}`);
      void qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (runsQuery.isLoading || payslipsQuery.isLoading) return <BrandLoader />;

  const currentRun = (runsQuery.data?.runs ?? []).find((r) => r.period_month === month);
  const payslips = payslipsQuery.data?.payslips ?? [];

  const exportCsv = () => {
    const header = "Code,Name,Gross,PPh21,BPJS_Kes,BPJS_TK,Total_Deductions,Net_Salary\n";
    const rows = payslips
      .map(
        (p) =>
          `${p.employee_code},"${p.full_name}",${p.gross_salary},${p.pph21_tax},${p.bpjs_kes_employee},${p.bpjs_tk_employee},${p.total_deductions},${p.net_salary}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `EugineMedia_Payroll_${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll Sheet"
        subtitle={`Prepare, verify, finalize, and disburse salaries for ${formatMonthLabel(month)}.`}
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            {(!currentRun || currentRun.status === "draft") && (
              <button
                type="button"
                onClick={() => generateMut.mutate()}
                disabled={generateMut.isPending}
                className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-95"
              >
                <Play className="h-4 w-4" />
                <span>{currentRun ? "Recalculate Draft" : "Generate Payroll"}</span>
              </button>
            )}
            {currentRun?.status === "draft" && (
              <button
                type="button"
                onClick={() => statusMut.mutate({ id: currentRun.id, status: "finalized" })}
                className="inline-flex h-[44px] items-center gap-2 rounded border border-accent px-4 text-sm font-medium text-accent hover:bg-accent-soft"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Finalize</span>
              </button>
            )}
            {currentRun?.status === "finalized" && (
              <button
                type="button"
                onClick={() => statusMut.mutate({ id: currentRun.id, status: "paid" })}
                className="inline-flex h-[44px] items-center gap-2 rounded bg-[var(--color-ok)] px-4 text-sm font-medium text-white"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Mark Paid</span>
              </button>
            )}
          </>
        }
      />

      {currentRun && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Run Status" value={currentRun.status.toUpperCase()} hint={`Mode: ${currentRun.rule_mode}`} />
          <StatTile label="Total Gross" value={<Money amount={currentRun.total_gross} /> as unknown as string} />
          <StatTile label="Total Deductions" value={<Money amount={currentRun.total_deductions} /> as unknown as string} />
          <StatTile label="Net Take Home" value={<Money amount={currentRun.total_net} /> as unknown as string} accent />
        </div>
      )}

      <SectionCard
        title={`Payslips — ${formatMonthLabel(month)}`}
        description="Calculated with active Tax & BPJS Rule Engine"
        actions={
          payslips.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded border border-rule px-3 font-mono text-xs text-ink hover:bg-paper-3"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          )
        }
      >
        {payslips.length === 0 ? (
          <EmptyState
            title="No payslips for this period"
            description="Click 'Generate Payroll' above to compute salaries, overtime, BPJS, and PPh 21 for all active employees."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                  <th className="pb-3 pr-4">Employee</th>
                  <th className="pb-3 pr-4 text-right">Base + Allow</th>
                  <th className="pb-3 pr-4 text-right">Overtime</th>
                  <th className="pb-3 pr-4 text-right">PPh 21</th>
                  <th className="pb-3 pr-4 text-right">BPJS (Emp)</th>
                  <th className="pb-3 pr-4 text-right">Net Pay</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {payslips.map((p) => (
                  <tr key={p.id} className="hover:bg-paper-3/60">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-ink">{p.full_name}</div>
                      <div className="font-mono text-xs text-muted">
                        {p.employee_code} · {p.department_name}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right">
                      <Money amount={p.base_salary + p.allowances} />
                    </td>
                    <td className="py-3 pr-4 text-right">
                      <Money amount={p.overtime_pay} />
                    </td>
                    <td className="py-3 pr-4 text-right text-muted">
                      <Money amount={p.pph21_tax} />
                    </td>
                    <td className="py-3 pr-4 text-right text-muted">
                      <Money amount={p.bpjs_kes_employee + p.bpjs_tk_employee} />
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold text-accent">
                      <Money amount={p.net_salary} />
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => downloadPayslipPdf(p)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-rule px-2.5 font-mono text-xs text-ink hover:border-accent hover:text-accent"
                        title="Download PDF Payslip"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
