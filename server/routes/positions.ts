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
      `SELECT p.*, d.name AS department_name
       FROM positions p
       LEFT JOIN departments d ON d.id = p.department_id
       WHERE p.company_id = $1
       ORDER BY p.title ASC`,
      [req.staff!.companyId]
    );
    res.json({ positions: rows });
  } catch (err) {
    next(err);
  }
});

const positionSchema = z.object({
  title: z.string().min(2).max(100),
  departmentId: z.string().optional(),
  roleLevel: z.enum(["executive", "lead", "senior", "mid", "junior", "intern", "staff"]).default("staff"),
  description: z.string().max(250).optional(),
});

router.post("/", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const parsed = positionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid position payload" });
      return;
    }
    const d = parsed.data;
    const id = `pos_${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO positions (id, company_id, title, department_id, role_level, description, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, req.staff!.companyId, d.title.trim(), d.departmentId || null, d.roleLevel, d.description || null, new Date().toISOString()]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "position.created",
      targetType: "position",
      targetId: id,
      metadata: { title: d.title, roleLevel: d.roleLevel },
      ipAddress: req.ip,
    });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    await db.query(`DELETE FROM positions WHERE id = $1 AND company_id = $2`, [
      String(req.params.id),
      req.staff!.companyId,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const deptSchema = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(10),
  leadName: z.string().max(80).optional(),
});

router.post("/departments", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const parsed = deptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid department payload" });
      return;
    }
    const d = parsed.data;
    const id = `dept_${crypto.randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO departments (id, company_id, name, code, lead_name, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, req.staff!.companyId, d.name.trim(), d.code.trim().toUpperCase(), d.leadName?.trim() || null, new Date().toISOString()]
    );
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

export default router;
