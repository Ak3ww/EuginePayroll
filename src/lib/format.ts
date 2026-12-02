import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function formatIDR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0);
}

function formatNumberID(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num) || num === 0) return "-";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(num);
}

export function formatMonthLabel(periodMonth: string): string {
  const [y, m] = periodMonth.split("-");
  if (!y || !m) return periodMonth;
  const date = new Date(Number(y), Number(m) - 1, 1);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(date);
}

export function formatPaymentDate(periodMonth: string, paidAt?: string | null): string {
  if (paidAt) {
    const d = new Date(paidAt);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric" }).format(d);
    }
  }
  const [y, m] = periodMonth.split("-");
  if (y && m) {
    const nextMonth = new Date(Number(y), Number(m), 1);
    return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric" }).format(nextMonth);
  }
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric" }).format(new Date());
}

export function formatEmploymentStatus(empType?: string | null): string {
  const raw = (empType || "").trim();
  if (!raw) return "PKT II";
  switch (raw.toLowerCase()) {
    case "full_time":
      return "PKT II";
    case "contract":
      return "PKWT";
    case "freelance":
      return "Freelance";
    default:
      return raw;
  }
}

export interface ItemizedComponent {
  comp_key?: string;
  label: string;
  amount: number;
}

export interface PayslipPdfInput {
  period_month: string;
  employee_code: string;
  nik?: string | null;
  full_name: string;
  position_title: string;
  department_name?: string;
  employment_type?: string | null;
  bank_name?: string | null;
  bank_account?: string | null;
  bank_holder?: string | null;
  paid_at?: string | null;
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
  breakdown_note?: string | null;
  status: string;
  itemized_allowances?: ItemizedComponent[];
  itemized_deductions?: ItemizedComponent[];
  cashbon_deduction?: number;
  cashbon_remaining?: number;
  cashbon_remaining_months?: number;
}

/**
 * Draws the stylized Eugine Media Group "EG" emblem in vector strokes
 */
function drawEugineLogo(doc: jsPDF, x: number, y: number): void {
  doc.setDrawColor(11, 58, 102);
  doc.setLineWidth(3.2);
  doc.setLineCap("round");
  doc.setLineJoin("round");

  // Outer curved C/E-like loop
  doc.lines(
    [
      [-18, 0, -24, 6, -24, 15],
      [0, 9, 6, 15, 22, 15],
    ],
    x + 28,
    y + 4
  );
  // Inner horizontal bar
  doc.line(x + 6, y + 19, x + 22, y + 19);
  // Accent inner loop (G-like curve)
  doc.setDrawColor(7, 77, 183);
  doc.lines(
    [
      [-14, 0, -18, 5, -18, 11],
      [0, 6, 5, 11, 18, 11],
      [6, 0, 10, -3, 10, -8],
    ],
    x + 32,
    y + 13
  );
  doc.line(x + 22, y + 24, x + 36, y + 24);
}

