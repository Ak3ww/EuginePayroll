import type { NextFunction, Request, Response } from "express";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { db } from "../db/index.js";

export type StaffRole = "owner" | "hr" | "finance";

export interface StaffJwtPayload {
  sub: string;
  companyId: string;
  role: StaffRole;
  name: string;
  email: string;
  type: "staff";
}

export interface PortalEmployeeContext {
  employeeId: string;
  companyId: string;
  employeeCode: string;
  nik: string;
  fullName: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      staff?: StaffJwtPayload;
      portalEmployee?: PortalEmployeeContext;
    }
  }
}

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || "eugine-media-group-dev-secret-change-in-production-32chars";
}

export function signStaffToken(payload: StaffJwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "12h" });
}

export function verifyStaffToken(token: string): StaffJwtPayload {
  const decoded = jwt.verify(token, getJwtSecret()) as StaffJwtPayload;
  if (decoded.type !== "staff") {
    throw new Error("Invalid token type");
  }
  return decoded;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function requireStaff(req: Request, res: Response, next: NextFunction): void {
  try {
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const token = (req.cookies?.emg_staff_token as string | undefined) || bearer;

    if (!token) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    req.staff = verifyStaffToken(token);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function requireRole(...allowedRoles: StaffRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.staff) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!allowedRoles.includes(req.staff.role)) {
      res.status(403).json({
        error: "Access denied: insufficient role privileges",
        required: allowedRoles,
        current: req.staff.role,
      });
      return;
    }
    next();
  };
}

export async function requirePortalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const rawToken = (req.cookies?.emg_portal_token as string | undefined) || bearer;

    if (!rawToken) {
      res.status(401).json({ error: "Employee portal authentication required" });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const row = await db.queryOne<{
      employee_id: string;
      company_id: string;
      expires_at: string;
      revoked_at: string | null;
      employee_code: string;
      nik: string;
      full_name: string;
      email: string;
      status: string;
    }>(
      `SELECT s.employee_id, s.company_id, s.expires_at, s.revoked_at,
              e.employee_code, e.nik, e.full_name, e.email, e.status
       FROM employee_sessions s
       JOIN employees e ON e.id = s.employee_id
       WHERE s.token_hash = $1`,
      [tokenHash]
    );

    if (!row || row.revoked_at || new Date(row.expires_at) < new Date() || row.status !== "active") {
      res.status(401).json({ error: "Employee session expired or revoked" });
      return;
    }

    req.portalEmployee = {
      employeeId: row.employee_id,
      companyId: row.company_id,
      employeeCode: row.employee_code,
      nik: row.nik,
      fullName: row.full_name,
      email: row.email,
    };
    next();
  } catch {
    res.status(401).json({ error: "Invalid portal session" });
  }
}
