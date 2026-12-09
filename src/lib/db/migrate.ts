import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { config } from "dotenv";
import { serverEnvSchema } from "../env-schema";

config({ path: ".env.local" });
const env = serverEnvSchema.parse(process.env);

type D1Result = {
  success: boolean;
  errors?: { message?: string }[];
  result?: { results?: Record<string, unknown>[] }[];
};

const migrationDirectory = join(process.cwd(), "src/lib/db/migrations");
const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.CF_D1_DATABASE_ID}/query`;

async function query(sql: string, params: unknown[] = []) {
  if (!env.CF_ACCOUNT_ID || !env.CF_D1_DATABASE_ID || !env.CF_API_TOKEN) {
    throw new Error("Set CF_ACCOUNT_ID, CF_D1_DATABASE_ID, and CF_API_TOKEN before running migrations.");
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql, params }),
  });
  if (!response.ok) throw new Error(`Cloudflare D1 request failed with status ${response.status}.`);
  const result = (await response.json()) as D1Result;
  if (!result.success) throw new Error(result.errors?.[0]?.message ?? "Cloudflare D1 query failed.");
  return result.result?.[0]?.results ?? [];
}

async function main() {
  const journalPath = join(migrationDirectory, "meta", "_journal.json");
  let journal: { entries: { tag: string; when: number }[] };
  try {
    journal = JSON.parse(await readFile(journalPath, "utf8")) as typeof journal;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      process.stdout.write("No Drizzle migrations to apply.\n");
      return;
    }
    throw error;
  }

  const entries = [...journal.entries].sort((a, b) => a.when - b.when);
  if (entries.length === 0) {
    process.stdout.write("No Drizzle migrations to apply.\n");
    return;
  }

  await query(
    "CREATE TABLE IF NOT EXISTS __drizzle_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)",
  );

  for (const entry of entries) {
    const filename = `${entry.tag}.sql`;
    const sql = await readFile(join(migrationDirectory, filename), "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");
    const existing = await query("SELECT id FROM __drizzle_migrations WHERE hash = ? LIMIT 1", [hash]);
    if (existing.length) continue;

    for (const statement of sql.split(/-->\s*statement-breakpoint\s*/i).map((part) => part.trim()).filter(Boolean)) {
      await query(statement);
    }
    await query("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)", [hash, entry.when]);
    process.stdout.write(`Applied ${filename}\n`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Migration failed."}\n`);
  process.exitCode = 1;
});
