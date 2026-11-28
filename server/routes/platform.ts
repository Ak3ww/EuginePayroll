import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireRole, requireStaff } from "../middleware/auth.js";
import { writeAuditLog } from "../middleware/security.js";

const router = Router();
router.use(requireStaff);

router.get("/dashboard", async (req, res, next) => {
  try {
    const { companyId, role } = req.staff!;
    const activeEmployees = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM employees WHERE company_id = $1 AND status = 'active'`,
      [companyId]
    );
    const pendingLeaves = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM leave_requests WHERE company_id = $1 AND status = 'pending'`,
      [companyId]
    );
    const pendingExpenses = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM expense_claims WHERE company_id = $1 AND status IN ('pending', 'approved')`,
      [companyId]
    );
    const departments = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM departments WHERE company_id = $1`,
      [companyId]
    );

    let payrollSummary = null;
    let departmentBreakdown: Array<{ department: string; total_net: number }> = [];

    if (role === "owner" || role === "finance") {
      payrollSummary = await db.queryOne(
        `SELECT period_month, status, rule_mode, total_gross, total_deductions, total_net, employee_count
         FROM payroll_runs WHERE company_id = $1 ORDER BY period_month DESC LIMIT 1`,
        [companyId]
      );
      const deptRows = await db.query<{ department: string; total_net: number }>(
        `SELECT d.name AS department, COALESCE(SUM(s.base_salary), 0) AS total_net
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
         LEFT JOIN salary_structures s ON s.id = (
           SELECT s2.id FROM salary_structures s2 WHERE s2.employee_id = e.id ORDER BY s2.effective_date DESC LIMIT 1
         )
         WHERE d.company_id = $1
         GROUP BY d.id, d.name
         ORDER BY total_net DESC`,
        [companyId]
      );
      departmentBreakdown = deptRows.rows;
    }

    res.json({
      kpis: {
        activeEmployees: Number(activeEmployees?.cnt ?? 0),
        pendingLeaves: Number(pendingLeaves?.cnt ?? 0),
        pendingExpenses: Number(pendingExpenses?.cnt ?? 0),
        departments: Number(departments?.cnt ?? 0),
      },
      payrollSummary,
      departmentBreakdown,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/audit-logs", async (req, res, next) => {
  try {
    const { companyId, role } = req.staff!;
    // Money isolation: HR cannot see payroll.* audit logs
    const filter = role === "hr" ? `AND action NOT LIKE 'payroll.%'` : "";
    const { rows } = await db.query(
      `SELECT * FROM audit_logs WHERE company_id = $1 ${filter} ORDER BY created_at DESC LIMIT 100`,
      [companyId]
    );
    res.json({ logs: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/users", requireRole("owner"), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, email, name, role, totp_enabled, is_active, created_at
       FROM staff_users WHERE company_id = $1 ORDER BY created_at ASC`,
      [req.staff!.companyId]
    );
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/users", requireRole("owner"), async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      name: z.string().min(2).max(100),
      role: z.enum(["owner", "hr", "finance"]),
      password: z.string().min(8),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid user payload" });
      return;
    }
    const d = parsed.data;
    const id = `usr_${crypto.randomUUID().slice(0, 8)}`;
    const hash = await bcrypt.hash(d.password, 10);
    await db.query(
      `INSERT INTO staff_users (id, company_id, email, name, role, password_hash, totp_enabled, is_active, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,0,1,$7)`,
      [id, req.staff!.companyId, d.email.trim(), d.name.trim(), d.role, hash, new Date().toISOString()]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "security.staff_user_created",
      targetType: "staff_user",
      targetId: id,
      metadata: { email: d.email, role: d.role },
      ipAddress: req.ip,
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

export default router;
