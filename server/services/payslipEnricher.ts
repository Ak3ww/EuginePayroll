import { db } from "../db/index.js";

export interface ItemizedLine {
  comp_key: string;
  label: string;
  amount: number;
}

export async function enrichPayslips<T extends Record<string, unknown>>(
  companyId: string,
  rows: T[]
): Promise<Array<T & {
  itemized_allowances: ItemizedLine[];
  itemized_deductions: ItemizedLine[];
  cashbon_deduction: number;
  cashbon_remaining: number;
  cashbon_remaining_months: number;
}>> {
  if (rows.length === 0) return [];

  const { rows: components } = await db.query<{
    comp_key: string;
    label: string;
    kind: "allowance" | "deduction";
    enabled: number;
  }>(
    `SELECT comp_key, label, kind, enabled FROM salary_components WHERE company_id = $1 AND enabled = 1 ORDER BY sort_order ASC, created_at ASC`,
    [companyId]
  );

  const { rows: compVals } = await db.query<{
    salary_structure_id: string;
    comp_key: string;
    amount: number;
  }>(`SELECT salary_structure_id, comp_key, amount FROM salary_component_values`);

  const valMap = new Map<string, Record<string, number>>();
  for (const cv of compVals) {
    const curr = valMap.get(cv.salary_structure_id) ?? {};
    curr[cv.comp_key] = Number(cv.amount);
    valMap.set(cv.salary_structure_id, curr);
  }

  const results = [];
  for (const r of rows) {
    const employeeId = String(r.employee_id ?? "");
    const salary = await db.queryOne<{
      id: string;
      allowance_transport: number | null;
      allowance_meal: number | null;
      allowance_position: number | null;
      allowance_creative: number | null;
    }>(
      `SELECT id, allowance_transport, allowance_meal, allowance_position, allowance_creative
       FROM salary_structures
       WHERE employee_id = $1
       ORDER BY effective_date DESC, created_at DESC
       LIMIT 1`,
      [employeeId]
    );

    const legacy: Record<string, number> = {
      transport: Number(salary?.allowance_transport ?? 0),
      meal: Number(salary?.allowance_meal ?? 0),
      position: Number(salary?.allowance_position ?? 0),
      creative: Number(salary?.allowance_creative ?? 0),
    };
    const dyn = salary?.id ? valMap.get(salary.id) ?? {} : {};
    const merged: Record<string, number> = { ...legacy, ...dyn };

    const itemizedAllowances: ItemizedLine[] = [];
    const itemizedDeductions: ItemizedLine[] = [];

    for (const c of components) {
      const amount = Number(merged[c.comp_key] ?? 0);
      if (c.kind === "allowance") {
        itemizedAllowances.push({ comp_key: c.comp_key, label: c.label, amount });
      } else {
        itemizedDeductions.push({ comp_key: c.comp_key, label: c.label, amount });
      }
    }

    const { rows: cbRows } = await db.query<{ remaining_amount: number; monthly_deduction: number }>(
      `SELECT remaining_amount, monthly_deduction FROM cashbons WHERE employee_id = $1 AND company_id = $2 AND status = 'active' AND remaining_amount > 0`,
      [employeeId, companyId]
    );

    let cashbonDeduction = 0;
    let cashbonRemaining = 0;
    let cashbonRemainingMonths = 0;
    for (const cb of cbRows) {
      const rem = Number(cb.remaining_amount);
      const cut = Math.max(1, Number(cb.monthly_deduction));
      cashbonDeduction += Math.min(rem, cut);
      cashbonRemaining += rem;
      cashbonRemainingMonths = Math.max(cashbonRemainingMonths, Math.ceil(rem / cut));
    }

    results.push({
      ...r,
      itemized_allowances: itemizedAllowances,
      itemized_deductions: itemizedDeductions,
      cashbon_deduction: cashbonDeduction,
      cashbon_remaining: cashbonRemaining,
      cashbon_remaining_months: cashbonRemainingMonths,
    });
  }

  return results;
}
