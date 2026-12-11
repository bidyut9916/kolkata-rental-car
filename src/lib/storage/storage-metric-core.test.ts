import { describe, expect, it } from "vitest";
import { addObjectSize, makeStorageMetric } from "./storage-metric-core";

describe("storage metric core", () => {
  it("safely sums integer object sizes and builds a timestamped metric", () => {
    expect(addObjectSize(100, 25)).toBe(125);
    expect(makeStorageMetric("r2", 125, 1_000, 2, 10)).toEqual({
      service: "r2", usedBytes: 125, limitBytes: 1_000, objectCount: 2, checkedAt: 10,
    });
  });

  it("rejects invalid sizes, unsafe totals, and invalid limits", () => {
    expect(() => addObjectSize(0, -1)).toThrow();
    expect(() => addObjectSize(Number.MAX_SAFE_INTEGER, 1)).toThrow();
    expect(() => makeStorageMetric("d1", 1, 0, 1, 10)).toThrow();
  });
});
