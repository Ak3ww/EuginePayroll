import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireRole, requireStaff } from "../middleware/auth.js";
import { writeAuditLog } from "../middleware/security.js";
import {
  calculatePayslip,
  DEFAULT_PAYROLL_RULES,
  type PayrollRuleConfig,
  type PtkpStatus,
} from "../services/payrollEngine.js";

const router = Router();
// Strict Money Isolation: ONLY owner and finance can access any payroll endpoint. HR receives 403.
router.use(requireStaff, requireRole("owner", "finance"));

async function getCompanyRules(companyId: string): Promise<{ rules: PayrollRuleConfig; workingDays: number }> {
  const company = await db.queryOne<{ payroll_rules_json: string; working_days_per_month: number }>(
    `SELECT payroll_rules_json, working_days_per_month FROM companies WHERE id = $1`,
    [companyId]
  );
  let rules = DEFAULT_PAYROLL_RULES;
  if (company?.payroll_rules_json) {
    try {
      rules = { ...DEFAULT_PAYROLL_RULES, ...JSON.parse(company.payroll_rules_json) };
    } catch {
      rules = DEFAULT_PAYROLL_RULES;
    }
  }
  return { rules, workingDays: company?.working_days_per_month ?? 22 };
}

router.get("/rules", async (req, res, next) => {
  try {
    const data = await getCompanyRules(req.staff!.companyId);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.put("/rules", async (req, res, next) => {
  try {
    const incoming = req.body?.rules as Partial<PayrollRuleConfig> | undefined;
    const workingDays = Number(req.body?.workingDays ?? 22);
    const { rules: current } = await getCompanyRules(req.staff!.companyId);
    const merged: PayrollRuleConfig = {
      ...current,
      ...incoming,
      mode: incoming?.mode === "CUSTOM" ? "CUSTOM" : "ID_STANDARD",
    };

    await db.query(
      `UPDATE companies SET payroll_rules_json = $1, working_days_per_month = $2 WHERE id = $3`,
      [JSON.stringify(merged), Math.max(15, Math.min(31, workingDays)), req.staff!.companyId]
    );

    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "payroll.rules_updated",
      targetType: "company",
      targetId: req.staff!.companyId,
      metadata: { mode: merged.mode },
      ipAddress: req.ip,
    });

    res.json({ rules: merged, workingDays });
  } catch (err) {
    next(err);
  }
});

router.get("/salaries", async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT e.id AS employee_id, e.employee_code, e.full_name, e.position_title, e.ptkp_status, e.npwp,
              d.name AS department_name,
              s.id AS salary_id, s.base_salary, s.allowance_transport, s.allowance_meal,
              s.allowance_position, s.allowance_creative, s.effective_date, s.note
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN salary_structures s ON s.id = (
         SELECT s2.id FROM salary_structures s2
         WHERE s2.employee_id = e.id
         ORDER BY s2.effective_date DESC, s2.created_at DESC
         LIMIT 1
       )
       WHERE e.company_id = $1 AND e.status = 'active'
       ORDER BY e.employee_code ASC`,
      [req.staff!.companyId]
    );
    res.json({ salaries: rows });
  } catch (err) {
    next(err);
  }
});

const updateSalarySchema = z.object({
  employeeId: z.string(),
  baseSalary: z.number().min(0),
  allowanceTransport: z.number().min(0).default(0),
  allowanceMeal: z.number().min(0).default(0),
  allowancePosition: z.number().min(0).default(0),
  allowanceCreative: z.number().min(0).default(0),
  effectiveDate: z.string(),
  note: z.string().max(200).optional(),
});

router.post("/salaries", async (req, res, next) => {
  try {
    const parsed = updateSalarySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid salary payload" });
      return;
    }
    const d = parsed.data;
    const id = `sal_${crypto.randomUUID().slice(0, 10)}`;
    await db.query(
      `INSERT INTO salary_structures (
        id, employee_id, company_id, base_salary, allowance_transport, allowance_meal,
        allowance_position, allowance_creative, effective_date, note, created_by, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        d.employeeId,
        req.staff!.companyId,
        d.baseSalary,
        d.allowanceTransport,
        d.allowanceMeal,
        d.allowancePosition,
        d.allowanceCreative,
        d.effectiveDate,
        d.note || "Salary adjustment",
        req.staff!.sub,
        new Date().toISOString(),
      ]
    );

    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "payroll.salary_updated",
      targetType: "employee",
      targetId: d.employeeId,
      metadata: { baseSalary: d.baseSalary, effectiveDate: d.effectiveDate },
      ipAddress: req.ip,
    });

    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.get("/runs", async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT * FROM payroll_runs WHERE company_id = $1 ORDER BY period_month DESC`,
      [req.staff!.companyId]
    );
    res.json({ runs: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/runs/:month/payslips", async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT p.*, e.employee_code, e.full_name, e.position_title, e.bank_name, e.bank_account,
              d.name AS department_name
       FROM payslips p
       JOIN employees e ON e.id = p.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE p.company_id = $1 AND p.period_month = $2
       ORDER BY e.employee_code ASC`,
      [req.staff!.companyId, req.params.month]
    );
    res.json({ payslips: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/runs/generate", async (req, res, next) => {
  try {
    const periodMonth = String(req.body?.periodMonth || new Date().toISOString().slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
      res.status(400).json({ error: "Invalid periodMonth format (YYYY-MM)" });
      return;
    }

    const companyId = req.staff!.companyId;
    const existingRun = await db.queryOne<{ id: string; status: string }>(
      `SELECT id, status FROM payroll_runs WHERE company_id = $1 AND period_month = $2`,
      [companyId, periodMonth]
    );

    if (existingRun && existingRun.status !== "draft") {
      res.status(409).json({ error: `Payroll for ${periodMonth} is already ${existingRun.status}` });
      return;
    }

    const { rules, workingDays } = await getCompanyRules(companyId);
    const runId = existingRun?.id || `run_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    if (!existingRun) {
      await db.query(
        `INSERT INTO payroll_runs (id, company_id, period_month, status, rule_mode, created_at)
         VALUES ($1,$2,$3,'draft',$4,$5)`,
        [runId, companyId, periodMonth, rules.mode, now]
      );
    } else {
      await db.query(`DELETE FROM payslips WHERE payroll_run_id = $1`, [runId]);
      await db.query(`UPDATE payroll_runs SET rule_mode = $1 WHERE id = $2`, [rules.mode, runId]);
    }

    const { rows: employees } = await db.query<{
      id: string;
      ptkp_status: PtkpStatus;
      npwp: string | null;
      base_salary: number | null;
      allowance_transport: number | null;
      allowance_meal: number | null;
      allowance_position: number | null;
      allowance_creative: number | null;
    }>(
      `SELECT e.id, e.ptkp_status, e.npwp,
              s.base_salary, s.allowance_transport, s.allowance_meal, s.allowance_position, s.allowance_creative
       FROM employees e
       LEFT JOIN salary_structures s ON s.id = (
         SELECT s2.id FROM salary_structures s2
         WHERE s2.employee_id = e.id
         ORDER BY s2.effective_date DESC, s2.created_at DESC
         LIMIT 1
       )
       WHERE e.company_id = $1 AND e.status = 'active'`,
      [companyId]
    );

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;

    for (const emp of employees) {
      const baseSalary = Number(emp.base_salary ?? 0);
      const allowances =
        Number(emp.allowance_transport ?? 0) +
        Number(emp.allowance_meal ?? 0) +
        Number(emp.allowance_position ?? 0) +
        Number(emp.allowance_creative ?? 0);

      // Sum approved overtime hours for this period
      const otRow = await db.queryOne<{ hours: number }>(
        `SELECT COALESCE(SUM(overtime_hours), 0) AS hours
         FROM attendance_logs
         WHERE employee_id = $1 AND company_id = $2 AND work_date LIKE $3 AND overtime_approved = 1`,
        [emp.id, companyId, `${periodMonth}%`]
      );
      const overtimeHours = Number(otRow?.hours ?? 0);

      // Sum approved unpaid leave days
      const lvRow = await db.queryOne<{ days: number }>(
        `SELECT COALESCE(SUM(days_count), 0) AS days
         FROM leave_requests
         WHERE employee_id = $1 AND company_id = $2 AND start_date LIKE $3 AND status = 'approved' AND is_paid = 0`,
        [emp.id, companyId, `${periodMonth}%`]
      );
      const unpaidLeaveDays = Number(lvRow?.days ?? 0);

      // Sum approved (unpaid) expense claims for this period
      const expRow = await db.queryOne<{ total: number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM expense_claims
         WHERE employee_id = $1 AND company_id = $2 AND claim_date LIKE $3 AND status = 'approved'`,
        [emp.id, companyId, `${periodMonth}%`]
      );
      const reimbursements = Number(expRow?.total ?? 0);

      const calc = calculatePayslip(
        {
          baseSalary,
          allowances,
          bonus: 0,
          overtimeHours,
          unpaidLeaveDays,
          workingDaysInMonth: workingDays,
          reimbursements,
          otherDeductions: 0,
          ptkpStatus: emp.ptkp_status || "TK/0",
          hasNpwp: Boolean(emp.npwp && emp.npwp.trim().length > 0),
        },
        rules
      );

      totalGross += calc.grossSalary;
      totalDeductions += calc.totalDeductions;
      totalNet += calc.netSalary;

      await db.query(
        `INSERT INTO payslips (
          id, payroll_run_id, employee_id, company_id, period_month,
          base_salary, allowances, overtime_hours, overtime_pay, bonus, reimbursements,
          unpaid_leave_days, unpaid_leave_deduction, gross_salary,
          pph21_tax, bpjs_kes_employee, bpjs_tk_employee, bpjs_kes_employer, bpjs_tk_employer,
          other_deductions, total_deductions, net_salary, rule_mode_used, breakdown_note, status, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,'draft',$25)`,
        [
          `ps_${crypto.randomUUID().slice(0, 10)}`,
          runId,
          emp.id,
          companyId,
          periodMonth,
          baseSalary,
          calc.allowances,
          overtimeHours,
          calc.overtimePay,
          calc.bonus,
          calc.reimbursements,
          unpaidLeaveDays,
          calc.unpaidLeaveDeduction,
          calc.grossSalary,
          calc.pph21Tax,
          calc.bpjsKesEmployee,
          calc.bpjsTkEmployee,
          calc.bpjsKesEmployer,
          calc.bpjsTkEmployer,
          calc.otherDeductions,
          calc.totalDeductions,
          calc.netSalary,
          calc.ruleModeUsed,
          calc.breakdownNote,
          now,
        ]
      );
    }

    await db.query(
      `UPDATE payroll_runs
       SET total_gross = $1, total_deductions = $2, total_net = $3, employee_count = $4
       WHERE id = $5`,
      [totalGross, totalDeductions, totalNet, employees.length, runId]
    );

    await writeAuditLog({
      companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "payroll.run_generated",
      targetType: "payroll_run",
      targetId: runId,
      metadata: { periodMonth, mode: rules.mode, employeeCount: employees.length, totalNet },
      ipAddress: req.ip,
    });

    res.json({ runId, periodMonth, employeeCount: employees.length, totalGross, totalDeductions, totalNet });
  } catch (err) {
    next(err);
  }
});

