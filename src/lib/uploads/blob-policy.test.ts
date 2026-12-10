import { describe, expect, it } from "vitest";
import { blobTokenPayloadSchema, isAllowedMediaSignature } from "@/lib/uploads/blob-policy";

describe("public Blob media policy", () => {
  it("accepts only supported admin media categories", () => {
    expect(blobTokenPayloadSchema.safeParse({ category: "cars" }).success).toBe(true);
    expect(blobTokenPayloadSchema.safeParse({ category: "customer-documents" }).success).toBe(false);
    expect(blobTokenPayloadSchema.safeParse({ category: "cars", admin: true }).success).toBe(false);
  });

  it("checks file signatures against claimed media types", () => {
    expect(isAllowedMediaSignature("image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect(isAllowedMediaSignature("image/png", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe(false);
    expect(isAllowedMediaSignature("application/pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe(true);
  });
});
