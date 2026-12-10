import "server-only";
import { randomUUID } from "node:crypto";
import { getIP } from "better-auth/api";
import { z } from "zod";
import { getVerifiedAdminSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";
import { adminAuditLog } from "@/lib/db/schema";

const auditDetailsSchema = z.record(
  z.string().min(1).max(64).regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/),
  z.union([z.string().max(200), z.number().finite(), z.boolean(), z.null()]),
).refine(
  (details) => Object.keys(details).every((key) => !/(secret|token|password|otp|code|document|aadhaar|licen[cs]e|selfie)/i.test(key)),
  "Sensitive values must not be written to the admin audit log.",
);

const auditEventSchema = z.object({
  action: z.string().trim().min(1).max(100),
  targetType: z.string().trim().min(1).max(80).optional(),
  targetId: z.string().trim().min(1).max(160).optional(),
  details: auditDetailsSchema.optional(),
});

const ipAddressOptions = {
  advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } },
};

/** Append a small, non-sensitive audit event for an authenticated, 2FA-verified admin. */
export async function recordAdminAuditEvent(
  requestHeaders: Headers,
  input: z.input<typeof auditEventSchema>,
): Promise<void> {
  const event = auditEventSchema.parse(input);
  const session = await getVerifiedAdminSession(requestHeaders);
  if (!session) throw new Error("A verified admin session is required to write an audit event.");

  const request = new Request("http://localhost", { headers: requestHeaders });
  await db.insert(adminAuditLog).values({
    id: randomUUID(),
    adminId: session.user.id,
    action: event.action,
    targetType: event.targetType ?? null,
    targetId: event.targetId ?? null,
    ip: getIP(request, ipAddressOptions) ?? null,
    detailsJson: event.details ?? null,
  });
}
