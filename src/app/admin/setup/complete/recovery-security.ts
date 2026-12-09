import "server-only";
import { createHash } from "node:crypto";

export function recoveryMarkerId(kind: "shown" | "confirmed", userId: string): string {
  const userKey = createHash("sha256").update(userId).digest("hex");
  return `admin-backup-codes-${kind}:${userKey}`;
}
