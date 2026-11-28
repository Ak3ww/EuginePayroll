import { Router } from "express";
import { db } from "../db/index.js";
import { requireRole, requireStaff } from "../middleware/auth.js";
import { writeAuditLog } from "../middleware/security.js";

const router = Router();
router.use(requireStaff);

router.get("/", async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT x.*, e.full_name, e.employee_code, d.name AS department_name
       FROM expense_claims x
       JOIN employees e ON e.id = x.employee_id
       LEFT JOIN departments d ON d.id = e.department_id
       WHERE x.company_id = $1
       ORDER BY x.created_at DESC`,
      [req.staff!.companyId]
    );
    res.json({ expenses: rows });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/approve", requireRole("owner", "hr"), async (req, res, next) => {
  try {
    const status = req.body?.status === "rejected" ? "rejected" : "approved";
    await db.query(
      `UPDATE expense_claims SET status = $1, hr_approved_by = $2 WHERE id = $3 AND company_id = $4`,
      [status, req.staff!.sub, req.params.id, req.staff!.companyId]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: `expense.${status}`,
      targetType: "expense_claim",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/pay", requireRole("owner", "finance"), async (req, res, next) => {
  try {
    await db.query(
      `UPDATE expense_claims SET status = 'paid', paid_by = $1 WHERE id = $2 AND company_id = $3 AND status = 'approved'`,
      [req.staff!.sub, req.params.id, req.staff!.companyId]
    );
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "payroll.expense_paid",
      targetType: "expense_claim",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
