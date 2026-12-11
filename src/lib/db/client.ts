import Database from "better-sqlite3";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { env } from "@/lib/env";

const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.CF_D1_DATABASE_ID}/query`;

function openLocalWranglerD1() {
  const stateDirectory = resolve(process.cwd(), ".wrangler/state/v3/d1/miniflare-D1DatabaseObject");
  const databaseFiles = readdirSync(stateDirectory).filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite");
  if (databaseFiles.length !== 1) {
    throw new Error("Expected exactly one local Wrangler D1 database. Apply migrations with `pnpm db:migrate:local` first.");
  }
  return new Database(join(stateDirectory, databaseFiles[0]!));
}

const localDatabase = process.env.NODE_ENV === "production" ? null : openLocalWranglerD1();

export type D1BatchStatement = { sql: string; params: unknown[]; returnsRows?: boolean };
export type D1BatchResult = { rows: Record<string, unknown>[] };

/** Executes a related set of writes as one SQLite/D1 transaction. */
export async function runD1AtomicBatch(statements: D1BatchStatement[]): Promise<D1BatchResult[]> {
  if (statements.length === 0) return [];
  const database = localDatabase;
  if (database) {
    const runBatch = database.transaction(() => statements.map(({ sql, params, returnsRows }) => {
      const statement = database.prepare(sql);
      if (!returnsRows) {
        statement.run(...params);
        return { rows: [] };
      }
      return { rows: statement.all(...params) as Record<string, unknown>[] };
    }));
    return runBatch();
  }

  if (!env.CF_ACCOUNT_ID || !env.CF_D1_DATABASE_ID || !env.CF_API_TOKEN) {
    throw new Error("Cloudflare D1 environment is not configured.");
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.CF_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ batch: statements.map(({ sql, params }) => ({ sql, params })) }),
  });
  if (!response.ok) throw new Error(`D1 batch request failed (${response.status}).`);
  const payload: {
    success: boolean;
    errors?: { message?: string }[];
    result?: { success?: boolean; results?: Record<string, unknown>[]; errors?: { message?: string }[] }[];
  } = await response.json();
  if (!payload.success || payload.result?.some((result) => result.success === false)) {
    const batchError = payload.result?.flatMap((result) => result.errors ?? []).find((error) => error.message)?.message;
    throw new Error(batchError ?? payload.errors?.[0]?.message ?? "D1 batch failed.");
  }
  return (payload.result ?? []).map((result) => ({ rows: result.results ?? [] }));
}

export const db = drizzle(async (sql, params, method) => {
  if (localDatabase) {
    const statement = localDatabase.prepare(sql);
    if (method === "run") {
      statement.run(...params);
      return { rows: [] };
    }
    const resultRows = statement.raw(true).all(...params) as unknown[][];
    return { rows: method === "get" ? resultRows[0] ?? [] : resultRows };
  }

  if (!env.CF_ACCOUNT_ID || !env.CF_D1_DATABASE_ID || !env.CF_API_TOKEN) {
    throw new Error("Cloudflare D1 environment is not configured.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.CF_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql, params }),
  });
  if (!response.ok) throw new Error(`D1 request failed (${response.status}).`);
  const payload: { success: boolean; errors?: { message?: string }[]; result?: { results?: Record<string, unknown>[] }[] } = await response.json();
  if (!payload.success) throw new Error(payload.errors?.[0]?.message ?? "D1 query failed.");
  const resultRows = (payload.result?.[0]?.results ?? []).map((row) => Object.values(row));
  if (method === "get") return { rows: resultRows[0] ?? [] };
  if (method === "run") return { rows: [] };
  return { rows: resultRows };
});
