import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

export type DbMode = "postgres" | "sqlite";

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  mode: DbMode;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  exec(sql: string): Promise<void>;
}

let pgPool: Pool | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let sqliteDb: any = null;

function convertPgPlaceholdersToSqlite(sql: string): string {
  return sql.replace(/\$\d+/g, "?");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getSqlite(): Promise<any> {
  if (!sqliteDb) {
    let DatabaseSync: new (path: string) => unknown;
    try {
      const mod = await import("node:sqlite");
      DatabaseSync = mod.DatabaseSync;
    } catch {
      throw new Error(
        "Database not configured: set DATABASE_URL (PostgreSQL / Neon / Supabase) in Vercel Environment Variables."
      );
    }
    const baseDir = process.env.VERCEL ? "/tmp" : path.resolve(process.cwd(), "data");
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    const dbPath = path.join(baseDir, "eugine-payroll.db");
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec("PRAGMA journal_mode = WAL;");
    sqliteDb.exec("PRAGMA foreign_keys = ON;");
  }
  return sqliteDb;
}

function getPgConnectionString(): string | undefined {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL_POSTGRES_URL,
  ];
  return candidates.find((v) => typeof v === "string" && v.trim().length > 0)?.trim();
}

function getPgPool(): Pool {
  if (!pgPool) {
    const connectionString = getPgConnectionString();
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }
    pgPool = new Pool({
      connectionString,
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
      max: 10,
    });
  }
  return pgPool;
}

export function getDbMode(): DbMode {
  return getPgConnectionString() ? "postgres" : "sqlite";
}

export const db: DbClient = {
  get mode() {
    return getDbMode();
  },

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    if (getDbMode() === "postgres") {
      const res = await getPgPool().query(sql, params);
      return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
    }

    const sqlite = await getSqlite();
    const converted = convertPgPlaceholdersToSqlite(sql);
    const trimmed = converted.trim().toUpperCase();
    const stmt = sqlite.prepare(converted);
    const bindParams = params.map((p) => {
      if (p === undefined) return null;
      if (typeof p === "boolean") return p ? 1 : 0;
      return p;
    });

    if (trimmed.startsWith("SELECT") || trimmed.includes("RETURNING")) {
      const rows = stmt.all(...bindParams) as T[];
      return { rows, rowCount: rows.length };
    }

    const info = stmt.run(...bindParams);
    return { rows: [], rowCount: Number(info.changes ?? 0) };
  },

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const res = await this.query<T>(sql, params);
    return res.rows[0] ?? null;
  },

  async exec(sql: string): Promise<void> {
    if (getDbMode() === "postgres") {
      await getPgPool().query(sql);
      return;
    }
    const sqlite = await getSqlite();
    sqlite.exec(sql);
  },
};
