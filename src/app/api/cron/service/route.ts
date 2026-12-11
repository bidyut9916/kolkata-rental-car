import { and, inArray, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { serviceBlocks } from "@/lib/db/schema";
import { authorizeCronRequest } from "@/lib/cron/authorization";

const noStoreHeaders = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const authorization = authorizeCronRequest(request);
  if (authorization === "not_configured") {
    return NextResponse.json({ error: "Cron authentication is not configured." }, { status: 503, headers: noStoreHeaders });
  }
  if (authorization !== "authorized") {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: noStoreHeaders });
  }

  const now = new Date().getTime();
  try {
    const expired = await db.update(serviceBlocks)
      .set({ status: "ended" })
      .where(and(
        inArray(serviceBlocks.status, ["scheduled", "active"]),
        lte(serviceBlocks.endAt, now),
      ))
      .returning({ id: serviceBlocks.id });

    revalidatePath("/admin/no-service");
    revalidatePath("/admin");
    return NextResponse.json({ ended: expired.length }, { headers: noStoreHeaders });
  } catch {
    return NextResponse.json({ error: "Expired service periods could not be updated." }, { status: 500, headers: noStoreHeaders });
  }
}
