import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";
import {
  CUSTOMER_DOCUMENT_CONTENT_TYPES,
  MAX_CUSTOMER_DOCUMENT_BYTES,
  detectCustomerDocumentContentType,
  type CustomerDocumentContentType,
  type CustomerDocumentType,
} from "./customer-document-policy";

export { CUSTOMER_DOCUMENT_TYPES, MAX_CUSTOMER_DOCUMENT_BYTES } from "./customer-document-policy";
export type { CustomerDocumentContentType, CustomerDocumentType } from "./customer-document-policy";
export const BOOKING_UPLOAD_SESSION_COOKIE = "booking_upload_session";

const extensionByContentType: Record<CustomerDocumentContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const uploadSessionLifetimeSeconds = 24 * 60 * 60;
let s3Client: S3Client | undefined;

function getS3Client() {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) {
    throw new Error("Private document storage is not configured.");
  }
  s3Client ??= new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
  return s3Client;
}

function getSessionSecret() {
  if (!env.BOOKING_SESSION_SECRET) throw new Error("Booking upload sessions are not configured.");
  return env.BOOKING_SESSION_SECRET;
}

function sessionSignature(sessionId: string, expiresAt: number) {
  return createHmac("sha256", getSessionSecret()).update(`${sessionId}.${expiresAt}`).digest("base64url");
}

export function createBookingUploadSession(nowSeconds = Math.floor(Date.now() / 1000)) {
  const sessionId = randomUUID();
  const expiresAt = nowSeconds + uploadSessionLifetimeSeconds;
  return {
    sessionId,
    cookieValue: `${sessionId}.${expiresAt}.${sessionSignature(sessionId, expiresAt)}`,
    expiresAt,
  };
}

export function verifyBookingUploadSession(cookieValue: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!cookieValue) return null;
  const match = /^([0-9a-f-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})$/i.exec(cookieValue);
  if (!match) return null;
  const [, sessionId, expiresAtValue, signature] = match;
  const expiresAt = Number(expiresAtValue);
  if (!sessionId || !signature || !Number.isSafeInteger(expiresAt) || expiresAt <= nowSeconds) return null;

  const expected = Buffer.from(sessionSignature(sessionId, expiresAt), "base64url");
  const supplied = Buffer.from(signature, "base64url");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  return { sessionId, expiresAt };
}

export async function createCustomerDocumentUpload(input: {
  sessionId: string;
  documentType: CustomerDocumentType;
  contentType: CustomerDocumentContentType;
  size: number;
}) {
  if (!Number.isSafeInteger(input.size) || input.size < 1 || input.size > MAX_CUSTOMER_DOCUMENT_BYTES) {
    throw new RangeError("Customer documents must be 5 MB or smaller.");
  }
  const extension = extensionByContentType[input.contentType];
  const objectKey = `booking-sessions/${input.sessionId}/${randomUUID()}_${input.documentType}.${extension}`;
  const putCommand = new PutObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: objectKey,
    ContentType: input.contentType,
    ContentLength: input.size,
    CacheControl: "private, no-store",
  });
  const uploadUrl = await getSignedUrl(getS3Client(), putCommand, {
    expiresIn: 300,
    signableHeaders: new Set(["content-type", "content-length", "cache-control"]),
  });
  return {
    uploadUrl,
    objectKey,
    expiresIn: 300,
    requiredHeaders: {
      "Content-Type": input.contentType,
      "Cache-Control": "private, no-store",
    },
  };
}

export async function createCustomerDocumentViewUrl(input: {
  objectKey: string;
  contentType: CustomerDocumentContentType;
}) {
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: input.objectKey,
    ResponseContentType: input.contentType,
    ResponseContentDisposition: "inline",
    ResponseCacheControl: "private, no-store, max-age=0",
  });
  const expiresIn = 120;
  const url = await getSignedUrl(getS3Client(), command, { expiresIn });
  return { url, expiresIn };
}

export async function verifyCustomerDocumentUpload(input: {
  sessionId: string;
  documentType: CustomerDocumentType;
  objectKey: string;
}) {
  const keyPattern = new RegExp(
    `^booking-sessions/${input.sessionId}/[0-9a-f-]{36}_${input.documentType}\\.(jpg|png|webp|pdf)$`,
    "i",
  );
  if (!keyPattern.test(input.objectKey)) throw new RangeError("The uploaded document does not belong to this booking session.");

  const client = getS3Client();
  const head = await client.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: input.objectKey }));
  if (!Number.isSafeInteger(head.ContentLength) || head.ContentLength! < 1 || head.ContentLength! > MAX_CUSTOMER_DOCUMENT_BYTES) {
    throw new RangeError("Customer documents must be 5 MB or smaller.");
  }
  if (!head.ContentType || !(CUSTOMER_DOCUMENT_CONTENT_TYPES as readonly string[]).includes(head.ContentType)) {
    throw new RangeError("The uploaded file type is not supported.");
  }

  const object = await client.send(new GetObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: input.objectKey,
    Range: "bytes=0-11",
  }));
  if (!object.Body) throw new RangeError("The uploaded file could not be verified.");
  const signatureBytes = await object.Body.transformToByteArray();
  const detectedType = detectCustomerDocumentContentType(signatureBytes);
  if (detectedType !== head.ContentType) throw new RangeError("The file contents do not match the selected file type.");

  return {
    documentType: input.documentType,
    objectKey: input.objectKey,
    mime: detectedType,
    sizeBytes: head.ContentLength!,
  };
}

export async function deleteCustomerDocumentObject(objectKey: string) {
  const ownedDocumentKey = /^booking-sessions\/[0-9a-f-]{36}\/[0-9a-f-]{36}_(aadhaar_front|aadhaar_back|licence_front|licence_back|selfie)\.(jpg|png|webp|pdf)$/i;
  if (!ownedDocumentKey.test(objectKey)) throw new RangeError("The object key is not a customer document managed by this site.");
  const client = getS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: objectKey }));
  try {
    await client.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: objectKey }));
    throw new Error("The customer document still exists after deletion.");
  } catch (error) {
    const statusCode = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    const errorName = (error as { name?: string }).name;
    if (statusCode === 404 || errorName === "NotFound" || errorName === "NoSuchKey") return;
    throw error;
  }
}
