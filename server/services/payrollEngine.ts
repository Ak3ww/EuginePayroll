export type PayrollRuleMode = "ID_STANDARD" | "CUSTOM";
export type PtkpStatus = "TK/0" | "TK/1" | "TK/2" | "TK/3" | "K/0" | "K/1" | "K/2" | "K/3";

export interface CustomTaxBracket {
  upToMonthly: number | null; // null = infinity
  ratePercent: number;
}

export interface PayrollRuleConfig {
  mode: PayrollRuleMode;
  currency: string;
  // Indonesia Standard toggles & caps
  enablePph21: boolean;
  enableBpjsKesehatan: boolean;
  enableBpjsTk: boolean;
  bpjsKesCap: number; // Default IDR 12,000,000
  bpjsJpCap: number; // Default IDR 10,042,300
  overtimeDivisor: number; // Depnaker: 173
  // Custom mode configuration
  customTaxMethod: "FLAT" | "BRACKETS";
  customFlatTaxPercent: number;
  customTaxBrackets: CustomTaxBracket[];
  customEmployeeBpjsPercent: number;
  customEmployerBpjsPercent: number;
  customOvertimeMultiplier: number;
  customFixedDeduction: number;
  customFixedAllowance: number;
}

export const DEFAULT_PAYROLL_RULES: PayrollRuleConfig = {
  mode: "ID_STANDARD",
  currency: "IDR",
  enablePph21: true,
  enableBpjsKesehatan: true,
  enableBpjsTk: true,
  bpjsKesCap: 12_000_000,
  bpjsJpCap: 10_042_300,
  overtimeDivisor: 173,
  customTaxMethod: "BRACKETS",
  customFlatTaxPercent: 5,
  customTaxBrackets: [
    { upToMonthly: 5_000_000, ratePercent: 0 },
    { upToMonthly: 15_000_000, ratePercent: 5 },
    { upToMonthly: 35_000_000, ratePercent: 12 },
    { upToMonthly: null, ratePercent: 20 },
  ],
  customEmployeeBpjsPercent: 3,
  customEmployerBpjsPercent: 6,
  customOvertimeMultiplier: 1.5,
  customFixedDeduction: 0,
  customFixedAllowance: 0,
};

export interface EmployeePayInput {
  baseSalary: number;
  allowances: number;
  bonus: number;
  overtimeHours: number;
  unpaidLeaveDays: number;
  workingDaysInMonth: number;
  reimbursements: number;
  otherDeductions: number;
  ptkpStatus: PtkpStatus;
  hasNpwp: boolean;
}

export interface PayslipCalculationResult {
  grossSalary: number;
  overtimePay: number;
  allowances: number;
  bonus: number;
  reimbursements: number;
  unpaidLeaveDeduction: number;
  pph21Tax: number;
  bpjsKesEmployee: number;
  bpjsTkEmployee: number;
  bpjsKesEmployer: number;
  bpjsTkEmployer: number;
  otherDeductions: number;
  totalDeductions: number;
  netSalary: number;
  effectiveTaxRatePercent: number;
  ruleModeUsed: PayrollRuleMode;
  breakdownNote: string;
}

const PTKP_ANNUAL: Record<PtkpStatus, number> = {
  "TK/0": 54_000_000,
  "TK/1": 58_500_000,
  "TK/2": 63_000_000,
  "TK/3": 67_500_000,
  "K/0": 58_500_000,
  "K/1": 63_000_000,
  "K/2": 67_500_000,
  "K/3": 72_000_000,
};

/**
 * Computes progressive annual PPh 21 (UU HPP Pasal 17)
 */
function calculateAnnualProgressivePph21(pkpAnnual: number): number {
  if (pkpAnnual <= 0) return 0;
  let remaining = pkpAnnual;
  let tax = 0;

  const layers: Array<{ limit: number; rate: number }> = [
    { limit: 60_000_000, rate: 0.05 },
    { limit: 190_000_000, rate: 0.15 }, // 60M -> 250M
    { limit: 250_000_000, rate: 0.25 }, // 250M -> 500M
    { limit: 4_500_000_000, rate: 0.30 }, // 500M -> 5B
    { limit: Infinity, rate: 0.35 }, // > 5B
  ];

  for (const layer of layers) {
    if (remaining <= 0) break;
    const taxableInLayer = Math.min(remaining, layer.limit);
    tax += taxableInLayer * layer.rate;
    remaining -= taxableInLayer;
  }

  return Math.round(tax);
}

function calculateCustomBracketTax(monthlyTaxable: number, brackets: CustomTaxBracket[]): number {
  if (monthlyTaxable <= 0 || brackets.length === 0) return 0;
  let prevCap = 0;
  let tax = 0;
  for (const b of brackets) {
    if (monthlyTaxable <= prevCap) break;
    const cap = b.upToMonthly ?? Infinity;
    const slice = Math.max(0, Math.min(monthlyTaxable, cap) - prevCap);
    tax += slice * (b.ratePercent / 100);
    prevCap = cap;
  }
  return Math.round(tax);
}

