import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Download, Eye, FileSpreadsheet, Play, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  downloadPayslipPdf,
  formatEmploymentStatus,
  formatIDR,
  formatMonthLabel,
  formatPaymentDate,
  type PayslipPdfInput,
} from "@/lib/format";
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

type PayslipRow = PayslipPdfInput & {
  id: string;
  payroll_run_id: string;
};

export function SlipGajiPreviewBody({ p }: { p: PayslipPdfInput }) {
  const findAllow = (k: string) => p.itemized_allowances?.find((x) => x.comp_key === k);
  const findDed = (k: string) => p.itemized_deductions?.find((x) => x.comp_key === k);

  const earnings: Array<{ label: string; amount: number }> = [
    { label: "Gaji Pokok (Basic Salary)", amount: Number(p.base_salary || 0) },
    { label: "Tunjangan Jabatan", amount: Number(findAllow("position")?.amount || 0) },
    { label: "Tunjangan Transportasi", amount: Number(findAllow("transport")?.amount || 0) },
    {
      label: p.overtime_hours > 0 ? `Tunjangan Lembur (${p.overtime_hours} jam)` : "Tunjangan Lembur",
      amount: Number(p.overtime_pay || 0),
    },
    { label: "Bonus Kinerja / Insentif", amount: Number(p.bonus || 0) },
    ...(findAllow("bpjs_kes_manual")
      ? [{ label: "BPJS Kesehatan", amount: Number(findAllow("bpjs_kes_manual")?.amount || 0) }]
      : []),
    ...(p.itemized_allowances ?? [])
      .filter((i) => !["position", "transport", "bpjs_kes_manual"].includes(i.comp_key || "") && Number(i.amount) > 0)
      .map((i) => ({ label: i.label, amount: Number(i.amount) })),
    ...(Number(p.reimbursements || 0) > 0
      ? [{ label: "Reimbursement / Klaim", amount: Number(p.reimbursements) }]
      : []),
  ];

  const sisaBulan = Number(p.cashbon_remaining_months || 0);
  const deductions: Array<{ label: string; amount?: number; text?: string }> = [
    { label: "PPh Pasal 21 (TER Bulanan)", amount: Number(p.pph21_tax || 0) },
    { label: "Potongan Koperasi / Pinjaman", amount: Number(p.cashbon_deduction || 0) },
    { label: "Tabungan Mandiri", amount: Number(findDed("tabungan_mandiri")?.amount || 0) },
    { label: "Sisa Bulan Pinjaman", text: sisaBulan > 0 ? `${sisaBulan} Bulan` : "-" },
    ...(Number(p.bpjs_kes_employee || 0) > 0
      ? [{ label: "BPJS Kesehatan (Potongan)", amount: Number(p.bpjs_kes_employee) }]
      : []),
    ...(Number(p.bpjs_tk_employee || 0) > 0
      ? [{ label: "BPJS Ketenagakerjaan", amount: Number(p.bpjs_tk_employee) }]
      : []),
    ...(Number(p.unpaid_leave_deduction || 0) > 0
      ? [{ label: "Potongan Cuti Tidak Dibayar", amount: Number(p.unpaid_leave_deduction) }]
      : []),
  ];

  const totalA =
    Number(p.gross_salary || 0) + Number(p.unpaid_leave_deduction || 0) + Number(p.reimbursements || 0);
  const totalB = Number(p.total_deductions || 0) + Number(p.unpaid_leave_deduction || 0);
  const payDate = formatPaymentDate(p.period_month, p.paid_at);

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* Kop Surat */}
      <div className="flex flex-col justify-between gap-3 border-b-2 border-[#0b3a66] pb-3 sm:flex-row sm:items-center">
        <div>
          <p className="font-display text-base font-bold tracking-tight text-[#0b3a66]">PT EUGINE MEDIA GROUP</p>
          <p className="text-[11px] text-muted">Integrated IT, Network &amp; Hardware Solutions</p>
        </div>
        <div className="text-[11px] text-muted sm:text-right">
          <p>Puri Nirwana 3 Blok CC No.1, Karadenan, Cibinong, Kab. Bogor</p>
          <p>Telp: 0851-6999-0995 · Email: euginemediagroup@gmail.com</p>
        </div>
      </div>

      {/* Metadata */}
      <div className="grid grid-cols-1 gap-2 rounded border border-rule bg-paper p-3 text-xs sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-muted">Nama Karyawan</span>
            <span className="font-semibold text-ink">{p.full_name}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">NIK / ID Karyawan</span>
            <span className="font-mono text-ink">
              {p.employee_code}
              {p.nik ? ` / ${p.nik}` : ""}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">Jabatan</span>
            <span className="text-ink">{p.position_title}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">Departemen</span>
            <span className="text-ink">{p.department_name || "—"}</span>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-muted">Periode Gaji</span>
            <span className="font-semibold text-ink">{formatMonthLabel(p.period_month)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">Tanggal Pembayaran</span>
            <span className="text-ink">{payDate}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">Status Karyawan</span>
            <span className="font-mono text-ink">{formatEmploymentStatus(p.employment_type)}</span>
          </div>
        </div>
      </div>

      {/* Side-by-side A & B */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="overflow-hidden rounded border border-rule">
          <div className="bg-[#0b3a66] px-3 py-2 font-mono text-xs font-bold text-white">
            A. PENERIMAAN (EARNINGS)
          </div>
          <div className="divide-y divide-rule bg-paper-2">
            {earnings.map((item) => (
              <div key={item.label} className="flex items-center justify-between px-3 py-2 text-xs">
                <span className="text-ink">{item.label}</span>
                <span className="font-mono tabular-nums text-ink">
                  {item.amount > 0 ? formatIDR(item.amount) : "Rp -"}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between bg-paper-3 px-3 py-2 text-xs font-bold text-[#0b3a66]">
              <span>TOTAL PENERIMAAN (A)</span>
              <span className="font-mono tabular-nums">{formatIDR(totalA)}</span>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded border border-rule">
          <div className="bg-[#0b3a66] px-3 py-2 font-mono text-xs font-bold text-white">
            B. POTONGAN (DEDUCTIONS)
          </div>
          <div className="divide-y divide-rule bg-paper-2">
            {deductions.map((item) => (
              <div key={item.label} className="flex items-center justify-between px-3 py-2 text-xs">
                <span className="text-ink">{item.label}</span>
                <span className="font-mono tabular-nums text-ink">
                  {item.text !== undefined
                    ? item.text
                    : item.amount && item.amount > 0
                    ? formatIDR(item.amount)
                    : "Rp -"}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between bg-paper-3 px-3 py-2 text-xs font-bold text-[#0b3a66]">
              <span>TOTAL POTONGAN (B)</span>
              <span className="font-mono tabular-nums">{formatIDR(totalB)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Take Home Pay */}
      <div className="flex items-center justify-between rounded border border-accent bg-accent-soft px-4 py-3">
        <span className="font-display text-xs font-bold text-[#0b3a66] sm:text-sm">
          GAJI BERSIH DITERIMA / TAKE HOME PAY (A - B)
        </span>
        <span className="font-mono text-base font-bold text-accent">{formatIDR(p.net_salary)}</span>
      </div>

      {/* Transfer & Signature */}
      <div className="grid grid-cols-1 gap-3 border-t border-rule pt-3 text-xs sm:grid-cols-2">
        <div className="space-y-0.5 text-muted">
          <p className="font-bold text-ink">INFORMASI TRANSFER &amp; PINJAMAN</p>
          <p>• Bank Tujuan: {p.bank_name || "-"}</p>
          <p>• Nomor Rekening: {p.bank_account || "-"}</p>
          <p>• Atas Nama: {p.bank_holder || p.full_name}</p>
        </div>
        <div className="text-muted sm:text-right">
          <p>Bogor, {payDate}</p>
          <p>Disetujui oleh,</p>
          <p className="mt-6 font-bold text-[#0b3a66]">( Muhammad Ansori S.Kom. )</p>
          <p className="text-[11px]">Founder PT. Eugine Media Group</p>
        </div>
      </div>
    </div>
  );
}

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
