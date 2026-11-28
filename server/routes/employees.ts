import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireRole, requireStaff } from "../middleware/auth.js";
import { writeAuditLog } from "../middleware/security.js";

const router = Router();
router.use(requireStaff);

router.get("/departments", async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT d.*, COUNT(e.id) AS employee_count
       FROM departments d
       LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
       WHERE d.company_id = $1
       GROUP BY d.id
       ORDER BY d.name ASC`,
      [req.staff!.companyId]
    );
    res.json({ departments: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const { companyId, role } = req.staff!;
    // Money isolation: HR never receives bank account or salary columns from this endpoint
    const { rows } = await db.query(
      `SELECT e.id, e.employee_code, e.nik, e.npwp, e.ptkp_status, e.full_name, e.email, e.phone,
              e.department_id, d.name AS department_name, e.position_title, e.employment_type,
              e.status, e.join_date, e.portal_enabled,
              ${role === "hr" ? "NULL AS bank_name, NULL AS bank_account" : "e.bank_name, e.bank_account"}
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE e.company_id = $1
       ORDER BY e.employee_code ASC`,
      [companyId]
    );
    res.json({ employees: rows });
  } catch (err) {
    next(err);
  }
});

const createEmployeeSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(30).optional(),
  nik: z.string().min(8).max(32),
  npwp: z.string().max(32).optional(),
  ptkpStatus: z.enum(["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"]).default("TK/0"),
  departmentId: z.string().min(2),
  positionTitle: z.string().min(2).max(100),
  employmentType: z.enum(["full_time", "contract", "freelance"]).default("full_time"),
  joinDate: z.string().min(8),
  bankName: z.string().max(50).optional(),
  bankAccount: z.string().max(50).optional(),
  portalPassword: z.string().min(6).optional(),
});

router.post("/", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const parsed = createEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid employee data", details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const companyId = req.staff!.companyId;
    const id = `emp_${crypto.randomUUID().slice(0, 8)}`;
    const countRow = await db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM employees WHERE company_id = $1`,
      [companyId]
    );
    const nextNum = Number(countRow?.cnt ?? 0) + 1;
    const empCode = `EMG-${String(nextNum).padStart(3, "0")}`;
    const portalHash = await bcrypt.hash(d.portalPassword || "Karyawan!2026", 10);
    const now = new Date().toISOString();

    await db.query(
      `INSERT INTO employees (
        id, company_id, employee_code, nik, npwp, ptkp_status, full_name, email, phone,
        department_id, position_title, employment_type, status, join_date,
        bank_name, bank_account, bank_holder, portal_password_hash, portal_enabled, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active',$13,$14,$15,$16,$17,1,$18)`,
      [
        id,
        companyId,
        empCode,
        d.nik.trim(),
        d.npwp?.trim() || null,
        d.ptkpStatus,
        d.fullName.trim(),
        d.email.trim(),
        d.phone?.trim() || null,
        d.departmentId,
        d.positionTitle.trim(),
        d.employmentType,
        d.joinDate,
        d.bankName?.trim() || null,
        d.bankAccount?.trim() || null,
        d.fullName.trim(),
        portalHash,
        now,
      ]
    );

    await writeAuditLog({
      companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "employee.created",
      targetType: "employee",
      targetId: id,
      metadata: { employeeCode: empCode, fullName: d.fullName },
      ipAddress: req.ip,
    });

    res.status(201).json({ id, employeeCode: empCode });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/status", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const status = req.body?.status === "inactive" ? "inactive" : "active";
    await db.query(`UPDATE employees SET status = $1 WHERE id = $2 AND company_id = $3`, [
      status,
      req.params.id,
      req.staff!.companyId,
    ]);
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "employee.status_updated",
      targetType: "employee",
      targetId: String(req.params.id),
      metadata: { status },
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
