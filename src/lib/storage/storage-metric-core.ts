export type StorageService = "r2" | "d1" | "blob";
export type StorageMetric = {
  service: StorageService;
  usedBytes: number;
  limitBytes: number;
  objectCount: number;
  checkedAt: number;
};

export function addObjectSize(totalBytes: number, objectSize: number) {
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 0 || !Number.isSafeInteger(objectSize) || objectSize < 0) {
    throw new Error("Storage object size must be a nonnegative safe integer.");
  }
  const next = totalBytes + objectSize;
  if (!Number.isSafeInteger(next)) throw new Error("Total storage size exceeds the supported integer range.");
  return next;
}

export function makeStorageMetric(service: StorageService, usedBytes: number, limitBytes: number, objectCount: number, checkedAt: number): StorageMetric {
  if (!Number.isSafeInteger(usedBytes) || usedBytes < 0 || !Number.isSafeInteger(limitBytes) || limitBytes <= 0 ||
    !Number.isSafeInteger(objectCount) || objectCount < 0 || !Number.isSafeInteger(checkedAt) || checkedAt < 0) {
    throw new Error("Storage metric contains an invalid value.");
  }
  return { service, usedBytes, limitBytes, objectCount, checkedAt };
}