export function calculatePayslip(
  input: EmployeePayInput,
  rules: PayrollRuleConfig
): PayslipCalculationResult {
  const workingDays = Math.max(1, input.workingDaysInMonth || 22);
  const unpaidLeaveDeduction =
    input.unpaidLeaveDays > 0
      ? Math.round((input.baseSalary / workingDays) * input.unpaidLeaveDays)
      : 0;

  const extraAllowance = rules.mode === "CUSTOM" ? rules.customFixedAllowance : 0;
  const totalAllowances = Math.round(input.allowances + extraAllowance);

  // Overtime calculation
  let overtimePay = 0;
  if (input.overtimeHours > 0) {
    const hourlyBase = (input.baseSalary + totalAllowances) / Math.max(1, rules.overtimeDivisor || 173);
    if (rules.mode === "ID_STANDARD") {
      // Depnaker standard: 1st hour 1.5x, subsequent hours 2.0x (approximated per run)
      const firstHour = Math.min(1, input.overtimeHours) * 1.5;
      const restHours = Math.max(0, input.overtimeHours - 1) * 2.0;
      overtimePay = Math.round(hourlyBase * (firstHour + restHours));
    } else {
      overtimePay = Math.round(hourlyBase * input.overtimeHours * rules.customOvertimeMultiplier);
    }
  }

  const grossSalary = Math.round(
    Math.max(0, input.baseSalary - unpaidLeaveDeduction) +
      totalAllowances +
      overtimePay +
      input.bonus
  );

  let bpjsKesEmployee = 0;
  let bpjsKesEmployer = 0;
  let bpjsTkEmployee = 0;
  let bpjsTkEmployer = 0;
  let pph21Tax = 0;
  let breakdownNote = "";

  if (rules.mode === "ID_STANDARD") {
    // BPJS Kesehatan: 1% employee, 4% employer (capped at bpjsKesCap)
    if (rules.enableBpjsKesehatan) {
      const kesBase = Math.min(input.baseSalary, rules.bpjsKesCap);
      bpjsKesEmployee = Math.round(kesBase * 0.01);
      bpjsKesEmployer = Math.round(kesBase * 0.04);
    }

    // BPJS Ketenagakerjaan:
    // Employee: JHT 2% + JP 1% (JP capped at bpjsJpCap)
    // Employer: JHT 3.7% + JP 2% (capped) + JKK 0.24% + JKM 0.30%
    if (rules.enableBpjsTk) {
      const jhtEmp = input.baseSalary * 0.02;
      const jpBase = Math.min(input.baseSalary, rules.bpjsJpCap);
      const jpEmp = jpBase * 0.01;
      bpjsTkEmployee = Math.round(jhtEmp + jpEmp);

      const jhtCo = input.baseSalary * 0.037;
      const jpCo = jpBase * 0.02;
      const jkkCo = input.baseSalary * 0.0024;
      const jkmCo = input.baseSalary * 0.003;
      bpjsTkEmployer = Math.round(jhtCo + jpCo + jkkCo + jkmCo);
    }

    // PPh 21 (UU HPP Pasal 17 annualized with Biaya Jabatan 5% max 500k/mo)
    if (rules.enablePph21) {
      const biayaJabatan = Math.min(500_000, Math.round(grossSalary * 0.05));
      const netMonthly = Math.max(0, grossSalary - biayaJabatan - bpjsTkEmployee);
      const netAnnual = netMonthly * 12;
      const ptkp = PTKP_ANNUAL[input.ptkpStatus] ?? PTKP_ANNUAL["TK/0"];
      const pkpAnnual = Math.max(0, Math.floor((netAnnual - ptkp) / 1000) * 1000);
      let annualTax = calculateAnnualProgressivePph21(pkpAnnual);
      if (!input.hasNpwp && annualTax > 0) {
        annualTax = Math.round(annualTax * 1.2); // +20% surcharge without NPWP
      }
      pph21Tax = Math.round(annualTax / 12);
    }

    breakdownNote = `Indonesia Standard (PTKP ${input.ptkpStatus}${input.hasNpwp ? ", NPWP" : ", Non-NPWP"})`;
  } else {
    // CUSTOM MODE
    bpjsKesEmployee = Math.round(input.baseSalary * (rules.customEmployeeBpjsPercent / 100));
    bpjsKesEmployer = Math.round(input.baseSalary * (rules.customEmployerBpjsPercent / 100));

    if (rules.customTaxMethod === "FLAT") {
      pph21Tax = Math.round(grossSalary * (rules.customFlatTaxPercent / 100));
    } else {
      pph21Tax = calculateCustomBracketTax(grossSalary, rules.customTaxBrackets);
    }
    breakdownNote = `Custom Mode (${rules.customTaxMethod === "FLAT" ? `${rules.customFlatTaxPercent}% flat` : "Custom brackets"})`;
  }

  const fixedDeduction = rules.mode === "CUSTOM" ? rules.customFixedDeduction : 0;
  const totalOtherDeductions = Math.round(input.otherDeductions + fixedDeduction);
  const totalDeductions = Math.round(
    pph21Tax + bpjsKesEmployee + bpjsTkEmployee + totalOtherDeductions
  );

  const netSalary = Math.max(0, grossSalary - totalDeductions + Math.round(input.reimbursements));
  const effectiveTaxRatePercent =
    grossSalary > 0 ? Number(((pph21Tax / grossSalary) * 100).toFixed(2)) : 0;

  return {
    grossSalary,
    overtimePay,
    allowances: totalAllowances,
    bonus: Math.round(input.bonus),
    reimbursements: Math.round(input.reimbursements),
    unpaidLeaveDeduction,
    pph21Tax,
    bpjsKesEmployee,
    bpjsTkEmployee,
    bpjsKesEmployer,
    bpjsTkEmployer,
    otherDeductions: totalOtherDeductions,
    totalDeductions,
    netSalary,
    effectiveTaxRatePercent,
    ruleModeUsed: rules.mode,
    breakdownNote,
  };
}
