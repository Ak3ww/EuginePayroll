import type { NextFunction, Request, Response } from "express";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import { db } from "../db/index.js";

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please wait 15 minutes before trying again." },
});

export const apiRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Rate limit exceeded. Please slow down." },
});

export async function writeAuditLog(params: {
  companyId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await db.query(
      `INSERT INTO audit_logs (
        id, company_id, actor_id, actor_name, actor_role, action,
        target_type, target_id, metadata_json, ip_address, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        `aud_${crypto.randomUUID().slice(0, 12)}`,
        params.companyId,
        params.actorId,
        params.actorName,
        params.actorRole,
        params.action,
        params.targetType ?? null,
        params.targetId ?? null,
        params.metadata ? JSON.stringify(params.metadata) : null,
        params.ipAddress ?? null,
        new Date().toISOString(),
      ]
    );
  } catch (err) {
    console.error("[audit] failed to write audit log:", err);
  }
}

export function setAuthCookie(res: Response, name: string, value: string, maxAgeMs: number): void {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeMs,
    path: "/",
  });
}

export function clearAuthCookie(res: Response, name: string): void {
  res.clearCookie(name, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  console.error("[api error]", err);
  const message = err instanceof Error ? err.message : "Internal server error";
  res.status(500).json({ error: process.env.NODE_ENV === "production" ? "Internal server error" : message });
}
