import "server-only";

import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { list } from "@vercel/blob";
import { env } from "@/lib/env";
import { addObjectSize, makeStorageMetric, type StorageMetric, type StorageService } from "@/lib/storage/storage-metric-core";

const GIB = 1024 ** 3;
const fallbackLimits = { r2: 10, d1: 5, blob: 1 } satisfies Record<StorageService, number>;

function byteLimit(service: StorageService) {
  const configured = service === "r2" ? env.R2_FREE_LIMIT_GB : service === "d1" ? env.D1_FREE_LIMIT_GB : env.BLOB_LIMIT_GB;
  const limit = Math.floor((configured ?? fallbackLimits[service]) * GIB);
  if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error(`${service} storage limit is invalid.`);
  return limit;
}

async function collectR2(checkedAt: number): Promise<StorageMetric> {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) throw new Error("R2 storage is not configured.");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
  let usedBytes = 0;
  let objectCount = 0;
  let continuationToken: string | undefined;
  try {
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, ContinuationToken: continuationToken }));
      for (const object of page.Contents ?? []) {
        const size = object.Size ?? 0;
        usedBytes = addObjectSize(usedBytes, size);
        objectCount += 1;
        if (!Number.isSafeInteger(objectCount)) throw new Error("R2 returned an invalid object count.");
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
      if (page.IsTruncated && !continuationToken) throw new Error("R2 pagination did not return a continuation token.");
    } while (continuationToken);
  } finally {
    client.destroy();
  }
  return makeStorageMetric("r2", usedBytes, byteLimit("r2"), objectCount, checkedAt);
}

type D1Result = { success?: boolean; results?: Record<string, unknown>[]; errors?: { message?: string }[] };
type D1Response = { success?: boolean; result?: D1Result[] | (D1Result & { file_size?: number }); errors?: { message?: string }[] };

function d1Results(payload: D1Response): D1Result[] {
  if (Array.isArray(payload.result)) return payload.result;
  return payload.result ? [payload.result] : [];
}

async function d1Request(url: string, body?: unknown): Promise<D1Response> {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Cloudflare D1 request failed (${response.status}).`);
  const payload = await response.json() as D1Response;
  if (!payload.success || d1Results(payload).some((result) => result.success === false)) {
    throw new Error(payload.errors?.[0]?.message ?? "Cloudflare D1 returned an error.");
  }
  return payload;
}

async function collectD1(checkedAt: number): Promise<StorageMetric> {
  if (!env.CF_ACCOUNT_ID || !env.CF_D1_DATABASE_ID || !env.CF_API_TOKEN) throw new Error("D1 storage is not configured.");
  const base = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.CF_D1_DATABASE_ID}`;
  const [database, tableList] = await Promise.all([
    d1Request(base),
    d1Request(`${base}/query`, { sql: "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'" }),
  ]);
  const details = d1Results(database)[0] as (D1Result & { file_size?: number }) | undefined;
  const usedBytes = details?.file_size;
  if (typeof usedBytes !== "number" || !Number.isSafeInteger(usedBytes) || usedBytes < 0) throw new Error("Cloudflare D1 did not return a valid database size.");
  const tables = (d1Results(tableList)[0]?.results ?? []).map((row) => row.name).filter((name): name is string => typeof name === "string");
  const statements = tables.map((name) => ({
    sql: `SELECT COUNT(*) AS row_count FROM "${name.replaceAll('"', '""')}"`,
    params: [],
  }));
  const rowCounts = statements.length ? await d1Request(`${base}/query`, { batch: statements }) : { result: [] };
  const objectCount = d1Results(rowCounts).reduce((total, result) => {
    const count = result.results?.[0]?.row_count;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) throw new Error("Cloudflare D1 returned an invalid row count.");
    return addObjectSize(total, count);
  }, 0);
  return makeStorageMetric("d1", usedBytes, byteLimit("d1"), objectCount, checkedAt);
}

async function collectBlob(checkedAt: number): Promise<StorageMetric> {
  if (!env.BLOB_READ_WRITE_TOKEN) throw new Error("Vercel Blob storage is not configured.");
  let usedBytes = 0;
  let objectCount = 0;
  let cursor: string | undefined;
  do {
    const page = await list({ token: env.BLOB_READ_WRITE_TOKEN, ...(cursor ? { cursor } : {}) });
    for (const blob of page.blobs) {
      usedBytes = addObjectSize(usedBytes, blob.size);
      objectCount += 1;
      if (!Number.isSafeInteger(objectCount)) throw new Error("Vercel Blob returned an invalid object count.");
    }
    cursor = page.hasMore ? page.cursor : undefined;
    if (page.hasMore && !cursor) throw new Error("Vercel Blob pagination did not return a cursor.");
  } while (cursor);
  return makeStorageMetric("blob", usedBytes, byteLimit("blob"), objectCount, checkedAt);
}

export async function collectStorageMetrics(checkedAt = new Date().getTime()): Promise<StorageMetric[]> {
  if (!Number.isSafeInteger(checkedAt) || checkedAt < 0) throw new Error("Storage metric timestamp is invalid.");
  const [r2, d1, blob] = await Promise.all([collectR2(checkedAt), collectD1(checkedAt), collectBlob(checkedAt)]);
  return [r2, d1, blob];
}
