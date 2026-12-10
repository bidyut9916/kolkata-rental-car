import { config } from "dotenv";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { z } from "zod";
import { serverEnvSchema } from "../src/lib/env-schema";

config({ path: ".env.local" });
const env = serverEnvSchema.parse(process.env);

type D1Result = {
  success: boolean;
  errors?: { message?: string }[];
  result?: { results?: Record<string, unknown>[] }[];
};

const emailSchema = z.string().trim().email().max(254);

async function postD1(body: { sql: string; params?: unknown[] } | { batch: { sql: string; params?: unknown[] }[] }) {
  if (!env.CF_ACCOUNT_ID || !env.CF_D1_DATABASE_ID || !env.CF_API_TOKEN) {
    throw new Error("Set CF_ACCOUNT_ID, CF_D1_DATABASE_ID, and CF_API_TOKEN before running the 2FA reset.");
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.CF_D1_DATABASE_ID}/query`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.CF_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Cloudflare D1 request failed with status ${response.status}.`);

  const result = (await response.json()) as D1Result;
  if (!result.success) throw new Error(result.errors?.[0]?.message ?? "Cloudflare D1 query failed.");
  return result;
}

async function query(sql: string, params: unknown[] = []) {
  const result = await postD1({ sql, params });
  return result.result?.[0]?.results ?? [];
}

async function resetTwoFactor(email: string) {
  const [target] = await query(
    "SELECT id, role, two_factor_enabled FROM user WHERE lower(email) = lower(?) LIMIT 1",
    [email],
  );
  if (!target || typeof target.id !== "string") throw new Error("No admin account matches that email.");
  if (target.role !== "owner" && target.role !== "developer") {
    throw new Error("The matching account is not an owner or developer admin.");
  }

  const [twoFactorEnabled, userId] = [target.two_factor_enabled, target.id];
  if (twoFactorEnabled !== 1 && twoFactorEnabled !== true) {
    throw new Error("Two-factor authentication is already disabled for this account.");
  }

  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("Run this command in an interactive terminal to confirm the reset.");
  }

  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    const confirmation = await terminal.question(`Type RESET ${email} to disable 2FA and revoke sessions: `);
    if (confirmation !== `RESET ${email}`) {
      process.stdout.write("2FA reset cancelled.\n");
      return false;
    }
  } finally {
    terminal.close();
  }

  await postD1({
    batch: [
      {
        sql: "UPDATE user SET two_factor_enabled = 0 WHERE id = ? AND role IN ('owner', 'developer')",
        params: [userId],
      },
      { sql: "DELETE FROM session WHERE user_id = ?", params: [userId] },
      { sql: "DELETE FROM two_factor WHERE user_id = ?", params: [userId] },
    ],
  });

  process.stdout.write("2FA was disabled and existing sessions were revoked. Re-enroll using the admin setup flow.\n");
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    throw new Error("Usage: pnpm admin:reset-2fa <email>");
  }

  const parsedEmail = emailSchema.safeParse(args[0]);
  if (!parsedEmail.success) throw new Error("Provide a valid admin email address.");

  const email = parsedEmail.data.toLowerCase();
  await resetTwoFactor(email);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "2FA reset failed."}\n`);
  process.exitCode = 1;
});
