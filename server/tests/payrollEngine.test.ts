import assert from "node:assert/strict";
import { calculatePayslip, DEFAULT_PAYROLL_RULES } from "../services/payrollEngine";

// 1. Test Indonesia Standard Mode (PPh 21 + BPJS + Depnaker Overtime)
const idResult = calculatePayslip(
  {
    baseSalary: 15_000_000,
    allowances: 2_000_000,
    bonus: 0,
    overtimeHours: 4,
    unpaidLeaveDays: 0,
    workingDaysInMonth: 22,
    reimbursements: 500_000,
    otherDeductions: 0,
    ptkpStatus: "K/1",
    hasNpwp: true,
  },
  { ...DEFAULT_PAYROLL_RULES, mode: "ID_STANDARD" }
);

assert.equal(idResult.ruleModeUsed, "ID_STANDARD");
assert.ok(idResult.overtimePay > 0, "Overtime pay should be calculated");
assert.equal(idResult.bpjsKesEmployee, 120_000, "BPJS Kesehatan capped at 12M * 1% = 120,000");
assert.ok(idResult.bpjsTkEmployee > 0, "BPJS TK employee should be > 0");
assert.ok(idResult.pph21Tax > 0, "PPh 21 should be > 0 for 17M+ gross");
assert.equal(
  idResult.netSalary,
  idResult.grossSalary - idResult.totalDeductions + idResult.reimbursements
);

// 2. Test Custom Mode (Flat 5% tax, 2x overtime, 2% BPJS)
const customResult = calculatePayslip(
  {
    baseSalary: 10_000_000,
    allowances: 1_000_000,
    bonus: 500_000,
    overtimeHours: 2,
    unpaidLeaveDays: 1,
    workingDaysInMonth: 22,
    reimbursements: 0,
    otherDeductions: 100_000,
    ptkpStatus: "TK/0",
    hasNpwp: true,
  },
  {
    ...DEFAULT_PAYROLL_RULES,
    mode: "CUSTOM",
    customTaxMethod: "FLAT",
    customFlatTaxPercent: 5,
    customEmployeeBpjsPercent: 2,
    customOvertimeMultiplier: 2.0,
    customFixedAllowance: 250_000,
    customFixedDeduction: 50_000,
  }
);

assert.equal(customResult.ruleModeUsed, "CUSTOM");
assert.equal(customResult.bpjsKesEmployee, 200_000, "2% of 10M = 200,000");
assert.equal(customResult.pph21Tax, Math.round(customResult.grossSalary * 0.05));
assert.equal(customResult.otherDeductions, 150_000);

console.log("All payrollEngine tests passed!");
