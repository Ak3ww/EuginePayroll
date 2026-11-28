import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireStaff, signStaffToken, type StaffRole } from "../middleware/auth.js";
import { clearAuthCookie, loginRateLimiter, setAuthCookie, writeAuditLog } from "../middleware/security.js";
import { buildOtpAuthUri, generateTotpSecret, verifyTotpToken } from "../services/totp.js";

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  totpCode: z.string().optional(),
});

router.post("/login", loginRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid email or password format" });
      return;
    }

    const { email, password, totpCode } = parsed.data;
    const user = await db.queryOne<{
      id: string;
      company_id: string;
      email: string;
      name: string;
      role: StaffRole;
      password_hash: string;
      totp_secret: string | null;
      totp_enabled: number;
      is_active: number;
    }>(`SELECT * FROM staff_users WHERE LOWER(email) = LOWER($1)`, [email.trim()]);

    if (!user || !user.is_active) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    if (user.totp_enabled && user.totp_secret) {
      if (!totpCode) {
        res.status(200).json({ requires2fa: true });
        return;
      }
      if (!verifyTotpToken(user.totp_secret, totpCode)) {
        res.status(401).json({ error: "Invalid 2FA authenticator code" });
        return;
      }
    }

    const token = signStaffToken({
      sub: user.id,
      companyId: user.company_id,
      role: user.role,
      name: user.name,
      email: user.email,
      type: "staff",
    });

    setAuthCookie(res, "emg_staff_token", token, 12 * 60 * 60 * 1000);

    await writeAuditLog({
      companyId: user.company_id,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "auth.staff_login",
      ipAddress: req.ip,
    });

    const company = await db.queryOne<{ id: string; name: string; slug: string; require_2fa: number }>(
      `SELECT id, name, slug, require_2fa FROM companies WHERE id = $1`,
      [user.company_id]
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        totpEnabled: Boolean(user.totp_enabled),
      },
      company,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", requireStaff, async (req, res) => {
  clearAuthCookie(res, "emg_staff_token");
  if (req.staff) {
    await writeAuditLog({
      companyId: req.staff.companyId,
      actorId: req.staff.sub,
      actorName: req.staff.name,
      actorRole: req.staff.role,
      action: "auth.staff_logout",
      ipAddress: req.ip,
    });
  }
  res.json({ ok: true });
});

router.get("/me", requireStaff, async (req, res, next) => {
  try {
    const staff = req.staff!;
    const user = await db.queryOne<{
      id: string;
      email: string;
      name: string;
      role: StaffRole;
      totp_enabled: number;
    }>(`SELECT id, email, name, role, totp_enabled FROM staff_users WHERE id = $1`, [staff.sub]);

    if (!user) {
      res.status(401).json({ error: "User not found" });
      return;
    }

    const company = await db.queryOne<{
      id: string;
      name: string;
      slug: string;
      npwp: string | null;
      address: string | null;
      require_2fa: number;
      working_days_per_month: number;
    }>(
      `SELECT id, name, slug, npwp, address, require_2fa, working_days_per_month FROM companies WHERE id = $1`,
      [staff.companyId]
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        totpEnabled: Boolean(user.totp_enabled),
      },
      company,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/2fa/setup", requireStaff, async (req, res, next) => {
  try {
    const staff = req.staff!;
    const secret = generateTotpSecret();
    await db.query(`UPDATE staff_users SET totp_secret = $1 WHERE id = $2`, [secret, staff.sub]);
    const otpauthUri = buildOtpAuthUri(staff.email, secret);
    res.json({ secret, otpauthUri });
  } catch (err) {
    next(err);
  }
});

router.post("/2fa/verify", requireStaff, async (req, res, next) => {
  try {
    const code = String(req.body?.code || "");
    const user = await db.queryOne<{ totp_secret: string | null }>(
      `SELECT totp_secret FROM staff_users WHERE id = $1`,
      [req.staff!.sub]
    );

    if (!user?.totp_secret || !verifyTotpToken(user.totp_secret, code)) {
      res.status(400).json({ error: "Invalid verification code" });
      return;
    }

    await db.query(`UPDATE staff_users SET totp_enabled = 1 WHERE id = $1`, [req.staff!.sub]);
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "security.2fa_enabled",
      ipAddress: req.ip,
    });
    res.json({ ok: true, totpEnabled: true });
  } catch (err) {
    next(err);
  }
});

router.post("/2fa/disable", requireStaff, async (req, res, next) => {
  try {
    await db.query(`UPDATE staff_users SET totp_enabled = 0, totp_secret = NULL WHERE id = $1`, [
      req.staff!.sub,
    ]);
    await writeAuditLog({
      companyId: req.staff!.companyId,
      actorId: req.staff!.sub,
      actorName: req.staff!.name,
      actorRole: req.staff!.role,
      action: "security.2fa_disabled",
      ipAddress: req.ip,
    });
    res.json({ ok: true, totpEnabled: false });
  } catch (err) {
    next(err);
  }
});

export default router;
