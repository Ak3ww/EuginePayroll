import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Clock, Download, Eye, Plus, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useEmployeeAuth } from "@/context/EmployeeAuthContext";
import { downloadPayslipPdf, formatMonthLabel, type PayslipPdfInput } from "@/lib/format";
import { SlipGajiPreviewBody } from "@/modules/payroll/pages/PayrollSheetPage";
import { BrandLoader, EmptyState, Money, PageHeader, SectionCard, StatTile, StatusBadge } from "@/components/kit";

export function PortalHomePage() {
  const { employee } = useEmployeeAuth();
  const payslipsQuery = useQuery({
    queryKey: ["portal", "payslips"],
    queryFn: () => apiFetch<{ payslips: PayslipPdfInput[] }>("/api/portal/payslips"),
  });

  const latest = payslipsQuery.data?.payslips?.[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hello, ${employee?.full_name}`}
        subtitle={`${employee?.employee_code} · ${employee?.position_title} · ${employee?.department_name ?? ""}`}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label="PTKP Status" value={employee?.ptkp_status ?? "TK/0"} hint="Tax filing status" />
        <StatTile
          label="Latest Take Home"
          value={latest ? ((<Money amount={latest.net_salary} />) as unknown as string) : "—"}
          hint={latest ? formatMonthLabel(latest.period_month) : "No finalized payslip yet"}
          accent
        />
        <StatTile label="Bank Account" value={employee?.bank_name ?? "—"} hint={employee?.bank_account ?? "Not set"} />
      </div>
    </div>
  );
}

export function PortalPayslipsPage() {
  const { employee } = useEmployeeAuth();
  const [preview, setPreview] = useState<PayslipPdfInput | null>(null);
  const query = useQuery({
    queryKey: ["portal", "payslips"],
    queryFn: () => apiFetch<{ payslips: PayslipPdfInput[] }>("/api/portal/payslips"),
  });

  if (query.isLoading) return <BrandLoader />;
  const list = query.data?.payslips ?? [];

  const hydrate = (p: PayslipPdfInput): PayslipPdfInput => ({
    ...p,
    employee_code: p.employee_code || employee?.employee_code || "",
    nik: p.nik || employee?.nik,
    full_name: p.full_name || employee?.full_name || "",
    position_title: p.position_title || employee?.position_title || "",
    department_name: p.department_name || employee?.department_name || undefined,
    bank_name: p.bank_name || employee?.bank_name,
    bank_account: p.bank_account || employee?.bank_account,
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Slip Gaji Saya" subtitle="Lihat rincian penerimaan & potongan atau unduh Slip Gaji PDF." />
      <SectionCard>
        {list.length === 0 ? (
          <EmptyState
            title="Belum ada slip gaji yang difinalisasi"
            description="Setelah Finance memfinalisasi payroll periode berjalan, slip gaji Anda akan muncul di sini."
          />
        ) : (
          <div className="divide-y divide-rule">
            {list.map((p) => {
              const full = hydrate(p);
              return (
                <div key={p.period_month} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <p className="font-display text-base font-semibold text-ink">{formatMonthLabel(p.period_month)}</p>
                    <p className="font-mono text-xs text-muted">
                      Penerimaan: <Money amount={p.gross_salary + p.reimbursements} /> · Potongan:{" "}
                      <Money amount={p.total_deductions} />
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="text-right">
                      <Money amount={p.net_salary} className="text-base font-bold text-accent" />
                      <div>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreview(full)}
                      className="inline-flex h-[44px] items-center gap-1.5 rounded border border-rule px-3 font-mono text-xs text-ink hover:border-accent hover:text-accent"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Lihat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPayslipPdf(full)}
                      className="inline-flex h-[44px] items-center gap-1.5 rounded border border-rule px-3 font-mono text-xs text-ink hover:border-accent hover:text-accent"
                    >
                      <Download className="h-4 w-4" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {preview && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card max-h-[92vh] w-full max-w-3xl overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">Slip Gaji — {formatMonthLabel(preview.period_month)}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPayslipPdf(preview)}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-accent px-3 font-mono text-xs font-medium text-accent-ink"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </button>
                <button type="button" onClick={() => setPreview(null)} className="rounded p-1.5 text-muted hover:bg-paper-3">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <SlipGajiPreviewBody p={preview} />
          </div>
        </div>
      )}
    </div>
  );
}

export function PortalAttendancePage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["portal", "attendance"],
    queryFn: () =>
      apiFetch<{
        attendance: Array<{ id: string; work_date: string; clock_in: string; clock_out: string | null; status: string; overtime_hours: number }>;
      }>("/api/portal/attendance"),
  });

  const clockMut = useMutation({
    mutationFn: () => apiFetch<{ action: string; time: string }>("/api/portal/attendance/clock", { method: "POST" }),
    onSuccess: (d) => {
      toast.success(`${d.action === "clock_in" ? "Clocked in" : "Clocked out"} at ${d.time}`);
      void qc.invalidateQueries({ queryKey: ["portal", "attendance"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (query.isLoading) return <BrandLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance"
        subtitle="Daily clock-in/out and approved overtime hours."
        actions={
          <button
            type="button"
            onClick={() => clockMut.mutate()}
            className="inline-flex h-[44px] items-center gap-2 rounded bg-accent px-4 text-sm font-medium text-accent-ink"
          >
            <Clock className="h-4 w-4" />
            <span>Clock In / Out Today</span>
          </button>
        }
      />
      <SectionCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                <th className="pb-2 pr-4">Date</th>
                <th className="pb-2 pr-4">Clock In</th>
                <th className="pb-2 pr-4">Clock Out</th>
                <th className="pb-2 pr-4">Overtime</th>
                <th className="pb-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {(query.data?.attendance ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{a.work_date}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs">{a.clock_in}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs">{a.clock_out ?? "—"}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs">{a.overtime_hours}h</td>
                  <td className="py-2.5">
                    <StatusBadge status={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

export function PortalLeavePage() {
  const qc = useQueryClient();
  const [leaveType, setLeaveType] = useState("annual");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [daysCount, setDaysCount] = useState(1);
  const [reason, setReason] = useState("");

  const query = useQuery({
    queryKey: ["portal", "leave"],
    queryFn: () =>
      apiFetch<{ leaves: Array<{ id: string; leave_type: string; start_date: string; end_date: string; days_count: number; status: string }> }>(
        "/api/portal/leave"
      ),
  });

  const submitMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/portal/leave", {
        method: "POST",
        body: JSON.stringify({ leaveType, startDate, endDate, daysCount: Number(daysCount), reason }),
      }),
    onSuccess: () => {
      toast.success("Leave request submitted");
      setReason("");
      void qc.invalidateQueries({ queryKey: ["portal", "leave"] });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="My Leave Requests" subtitle="Submit annual, sick, or unpaid leave." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionCard title="Request Leave" className="lg:col-span-5">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              submitMut.mutate();
            }}
            className="space-y-3"
          >
            <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className="wb-input w-full text-sm">
              <option value="annual">Annual Leave (Paid)</option>
              <option value="sick">Sick Leave (Paid)</option>
              <option value="unpaid">Unpaid Leave</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="wb-input text-sm" />
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="wb-input text-sm" />
            </div>
            <input
              type="number"
              min={1}
              value={daysCount}
              onChange={(e) => setDaysCount(Number(e.target.value))}
              className="wb-input w-full text-sm"
              placeholder="Days"
            />
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason…"
              className="wb-input w-full text-sm"
            />
            <button type="submit" className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded bg-accent text-sm font-medium text-accent-ink">
              <Plus className="h-4 w-4" />
              <span>Submit Leave</span>
            </button>
          </form>
        </SectionCard>

        <SectionCard title="History" className="lg:col-span-7">
          <div className="divide-y divide-rule">
            {(query.data?.leaves ?? []).map((l) => (
              <div key={l.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <span className="font-mono text-xs uppercase text-ink">{l.leave_type}</span>
                  <p className="font-mono text-xs text-muted">
                    {l.start_date} → {l.end_date} ({l.days_count}d)
                  </p>
                </div>
                <StatusBadge status={l.status} />
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

export function PortalExpensesPage() {
  const qc = useQueryClient();
  const [category, setCategory] = useState("Production");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState(0);
  const [claimDate, setClaimDate] = useState(new Date().toISOString().slice(0, 10));

  const query = useQuery({
    queryKey: ["portal", "expenses"],
    queryFn: () =>
      apiFetch<{ expenses: Array<{ id: string; category: string; title: string; amount: number; claim_date: string; status: string }> }>(
        "/api/portal/expenses"
      ),
  });

  const submitMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/portal/expenses", {
        method: "POST",
        body: JSON.stringify({ category, title, amount: Number(amount), claimDate }),
      }),
    onSuccess: () => {
      toast.success("Expense claim submitted");
      setTitle("");
      setAmount(0);
      void qc.invalidateQueries({ queryKey: ["portal", "expenses"] });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="My Expense Claims" subtitle="Submit production, transport, or operational reimbursements." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionCard title="New Claim" className="lg:col-span-5">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              submitMut.mutate();
            }}
            className="space-y-3"
          >
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="wb-input w-full text-sm">
              <option value="Production">Production &amp; Shoot</option>
              <option value="Transport">Client Transport</option>
              <option value="Software">Software &amp; Tools</option>
            </select>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Description" className="wb-input w-full text-sm" />
            <input required type="number" min={1000} value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} placeholder="Amount (IDR)" className="wb-input w-full font-mono text-sm" />
            <input required type="date" value={claimDate} onChange={(e) => setClaimDate(e.target.value)} className="wb-input w-full font-mono text-sm" />
            <button type="submit" className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded bg-accent text-sm font-medium text-accent-ink">
              <Plus className="h-4 w-4" />
              <span>Submit Claim</span>
            </button>
          </form>
        </SectionCard>

        <SectionCard title="My Claims" className="lg:col-span-7">
          <div className="divide-y divide-rule">
            {(query.data?.expenses ?? []).map((ex) => (
              <div key={ex.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-ink">{ex.title}</p>
                  <p className="font-mono text-xs text-muted">
                    {ex.claim_date} · {ex.category}
                  </p>
                </div>
                <div className="text-right">
                  <Money amount={ex.amount} className="font-semibold text-ink" />
                  <div>
                    <StatusBadge status={ex.status} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

export function PortalCashbonPage() {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(500_000);
  const [installments, setInstallments] = useState(1);
  const [reason, setReason] = useState("");

  const query = useQuery({
    queryKey: ["portal", "cashbons"],
    queryFn: () =>
      apiFetch<{
        cashbons: Array<{
          id: string;
          amount: number;
          remaining_amount: number;
          installments: number;
          monthly_deduction: number;
          reason: string;
          status: string;
          created_at: string;
        }>;
      }>("/api/portal/cashbons"),
  });

  const submitMut = useMutation({
    mutationFn: () =>
      apiFetch("/api/portal/cashbons", {
        method: "POST",
        body: JSON.stringify({ amount: Number(amount), installments: Number(installments), reason }),
      }),
    onSuccess: () => {
      toast.success("Cashbon request submitted for HR & Finance review");
      setReason("");
      void qc.invalidateQueries({ queryKey: ["portal", "cashbons"] });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="My Cashbon (Salary Advance)" subtitle="Request a salary advance; active installments auto-deduct from monthly payroll." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionCard title="Request Cashbon" className="lg:col-span-5">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              submitMut.mutate();
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-medium text-ink">
              Amount (IDR)
              <input
                required
                type="number"
                min={50000}
                value={amount || ""}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="wb-input mt-1 w-full font-mono text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-ink">
              Installment Plan (Months)
              <select
                value={installments}
                onChange={(e) => setInstallments(Number(e.target.value))}
                className="wb-input mt-1 w-full text-sm"
              >
                <option value={1}>1x (Full next payroll)</option>
                <option value={2}>2x Monthly</option>
                <option value={3}>3x Monthly</option>
                <option value={6}>6x Monthly</option>
              </select>
            </label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for cashbon…"
              className="wb-input w-full text-sm"
            />
            <button type="submit" disabled={submitMut.isPending} className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded bg-accent text-sm font-medium text-accent-ink">
              <Plus className="h-4 w-4" />
              <span>Submit Cashbon</span>
            </button>
          </form>
        </SectionCard>

        <SectionCard title="Cashbon History" className="lg:col-span-7">
          <div className="divide-y divide-rule">
            {(query.data?.cashbons ?? []).map((cb) => (
              <div key={cb.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-ink">{cb.reason}</p>
                  <p className="font-mono text-xs text-muted">
                    Cut: <Money amount={cb.monthly_deduction} />/mo ({cb.installments}x) · Rem: <Money amount={cb.remaining_amount} />
                  </p>
                </div>
                <div className="text-right">
                  <Money amount={cb.amount} className="font-semibold text-ink" />
                  <div>
                    <StatusBadge status={cb.status} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
