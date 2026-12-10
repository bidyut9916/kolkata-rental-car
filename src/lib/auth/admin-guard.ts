import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { adminRoleSchema } from "@/lib/auth/roles";
import { db } from "@/lib/db/client";
import { twoFactor, user } from "@/lib/db/schema";

/** Authoritative, uncached check for an active owner/developer session with verified TOTP. */
export async function getVerifiedAdminSession(requestHeaders: Headers) {
  try {
    const session = await auth.api.getSession({
      headers: requestHeaders,
      query: { disableCookieCache: true, disableRefresh: true },
    });
    if (!session) return null;

    const role = adminRoleSchema.safeParse(session.user.role);
    if (!role.success || !session.user.twoFactorEnabled) return null;

    const [[identity], [factor]] = await Promise.all([
      db.select({ role: user.role, twoFactorEnabled: user.twoFactorEnabled })
        .from(user)
        .where(eq(user.id, session.user.id))
        .limit(1),
      db.select({ verified: twoFactor.verified })
        .from(twoFactor)
        .where(eq(twoFactor.userId, session.user.id))
        .limit(1),
    ]);
    if (identity?.role !== role.data || identity.twoFactorEnabled !== true || factor?.verified !== true) return null;

    return session;
  } catch {
    // Fail closed on auth/database errors; do not leak infrastructure details.
    return null;
  }
}

/** Use in every protected Server Component/page and protected Server Action. */
export async function requireAdminPageSession(requestHeaders: Headers) {
  const session = await getVerifiedAdminSession(requestHeaders);
  if (!session) redirect("/admin/login");
  return session;
}

/** Use at the start of every /api/admin Route Handler before reading or changing data. */
export async function requireAdminApiSession(request: Request) {
  const session = await getVerifiedAdminSession(request.headers);
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return session;
}
