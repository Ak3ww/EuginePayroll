import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Download, Eye, FileSpreadsheet, Play, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  downloadPayslipPdf,
  formatMonthLabel,
  type PayslipPdfInput,
} from "@/lib/format";
import { BrandLoader, EmptyState, Money, MonthPicker, PageHeader, SectionCard, StatTile, StatusBadge } from "@/components/kit";
import { SlipGajiPreviewBody } from "@/components/kit/SlipGajiPreview";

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

type PayslipRow = PayslipPdfInput & {
  id: string;
  payroll_run_id: string;
};

export default function PayrollSheetPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [previewSlip, setPreviewSlip] = useState<PayslipRow | null>(null);
  const [editBonus, setEditBonus] = useState(0);

  const runsQuery = useQuery({
    queryKey: ["payroll", "runs"],
    queryFn: () => apiFetch<{ runs: PayrollRun[] }>("/api/payroll/runs"),
  });

  const payslipsQuery = useQuery({
    queryKey: ["payroll", "payslips", month],
    queryFn: () => apiFetch<{ payslips: PayslipRow[] }>(`/api/payroll/runs/${month}/payslips`),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });

  const generateMut = useMutation({
    mutationFn: () => apiFetch("/api/payroll/runs/generate", { method: "POST", body: JSON.stringify({ periodMonth: month }) }),
    onSuccess: () => {
      toast.success(`Payroll dihitung untuk ${formatMonthLabel(month)}`);
      void qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "finalized" | "paid" }) =>
      apiFetch(`/api/payroll/runs/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }),
    onSuccess: (_d, vars) => {
      toast.success(`Payroll run ditandai ${vars.status}`);
      void qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const updateBonusMut = useMutation({
    mutationFn: () =>
      apiFetch(`/api/payroll/payslips/${previewSlip!.id}`, {
        method: "PATCH",
        body: JSON.stringify({ bonus: Number(editBonus) }),
      }),
    onSuccess: () => {
      toast.success("Bonus Kinerja / Insentif diperbarui");
      setPreviewSlip(null);
      void qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (runsQuery.isLoading || payslipsQuery.isLoading) return <BrandLoader />;

  const currentRun = (runsQuery.data?.runs ?? []).find((r) => r.period_month === month);
  const payslips = payslipsQuery.data?.payslips ?? [];

  const exportCsv = () => {
    const header = "ID,Nama,Departemen,Gaji_Pokok,Tunjangan,Lembur,Bonus,Total_Penerimaan_A,PPh21,Cashbon,Total_Potongan_B,Take_Home_Pay\n";
    const rows = payslips
      .map((p) => {
        const totalA = p.gross_salary + p.unpaid_leave_deduction + p.reimbursements;
        const totalB = p.total_deductions + p.unpaid_leave_deduction;
        return `${p.employee_code},"${p.full_name}","${p.department_name || ""}",${p.base_salary},${p.allowances},${p.overtime_pay},${p.bonus},${totalA},${p.pph21_tax},${p.cashbon_deduction ?? 0},${totalB},${p.net_salary}`;
      })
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
        title="Payroll Sheet — Slip Gaji"
        subtitle={`Siapkan, tinjau rincian A (Penerimaan) & B (Potongan), finalisasi, dan terbitkan Slip Gaji PDF untuk ${formatMonthLabel(month)}.`}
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
                <span>{currentRun ? "Hitung Ulang Draft" : "Generate Payroll"}</span>
              </button>
            )}
            {currentRun?.status === "draft" && (
              <button
                type="button"
                onClick={() => statusMut.mutate({ id: currentRun.id, status: "finalized" })}
                className="inline-flex h-[44px] items-center gap-2 rounded border border-accent px-4 text-sm font-medium text-accent hover:bg-accent-soft"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Finalisasi</span>
              </button>
            )}
            {currentRun?.status === "finalized" && (
              <button
                type="button"
                onClick={() => statusMut.mutate({ id: currentRun.id, status: "paid" })}
                className="inline-flex h-[44px] items-center gap-2 rounded bg-[var(--color-ok)] px-4 text-sm font-medium text-white"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Tandai Dibayar (Paid)</span>
              </button>
            )}
          </>
        }
      />

      {currentRun && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="Status Run" value={currentRun.status.toUpperCase()} hint={`Engine: ${currentRun.rule_mode}`} />
          <StatTile label="Total Penerimaan (A)" value={<Money amount={currentRun.total_gross} /> as unknown as string} />
          <StatTile label="Total Potongan (B)" value={<Money amount={currentRun.total_deductions} /> as unknown as string} />
          <StatTile label="Take Home Pay (A - B)" value={<Money amount={currentRun.total_net} /> as unknown as string} accent />
        </div>
      )}

      <SectionCard
        title={`Daftar Slip Gaji — ${formatMonthLabel(month)}`}
        description="Klik 'Slip' untuk pratinjau format Kop Surat & edit Bonus Kinerja, atau 'PDF' untuk langsung mengunduh."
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
            title="Belum ada slip gaji untuk periode ini"
            description="Klik 'Generate Payroll' di atas untuk menghitung Gaji Pokok, Tunjangan, Lembur, Bonus, PPh 21, dan Potongan Pinjaman/Tabungan."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-rule font-mono text-xs uppercase text-muted">
                  <th className="pb-3 pr-4">Karyawan</th>
                  <th className="pb-3 pr-4 text-right">Gaji Pokok + Tunj.</th>
                  <th className="pb-3 pr-4 text-right">Lembur &amp; Bonus</th>
                  <th className="pb-3 pr-4 text-right">Penerimaan (A)</th>
                  <th className="pb-3 pr-4 text-right">Potongan (B)</th>
                  <th className="pb-3 pr-4 text-right">Take Home Pay</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3">Slip Gaji</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {payslips.map((p) => {
                  const totalA = p.gross_salary + p.unpaid_leave_deduction + p.reimbursements;
                  const totalB = p.total_deductions + p.unpaid_leave_deduction;
                  return (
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
                        <Money amount={p.overtime_pay + p.bonus} />
                      </td>
                      <td className="py-3 pr-4 text-right font-medium text-ink">
                        <Money amount={totalA} />
                      </td>
                      <td className="py-3 pr-4 text-right text-muted">
                        <Money amount={totalB} />
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-accent">
                        <Money amount={p.net_salary} />
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewSlip(p);
                              setEditBonus(Number(p.bonus || 0));
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded border border-rule px-2.5 font-mono text-xs text-ink hover:border-accent hover:text-accent"
                            title="Lihat Slip Gaji & Edit Bonus"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Slip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadPayslipPdf(p)}
                            className="inline-flex h-8 items-center gap-1 rounded border border-rule px-2.5 font-mono text-xs text-ink hover:border-accent hover:text-accent"
                            title="Unduh Slip Gaji PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {previewSlip && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]">
          <div className="wb-card max-h-[92vh] w-full max-w-3xl overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
              <h2 className="font-display text-lg font-bold text-ink">
                Pratinjau Slip Gaji — {previewSlip.full_name}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPayslipPdf(previewSlip)}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-accent px-3 font-mono text-xs font-medium text-accent-ink"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </button>
                <button type="button" onClick={() => setPreviewSlip(null)} className="rounded p-1.5 text-muted hover:bg-paper-3">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <SlipGajiPreviewBody p={previewSlip} />

            {previewSlip.status === "draft" && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  updateBonusMut.mutate();
                }}
                className="mt-5 flex flex-wrap items-end gap-3 border-t border-rule pt-4"
              >
                <label className="block text-xs font-medium text-ink">
                  Bonus Kinerja / Insentif (IDR)
                  <input
                    type="number"
                    min={0}
                    value={editBonus}
                    onChange={(e) => setEditBonus(Number(e.target.value))}
                    className="wb-input mt-1 w-56 font-mono text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={updateBonusMut.isPending}
                  className="h-[44px] rounded border border-accent px-4 text-sm font-medium text-accent hover:bg-accent-soft"
                >
                  Simpan Bonus &amp; Hitung Ulang
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
