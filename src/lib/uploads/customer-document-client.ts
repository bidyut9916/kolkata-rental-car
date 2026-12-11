"use client";

import {
  detectCustomerDocumentContentType,
  MAX_CUSTOMER_DOCUMENT_BYTES,
  type CustomerDocumentContentType,
  type CustomerDocumentType,
  type VerifiedCustomerDocument,
} from "./customer-document-policy";

type SignedUpload = { uploadUrl: string; objectKey: string; requiredHeaders: Record<string, string> };

function isSignedUpload(value: unknown): value is SignedUpload {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return typeof result.uploadUrl === "string" && typeof result.objectKey === "string" &&
    Boolean(result.requiredHeaders) && typeof result.requiredHeaders === "object" &&
    Object.values(result.requiredHeaders as Record<string, unknown>).every((header) => typeof header === "string");
}

function readError(payload: unknown, fallback: string) {
  return payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
    ? payload.error
    : fallback;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function uploadPrivateCustomerDocument(
  documentType: CustomerDocumentType,
  file: File,
): Promise<VerifiedCustomerDocument> {
  if (file.size < 1 || file.size > MAX_CUSTOMER_DOCUMENT_BYTES) {
    throw new Error("Choose a file up to 5 MB.");
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const detectedType = detectCustomerDocumentContentType(bytes);
  if (!detectedType) throw new Error("Choose a valid JPG, PNG, WebP, or PDF document.");
  if (documentType === "selfie" && detectedType === "application/pdf") throw new Error("Choose an image captured with your camera.");
  if (file.type && file.type !== detectedType) throw new Error("The file contents do not match the selected file type.");

  const signResponse = await fetch("/api/uploads/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ documentType, contentType: detectedType, size: file.size }),
  });
  const signPayload = await readJson(signResponse);
  if (!signResponse.ok) throw new Error(readError(signPayload, "Unable to prepare this upload."));
  if (!isSignedUpload(signPayload)) throw new Error("The upload service returned an invalid response.");

  let uploadUrl: URL;
  try {
    uploadUrl = new URL(signPayload.uploadUrl);
  } catch {
    throw new Error("The upload service returned an invalid destination.");
  }
  if (uploadUrl.protocol !== "https:" || !uploadUrl.hostname.endsWith(".r2.cloudflarestorage.com")) {
    throw new Error("The upload service returned an invalid destination.");
  }

  const putResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: signPayload.requiredHeaders,
    body: file,
    mode: "cors",
  });
  if (!putResponse.ok) throw new Error("Upload failed. Please choose the file again.");

  const verifyResponse = await fetch("/api/uploads/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ documentType, objectKey: signPayload.objectKey }),
  });
  const verifyPayload = await readJson(verifyResponse);
  if (!verifyResponse.ok) throw new Error(readError(verifyPayload, "Uploaded file could not be verified."));

  if (!verifyPayload || typeof verifyPayload !== "object") throw new Error("Uploaded file details could not be verified.");
  const verified = verifyPayload as Partial<VerifiedCustomerDocument>;
  if (
    verified.documentType !== documentType ||
    verified.objectKey !== signPayload.objectKey ||
    verified.sizeBytes !== file.size ||
    typeof verified.mime !== "string" ||
    !(["image/jpeg", "image/png", "image/webp", "application/pdf"] as CustomerDocumentContentType[]).includes(verified.mime as CustomerDocumentContentType)
  ) {
    throw new Error("Uploaded file details did not match. Please choose the file again.");
  }
  return verified as VerifiedCustomerDocument;
}
