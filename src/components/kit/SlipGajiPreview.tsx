import {
  formatEmploymentStatus,
  formatIDR,
  formatMonthLabel,
  formatPaymentDate,
  type PayslipPdfInput,
} from "@/lib/format";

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
