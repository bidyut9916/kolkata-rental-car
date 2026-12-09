import { drizzle } from "drizzle-orm/sqlite-proxy";
import { env } from "@/lib/env";

const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.CF_D1_DATABASE_ID}/query`;

export const db = drizzle(async (sql, params, method) => {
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
  const rows = payload.result?.[0]?.results ?? [];
  if (method === "get") return { rows: rows.slice(0, 1) };
  if (method === "run") return { rows: [] };
  return { rows };
});
