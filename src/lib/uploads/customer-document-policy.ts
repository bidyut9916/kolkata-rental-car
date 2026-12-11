export const MAX_CUSTOMER_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const CUSTOMER_DOCUMENT_TYPES = [
  "aadhaar_front",
  "aadhaar_back",
  "licence_front",
  "licence_back",
  "selfie",
] as const;
export type CustomerDocumentType = (typeof CUSTOMER_DOCUMENT_TYPES)[number];
export const CUSTOMER_DOCUMENT_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;
export type CustomerDocumentContentType = (typeof CUSTOMER_DOCUMENT_CONTENT_TYPES)[number];
export type VerifiedCustomerDocument = {
  documentType: CustomerDocumentType;
  objectKey: string;
  mime: CustomerDocumentContentType;
  sizeBytes: number;
};

export function detectCustomerDocumentContentType(bytes: Uint8Array): CustomerDocumentContentType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte)) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-") return "application/pdf";
  return null;
}

export function isCustomerDocumentSignatureValid(contentType: CustomerDocumentContentType, bytes: Uint8Array) {
  return detectCustomerDocumentContentType(bytes) === contentType;
}
