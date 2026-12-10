// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  auth: { api: { getSession: vi.fn() } },
}));
vi.mock("@/lib/db/client", () => ({ db: { select: vi.fn() } }));

import { auth } from "@/lib/auth/server";
import { requireAdminApiSession } from "@/lib/auth/admin-guard";
import { db } from "@/lib/db/client";

const request = new Request("https://example.test/api/admin/cars", {
  headers: { cookie: "better-auth.session_token=test-session" },
});

function setDatabaseRows(identity: unknown[], factor: unknown[]) {
  const rows = [identity, factor];
  vi.mocked(db.select).mockImplementation((() => {
    const selectedRows = rows.shift() ?? [];
    const builder = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue(selectedRows),
    };
    return builder;
  }) as never);
}

function setAdminSession(twoFactorEnabled: boolean) {
  vi.mocked(auth.api.getSession).mockResolvedValue({
    user: { id: "owner-id", role: "owner", twoFactorEnabled },
  } as never);
}

describe("admin server-side authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects an admin session that has not completed two-factor authentication", async () => {
    setAdminSession(false);

    const response = await requireAdminApiSession(request);

    expect(response).toBeInstanceOf(Response);
    expect((response as Response).status).toBe(401);
    expect(db.select).not.toHaveBeenCalled();
  });

  it("rejects a session when the database does not confirm a verified TOTP factor", async () => {
    setAdminSession(true);
    setDatabaseRows(
      [{ role: "owner", twoFactorEnabled: true }],
      [{ verified: false }],
    );

    const response = await requireAdminApiSession(request);
    expect((response as Response).status).toBe(401);
  });

  it("rejects requests without an authenticated session", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null as never);

    const response = await requireAdminApiSession(request);

    expect((response as Response).status).toBe(401);
  });
});