export function downloadPayslipPdf(p: PayslipPdfInput): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = 595.28;
  const marginX = 36;

  // 1. KOP SURAT — Eugine Media Group
  drawEugineLogo(doc, marginX + 2, 26);

  // Brand title & subtitle
  doc.setTextColor(11, 58, 102);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("EUGINE MEDIA GROUP", marginX + 54, 42);

  doc.setTextColor(90, 104, 122);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("Integrated IT, Network & Hardware Solutions", marginX + 54, 56);

  // Vertical separator before contact block
  doc.setDrawColor(210, 218, 228);
  doc.setLineWidth(0.8);
  doc.line(372, 24, 372, 72);

  // Contact details on the right
  doc.setTextColor(11, 58, 102);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("Office", 384, 31);
  doc.text("Telp", 384, 52);
  doc.text("Email", 384, 67);

  doc.setTextColor(65, 76, 92);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("Puri Nirwana 3 Blok CC No.1", 418, 31);
  doc.text("Karadenan, Cibinong, Kab. Bogor", 418, 41);
  doc.text("0851-6999-0995", 418, 52);
  doc.text("euginemediagroup@gmail.com", 418, 67);

  // Kop Bottom Divider (Navy + Cobalt ribbon accent)
  doc.setFillColor(11, 58, 102);
  doc.rect(marginX, 82, 180, 3, "F");
  doc.setFillColor(7, 77, 183);
  doc.rect(marginX + 184, 82, pageW - marginX * 2 - 184, 1.5, "F");

  // 2. DOCUMENT TITLE BANNER
  doc.setTextColor(11, 58, 102);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.text("SLIP GAJI KARYAWAN", marginX, 110);

  doc.setTextColor(100, 112, 128);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("PAYSLIP / CONFIDENTIAL", pageW - marginX, 110, { align: "right" });

  // 3. EMPLOYEE METADATA 2-COLUMN GRID
  const paymentDateLabel = formatPaymentDate(p.period_month, p.paid_at);
  const periodLabel = formatMonthLabel(p.period_month);

  autoTable(doc, {
    startY: 120,
    margin: { left: marginX, right: marginX },
    body: [
      [
        "Nama Karyawan",
        `: ${p.full_name}`,
        "Periode Gaji",
        `: ${periodLabel}`,
      ],
      [
        "NIK / ID Karyawan",
        `: ${p.employee_code}${p.nik ? ` / ${p.nik}` : ""}`,
        "Tanggal Pembayaran",
        `: ${paymentDateLabel}`,
      ],
      [
        "Jabatan",
        `: ${p.position_title}`,
        "Status Karyawan",
        `: ${formatEmploymentStatus(p.employment_type)}`,
      ],
      [
        "Departemen",
        `: ${p.department_name || "-"}`,
        "Status Slip",
        `: ${p.status.toUpperCase()}`,
      ],
    ],
    theme: "plain",
    styles: { fontSize: 8.5, cellPadding: { top: 3, bottom: 3, left: 2, right: 4 }, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 96, fontStyle: "bold", textColor: [71, 85, 105] },
      1: { cellWidth: 165, fontStyle: "bold" },
      2: { cellWidth: 102, fontStyle: "bold", textColor: [71, 85, 105] },
      3: { cellWidth: 160 },
    },
  });

  const metaEndY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 185;

  // 4. BUILD ITEMIZED EARNINGS (A) & DEDUCTIONS (B) ROWS MATCHING DOC CATEGORIES
  const findAllowance = (key: string) =>
    p.itemized_allowances?.find((x) => x.comp_key === key);
  const findDeduction = (key: string) =>
    p.itemized_deductions?.find((x) => x.comp_key === key);

  const earningsRows: Array<{ label: string; amount: number; unit?: string; customDisplay?: string }> = [
    { label: "Gaji Pokok (Basic Salary)", amount: Number(p.base_salary || 0) },
  ];

  if (p.itemized_allowances && p.itemized_allowances.length > 0) {
    const pos = findAllowance("position");
    const trp = findAllowance("transport");
    const bpjsKesAllow = findAllowance("bpjs_kes_manual");

    earningsRows.push({
      label: "Tunjangan Jabatan",
      amount: Number(pos?.amount || 0),
    });
    earningsRows.push({
      label: "Tunjangan Transportasi",
      amount: Number(trp?.amount || 0),
    });
    earningsRows.push({
      label: p.overtime_hours > 0 ? `Tunjangan Lembur (${p.overtime_hours} jam)` : "Tunjangan Lembur",
      amount: Number(p.overtime_pay || 0),
    });
    earningsRows.push({
      label: "Bonus Kinerja / Insentif",
      amount: Number(p.bonus || 0),
    });
    if (bpjsKesAllow) {
      earningsRows.push({
        label: "BPJS Kesehatan",
        amount: Number(bpjsKesAllow.amount || 0),
      });
    }
    // Any other enabled allowance titles (Meal, Creative, custom titles) with non-zero amount
    for (const item of p.itemized_allowances) {
      if (["position", "transport", "bpjs_kes_manual"].includes(item.comp_key || "")) continue;
      if (Number(item.amount || 0) > 0) {
        earningsRows.push({ label: item.label, amount: Number(item.amount) });
      }
    }
  } else {
    earningsRows.push(
      { label: "Tunjangan Jabatan & Transportasi", amount: Number(p.allowances || 0) },
      {
        label: p.overtime_hours > 0 ? `Tunjangan Lembur (${p.overtime_hours} jam)` : "Tunjangan Lembur",
        amount: Number(p.overtime_pay || 0),
      },
      { label: "Bonus Kinerja / Insentif", amount: Number(p.bonus || 0) }
    );
  }

  if (Number(p.reimbursements || 0) > 0) {
    earningsRows.push({ label: "Reimbursement / Klaim", amount: Number(p.reimbursements || 0) });
  }

  const tabunganMandiri = findDeduction("tabungan_mandiri");
  const sisaBulan = Number(p.cashbon_remaining_months || 0);

  const deductionsRows: Array<{ label: string; amount: number; unit?: string; customDisplay?: string }> = [
    { label: "PPh Pasal 21 (TER Bulanan)", amount: Number(p.pph21_tax || 0) },
    { label: "Potongan Koperasi / Pinjaman", amount: Number(p.cashbon_deduction || 0) },
    { label: "Tabungan Mandiri", amount: Number(tabunganMandiri?.amount || 0) },
    {
      label: "Sisa Bulan Pinjaman",
      amount: 0,
      unit: "",
      customDisplay: sisaBulan > 0 ? `${sisaBulan} Bulan` : "-",
    },
  ];

  // Include statutory or configured BPJS deductions if non-zero
  if (p.itemized_deductions && p.itemized_deductions.length > 0) {
    let addedKes = false;
    let addedTk = false;
    for (const d of p.itemized_deductions) {
      if (d.comp_key === "tabungan_mandiri") continue;
      let amt = Number(d.amount || 0);
      if (d.comp_key === "bpjs_kes_manual") {
        amt += Number(p.bpjs_kes_employee || 0);
        addedKes = true;
      } else if (d.comp_key === "bpjs_tk_manual") {
        amt += Number(p.bpjs_tk_employee || 0);
        addedTk = true;
      }
      if (amt > 0) {
        deductionsRows.push({ label: d.label, amount: amt });
      }
    }
    if (!addedKes && Number(p.bpjs_kes_employee || 0) > 0) {
      deductionsRows.push({ label: "BPJS Kesehatan", amount: Number(p.bpjs_kes_employee) });
    }
    if (!addedTk && Number(p.bpjs_tk_employee || 0) > 0) {
      deductionsRows.push({ label: "BPJS Ketenagakerjaan", amount: Number(p.bpjs_tk_employee) });
    }
  } else {
    if (Number(p.bpjs_kes_employee || 0) > 0) {
      deductionsRows.push({ label: "BPJS Kesehatan", amount: Number(p.bpjs_kes_employee) });
    }
    if (Number(p.bpjs_tk_employee || 0) > 0) {
      deductionsRows.push({ label: "BPJS Ketenagakerjaan", amount: Number(p.bpjs_tk_employee) });
    }
  }

  if (Number(p.unpaid_leave_deduction || 0) > 0) {
    deductionsRows.push({ label: "Potongan Cuti Tidak Dibayar", amount: Number(p.unpaid_leave_deduction) });
  }

  // Any remaining uncategorized other_deductions
  const itemizedDedSum = (p.itemized_deductions ?? []).reduce((acc, x) => acc + Number(x.amount || 0), 0);
  const extraOtherDed = Math.max(0, Number(p.other_deductions || 0) - itemizedDedSum - Number(p.cashbon_deduction || 0));
  if (extraOtherDed > 0) {
    deductionsRows.push({ label: "Potongan Lainnya", amount: extraOtherDed });
  }

  const maxRows = Math.max(earningsRows.length, deductionsRows.length);
  const tableBody: string[][] = [];
  for (let i = 0; i < maxRows; i++) {
    const e = earningsRows[i];
    const d = deductionsRows[i];
    tableBody.push([
      e ? e.label : "",
      e ? (e.unit ?? "Rp") : "",
      e ? (e.customDisplay ?? formatNumberID(e.amount)) : "",
      d ? d.label : "",
      d ? (d.unit ?? "Rp") : "",
      d ? (d.customDisplay ?? formatNumberID(d.amount)) : "",
    ]);
  }

  // Total Earnings (A) vs Total Deductions (B) — balanced so (A - B) === net_salary
  const totalPenerimaanA =
    Number(p.gross_salary || 0) +
    Number(p.unpaid_leave_deduction || 0) +
    Number(p.reimbursements || 0);
  const totalPotonganB =
    Number(p.total_deductions || 0) + Number(p.unpaid_leave_deduction || 0);
  tableBody.push([
    "TOTAL PENERIMAAN (A)",
    "Rp",
    formatNumberID(totalPenerimaanA),
    "TOTAL POTONGAN (B)",
    "Rp",
    formatNumberID(totalPotonganB),
  ]);

  autoTable(doc, {
    startY: metaEndY + 10,
    margin: { left: marginX, right: marginX },
    head: [
      [
        { content: "A. PENERIMAAN (EARNINGS)", colSpan: 3, styles: { halign: "left" } },
        { content: "B. POTONGAN (DEDUCTIONS)", colSpan: 3, styles: { halign: "left" } },
      ],
    ],
    body: tableBody,
    theme: "grid",
    headStyles: {
      fillColor: [11, 58, 102],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 8.5,
      cellPadding: 6,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: { top: 5, bottom: 5, left: 6, right: 6 },
      lineColor: [203, 213, 225],
      lineWidth: 0.6,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 162 },
      1: { cellWidth: 22, halign: "left", textColor: [100, 116, 139] },
      2: { cellWidth: 78, halign: "right" },
      3: { cellWidth: 162 },
      4: { cellWidth: 22, halign: "left", textColor: [100, 116, 139] },
      5: { cellWidth: 77, halign: "right" },
    },
    didParseCell(data) {
      if (data.section === "body" && data.row.index === tableBody.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.textColor = [11, 58, 102];
      }
    },
  });

  const tableEndY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 420;

  // 5. TAKE HOME PAY HIGHLIGHT BAR
  const thpY = tableEndY + 8;
  doc.setFillColor(235, 243, 255);
  doc.setDrawColor(7, 77, 183);
  doc.setLineWidth(1);
  doc.rect(marginX, thpY, pageW - marginX * 2, 30, "FD");

  doc.setTextColor(11, 58, 102);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("GAJI BERSIH DITERIMA / TAKE HOME PAY (A - B)", marginX + 10, thpY + 19);

  doc.setTextColor(7, 77, 183);
  doc.setFontSize(12);
  doc.text(formatIDR(p.net_salary), pageW - marginX - 10, thpY + 19, { align: "right" });

  // 6. TRANSFER INFO & FOUNDER SIGNATURE BLOCK
  const footerY = thpY + 52;

  // Left: Transfer & Cashbon Info
  doc.setTextColor(11, 58, 102);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("INFORMASI TRANSFER & PINJAMAN", marginX, footerY);

  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`• Bank Tujuan      : ${p.bank_name || "-"}`, marginX, footerY + 16);
  doc.text(`• Nomor Rekening   : ${p.bank_account || "-"}`, marginX, footerY + 30);
  doc.text(`• Atas Nama        : ${p.bank_holder || p.full_name}`, marginX, footerY + 44);
  if (Number(p.cashbon_remaining || 0) > 0) {
    doc.text(`• Sisa Cashbon     : ${formatIDR(p.cashbon_remaining)}`, marginX, footerY + 58);
  }

  // Right: Approval & Signature
  const sigCenterX = pageW - marginX - 95;
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Bogor, ${paymentDateLabel}`, sigCenterX, footerY, { align: "center" });
  doc.text("Disetujui oleh,", sigCenterX, footerY + 14, { align: "center" });

  doc.setTextColor(11, 58, 102);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("( Muhammad Ansori S.Kom. )", sigCenterX, footerY + 64, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text("Founder PT. Eugine Media Group", sigCenterX, footerY + 77, { align: "center" });

  // Bottom verification note
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(marginX, 795, pageW - marginX, 795);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.5);
  doc.text(
    `Dokumen ini diterbitkan secara elektronik oleh sistem EuginePayroll · PT Eugine Media Group (${p.rule_mode_used})`,
    marginX,
    809
  );

  doc.save(`SlipGaji_${p.employee_code}_${p.period_month}.pdf`);
}