router.patch("/payslips/:id", async (req, res, next) => {
  try {
    const bonus = Number(req.body?.bonus ?? 0);
    const otherDeductions = Number(req.body?.otherDeductions ?? 0);
    const existing = await db.queryOne<{
      id: string;
      payroll_run_id: string;
      employee_id: string;
      base_salary: number;
      allowances: number;
      overtime_hours: number;
      unpaid_leave_days: number;
      reimbursements: number;
    }>(`SELECT * FROM payslips WHERE id = $1 AND company_id = $2`, [req.params.id, req.staff!.companyId]);

    if (!existing) {
      res.status(404).json({ error: "Payslip not found" });
      return;
    }

    const emp = await db.queryOne<{ ptkp_status: PtkpStatus; npwp: string | null }>(
      `SELECT ptkp_status, npwp FROM employees WHERE id = $1`,
      [existing.employee_id]
    );
    const { rules, workingDays } = await getCompanyRules(req.staff!.companyId);

    const calc = calculatePayslip(
      {
        baseSalary: Number(existing.base_salary),
        allowances: Number(existing.allowances),
        bonus,
        overtimeHours: Number(existing.overtime_hours),
        unpaidLeaveDays: Number(existing.unpaid_leave_days),
        workingDaysInMonth: workingDays,
        reimbursements: Number(existing.reimbursements),
        otherDeductions,
        ptkpStatus: emp?.ptkp_status || "TK/0",
        hasNpwp: Boolean(emp?.npwp),
      },
      rules
    );

    await db.query(
      `UPDATE payslips SET
        bonus = $1, other_deductions = $2, gross_salary = $3, pph21_tax = $4,
        total_deductions = $5, net_salary = $6
       WHERE id = $7`,
      [bonus, calc.otherDeductions, calc.grossSalary, calc.pph21Tax, calc.totalDeductions, calc.netSalary, existing.id]
    );

    // Recompute run totals
    const totals = await db.queryOne<{ g: number; d: number; n: number }>(
      `SELECT COALESCE(SUM(gross_salary),0) AS g, COALESCE(SUM(total_deductions),0) AS d, COALESCE(SUM(net_salary),0) AS n
       FROM payslips WHERE payroll_run_id = $1`,
      [existing.payroll_run_id]
    );
    await db.query(
      `UPDATE payroll_runs SET total_gross = $1, total_deductions = $2, total_net = $3 WHERE id = $4`,
      [totals?.g ?? 0, totals?.d ?? 0, totals?.n ?? 0, existing.payroll_run_id]
    );

    res.json({ ok: true, calc });
  } catch (err) {
    next(err);
  }
});

router.post("/runs/:id/status", async (req, res, next) => {
  try {
    const nextStatus = req.body?.status === "paid" ? "paid" : "finalized";
    const companyId = req.staff!.companyId;
    const now = new Date().toISOString();

    if (nextStatus === "finalized") {
      await db.query(
        `UPDATE payroll_runs SET status = 'finalized', finalized_by = $1 WHERE id = $2 AND company_id = $3`,
        [req.staff!.sub, req.params.id, companyId]
      );
      await db.query(`UPDATE payslips SET status = 'finalized' WHERE payroll_run_id = $1`, [req.params.id]);
    } else {
      await db.query(
        `UPDATE payroll_runs SET status = 'paid', paid_at = $1 WHERE id = $2 AND company_id = $3`,
        [now, req.params.id, companyId]
      );
      await db.query(`UPDATE payslips SET status = 'paid' WHERE payroll_run_id = $1`, [req.params.id]);
    }

    await writeAuditLog({
      companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: `payroll.run_${nextStatus}`,
      targetType: "payroll_run",
      targetId: req.params.id,
      ipAddress: req.ip,
    });

    res.json({ ok: true, status: nextStatus });
  } catch (err) {
    next(err);
  }
});

export default router;
