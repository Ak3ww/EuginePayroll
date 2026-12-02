import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { db } from "../db/index.js";
import { hashSessionToken, requirePortalAuth } from "../middleware/auth.js";
import { clearAuthCookie, loginRateLimiter, setAuthCookie, writeAuditLog } from "../middleware/security.js";
import { enrichPayslips } from "../services/payslipEnricher.js";

const router = Router();

const portalLoginSchema = z.object({
  nik: z.string().min(6),
  password: z.string().min(6),
});

router.post("/login", loginRateLimiter, async (req, res, next) => {
  try {
    const parsed = portalLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "NIK and password are required" });
      return;
    }

    const { nik, password } = parsed.data;
    const emp = await db.queryOne<{
      id: string;
      company_id: string;
      employee_code: string;
      nik: string;
      full_name: string;
      email: string;
      position_title: string;
      status: string;
      portal_enabled: number;
      portal_password_hash: string | null;
    }>(`SELECT * FROM employees WHERE nik = $1 OR employee_code = $1`, [nik.trim()]);

    if (!emp || emp.status !== "active" || !emp.portal_enabled || !emp.portal_password_hash) {
      res.status(401).json({ error: "Invalid NIK or portal disabled" });
      return;
    }

    const valid = await bcrypt.compare(password, emp.portal_password_hash);
    if (!valid) {
      res.status(401).json({ error: "Invalid NIK or password" });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await db.query(
      `INSERT INTO employee_sessions (id, employee_id, company_id, token_hash, user_agent, expires_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        `esess_${crypto.randomUUID().slice(0, 12)}`,
        emp.id,
        emp.company_id,
        tokenHash,
        req.headers["user-agent"]?.slice(0, 200) || null,
        expiresAt,
        new Date().toISOString(),
      ]
    );

    setAuthCookie(res, "emg_portal_token", rawToken, 7 * 24 * 60 * 60 * 1000);

    await writeAuditLog({
      companyId: emp.company_id,
      actorId: emp.id,
      actorName: emp.full_name,
      actorRole: "employee",
      action: "portal.login",
      ipAddress: req.ip,
    });

    res.json({
      employee: {
        id: emp.id,
        employeeCode: emp.employee_code,
        nik: emp.nik,
        fullName: emp.full_name,
        email: emp.email,
        positionTitle: emp.position_title,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", requirePortalAuth, async (req, res, next) => {
  try {
    const rawToken = req.cookies?.emg_portal_token as string | undefined;
    if (rawToken) {
      await db.query(`UPDATE employee_sessions SET revoked_at = $1 WHERE token_hash = $2`, [
        new Date().toISOString(),
        hashSessionToken(rawToken),
      ]);
    }
    clearAuthCookie(res, "emg_portal_token");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const emp = await db.queryOne(
      `SELECT e.id, e.employee_code, e.nik, e.npwp, e.ptkp_status, e.full_name, e.email, e.phone,
              e.position_title, e.employment_type, e.join_date, e.bank_name, e.bank_account,
              d.name AS department_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE e.id = $1 AND e.company_id = $2`,
      [ctx.employeeId, ctx.companyId]
    );
    res.json({ employee: emp });
  } catch (err) {
    next(err);
  }
});

router.get("/payslips", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const { rows } = await db.query(
      `SELECT p.*, r.status AS run_status, r.paid_at,
              e.employee_code, e.nik, e.full_name, e.position_title, e.employment_type,
              e.bank_name, e.bank_account, e.bank_holder,
              d.name AS department_name
       FROM payslips p
       JOIN payroll_runs r ON r.id = p.payroll_run_id
       JOIN employees e ON e.id = p.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE p.employee_id = $1 AND p.company_id = $2 AND r.status IN ('finalized', 'paid')
       ORDER BY p.period_month DESC`,
      [ctx.employeeId, ctx.companyId]
    );
    const enriched = await enrichPayslips(ctx.companyId, rows);
    res.json({ payslips: enriched });
  } catch (err) {
    next(err);
  }
});

router.get("/attendance", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const { rows } = await db.query(
      `SELECT * FROM attendance_logs WHERE employee_id = $1 AND company_id = $2 ORDER BY work_date DESC LIMIT 60`,
      [ctx.employeeId, ctx.companyId]
    );
    res.json({ attendance: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/attendance/clock", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const today = new Date().toISOString().slice(0, 10);
    const timeNow = new Date().toTimeString().slice(0, 5);
    const existing = await db.queryOne<{ id: string; clock_in: string | null }>(
      `SELECT id, clock_in FROM attendance_logs WHERE employee_id = $1 AND work_date = $2`,
      [ctx.employeeId, today]
    );

    if (!existing) {
      await db.query(
        `INSERT INTO attendance_logs (id, employee_id, company_id, work_date, clock_in, status, overtime_hours, overtime_approved, created_at)
         VALUES ($1,$2,$3,$4,$5,'present',0,0,$6)`,
        [`att_${crypto.randomUUID().slice(0, 10)}`, ctx.employeeId, ctx.companyId, today, timeNow, new Date().toISOString()]
      );
      res.json({ action: "clock_in", time: timeNow });
      return;
    }

    await db.query(`UPDATE attendance_logs SET clock_out = $1 WHERE id = $2`, [timeNow, existing.id]);
    res.json({ action: "clock_out", time: timeNow });
  } catch (err) {
    next(err);
  }
});

router.get("/leave", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const { rows } = await db.query(
      `SELECT * FROM leave_requests WHERE employee_id = $1 AND company_id = $2 ORDER BY created_at DESC`,
      [ctx.employeeId, ctx.companyId]
    );
    res.json({ leaves: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/leave", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const schema = z.object({
      leaveType: z.enum(["annual", "sick", "unpaid", "parental"]),
      startDate: z.string().min(8),
      endDate: z.string().min(8),
      daysCount: z.number().int().min(1).max(60),
      reason: z.string().min(3).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid leave request payload" });
      return;
    }
    const d = parsed.data;
    const isPaid = d.leaveType === "unpaid" ? 0 : 1;
    const id = `lv_${crypto.randomUUID().slice(0, 10)}`;
    await db.query(
      `INSERT INTO leave_requests (id, employee_id, company_id, leave_type, start_date, end_date, days_count, is_paid, reason, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10)`,
      [id, ctx.employeeId, ctx.companyId, d.leaveType, d.startDate, d.endDate, d.daysCount, isPaid, d.reason, new Date().toISOString()]
    );
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.get("/expenses", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const { rows } = await db.query(
      `SELECT * FROM expense_claims WHERE employee_id = $1 AND company_id = $2 ORDER BY created_at DESC`,
      [ctx.employeeId, ctx.companyId]
    );
    res.json({ expenses: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/expenses", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const schema = z.object({
      category: z.string().min(2).max(50),
      title: z.string().min(3).max(120),
      amount: z.number().positive(),
      claimDate: z.string().min(8),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid expense payload" });
      return;
    }
    const d = parsed.data;
    const id = `exp_${crypto.randomUUID().slice(0, 10)}`;
    await db.query(
      `INSERT INTO expense_claims (id, employee_id, company_id, category, title, amount, claim_date, status, notes, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'pending',$8,$9)`,
      [id, ctx.employeeId, ctx.companyId, d.category, d.title, d.amount, d.claimDate, d.notes ?? null, new Date().toISOString()]
    );
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.get("/cashbons", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const { rows } = await db.query(
      `SELECT * FROM cashbons WHERE employee_id = $1 AND company_id = $2 ORDER BY created_at DESC`,
      [ctx.employeeId, ctx.companyId]
    );
    res.json({ cashbons: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/cashbons", requirePortalAuth, async (req, res, next) => {
  try {
    const ctx = req.portalEmployee!;
    const schema = z.object({
      amount: z.number().positive(),
      installments: z.number().int().min(1).max(12).default(1),
      reason: z.string().min(3).max(250),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid cashbon request" });
      return;
    }
    const d = parsed.data;
    const monthlyDeduction = Math.ceil(d.amount / d.installments);
    const id = `cb_${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO cashbons (
        id, employee_id, company_id, amount, remaining_amount, installments,
        monthly_deduction, reason, status, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9)`,
      [id, ctx.employeeId, ctx.companyId, d.amount, d.amount, d.installments, monthlyDeduction, d.reason.trim(), new Date().toISOString()]
    );
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

export default router;
