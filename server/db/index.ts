import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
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
let sqliteDb: DatabaseSync | null = null;

function convertPgPlaceholdersToSqlite(sql: string): string {
  // Converts $1, $2, ... to ? for node:sqlite
  return sql.replace(/\$\d+/g, "?");
}

function getSqlite(): DatabaseSync {
  if (!sqliteDb) {
    const dataDir = path.resolve(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, "eugine-payroll.db");
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec("PRAGMA journal_mode = WAL;");
    sqliteDb.exec("PRAGMA foreign_keys = ON;");
  }
  return sqliteDb;
}

function getPgPool(): Pool {
  if (!pgPool) {
    const connectionString = process.env.DATABASE_URL;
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
  return process.env.DATABASE_URL ? "postgres" : "sqlite";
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

    const sqlite = getSqlite();
    const converted = convertPgPlaceholdersToSqlite(sql);
    const trimmed = converted.trim().toUpperCase();
    const stmt = sqlite.prepare(converted);
    const bindParams = params.map((p) => {
      if (p === undefined) return null;
      if (typeof p === "boolean") return p ? 1 : 0;
      return p;
    }) as (string | number | bigint | Uint8Array | null)[];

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
    getSqlite().exec(sql);
  },
};
