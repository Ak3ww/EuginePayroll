import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireRole, requireStaff } from "../middleware/auth.js";
import { writeAuditLog } from "../middleware/security.js";

const router = Router();
router.use(requireStaff);

router.get("/", async (req, res, next) => {
  try {
    const month = typeof req.query.month === "string" ? req.query.month : new Date().toISOString().slice(0, 7);
    const { rows } = await db.query(
      `SELECT a.*, e.full_name, e.employee_code, d.name AS department_name
       FROM attendance_logs a
       JOIN employees e ON e.id = a.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE a.company_id = $1 AND a.work_date LIKE $2
       ORDER BY a.work_date DESC, e.employee_code ASC`,
      [req.staff!.companyId, `${month}%`]
    );
    res.json({ attendance: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const schema = z.object({
      employeeId: z.string(),
      workDate: z.string(),
      clockIn: z.string().optional(),
      clockOut: z.string().optional(),
      status: z.enum(["present", "late", "absent", "remote"]).default("present"),
      overtimeHours: z.number().min(0).max(12).default(0),
      notes: z.string().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid attendance record" });
      return;
    }
    const d = parsed.data;
    const id = `att_${crypto.randomUUID().slice(0, 10)}`;
    await db.query(
      `INSERT INTO attendance_logs (
        id, employee_id, company_id, work_date, clock_in, clock_out, status, overtime_hours, overtime_approved, notes, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10)`,
      [
        id,
        d.employeeId,
        req.staff!.companyId,
        d.workDate,
        d.clockIn || "09:00",
        d.clockOut || "18:00",
        d.status,
        d.overtimeHours,
        d.notes || null,
        new Date().toISOString(),
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/overtime", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const approved = req.body?.approved ? 1 : 0;
    await db.query(
      `UPDATE attendance_logs SET overtime_approved = $1 WHERE id = $2 AND company_id = $3`,
      [approved, req.params.id, req.staff!.companyId]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: approved ? "overtime.approved" : "overtime.rejected",
      targetType: "attendance",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/leaves", async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT l.*, e.full_name, e.employee_code, d.name AS department_name
       FROM leave_requests l
       JOIN employees e ON e.id = l.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE l.company_id = $1
       ORDER BY l.created_at DESC`,
      [req.staff!.companyId]
    );
    res.json({ leaves: rows });
  } catch (err) {
    next(err);
  }
});

router.patch("/leaves/:id", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const status = req.body?.status === "approved" ? "approved" : "rejected";
    await db.query(
      `UPDATE leave_requests SET status = $1, reviewed_by = $2 WHERE id = $3 AND company_id = $4`,
      [status, req.staff!.sub, req.params.id, req.staff!.companyId]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: `leave.${status}`,
      targetType: "leave_request",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
