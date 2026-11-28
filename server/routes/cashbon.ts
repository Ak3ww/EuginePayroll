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
    const { rows } = await db.query(
      `SELECT c.*, e.full_name, e.employee_code, d.name AS department_name
       FROM cashbons c
       JOIN employees e ON e.id = c.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE c.company_id = $1
       ORDER BY c.created_at DESC`,
      [req.staff!.companyId]
    );
    res.json({ cashbons: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("owner", "hr", "finance"), async (req, res, next) => {
  try {
    const schema = z.object({
      employeeId: z.string(),
      amount: z.number().positive(),
      installments: z.number().int().min(1).max(24).default(1),
      reason: z.string().min(3).max(250),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid cashbon payload" });
      return;
    }
    const d = parsed.data;
    const monthlyDeduction = Math.ceil(d.amount / d.installments);
    const id = `cb_${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO cashbons (
        id, employee_id, company_id, amount, remaining_amount, installments,
        monthly_deduction, reason, status, approved_by, disbursed_by, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10,$11)`,
      [
        id,
        d.employeeId,
        req.staff!.companyId,
        d.amount,
        d.amount,
        d.installments,
        monthlyDeduction,
        d.reason.trim(),
        req.staff!.sub,
        req.staff!.sub,
        new Date().toISOString(),
      ]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "cashbon.created_active",
      targetType: "cashbon",
      targetId: id,
      metadata: { employeeId: d.employeeId, amount: d.amount, installments: d.installments },
      ipAddress: req.ip,
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/approve", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const status = req.body?.status === "rejected" ? "rejected" : "approved";
    await db.query(
      `UPDATE cashbons SET status = $1, approved_by = $2 WHERE id = $3 AND company_id = $4 AND status = 'pending'`,
      [status, req.staff!.sub, String(req.params.id), req.staff!.companyId]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: `cashbon.${status}`,
      targetType: "cashbon",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/disburse", requireRole("owner", "finance"), async (req, res, next) => {
  try {
    await db.query(
      `UPDATE cashbons SET status = 'active', disbursed_by = $1 WHERE id = $2 AND company_id = $3 AND status = 'approved'`,
      [req.staff!.sub, String(req.params.id), req.staff!.companyId]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "payroll.cashbon_disbursed",
      targetType: "cashbon",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
