import { describe, expect, it } from "vitest";
import { createCarSchema } from "@/lib/cars/car-validation";

const validCar = {
  name: "City Hatchback", brand: "Honda", model: "Jazz", mainImageUrl: "https://demo.public.blob.vercel-storage.com/admin-media/cars/123e4567-e89b-12d3-a456-426614174000.webp",
  additionalImageUrls: [], dailyRate: 2500, mileageKmpl: 18, fuelType: "Petrol", transmission: "Manual", seats: 5, ac: true,
  bodyType: "Hatchback", description: "Comfortable city car.", features: ["Bluetooth"], registrationNo: "WB-01-AB-1234", displayOrder: 0, isActive: true,
};

describe("create car input validation", () => {
  it("accepts a valid integer-rate car with a Vercel Blob image", () => {
    expect(createCarSchema.safeParse(validCar).success).toBe(true);
  });

  it("rejects float rates, non-Blob images, unsupported fuel and too many images", () => {
    expect(createCarSchema.safeParse({ ...validCar, dailyRate: 2500.5 }).success).toBe(false);
    expect(createCarSchema.safeParse({ ...validCar, mainImageUrl: "https://example.com/car.webp" }).success).toBe(false);
    expect(createCarSchema.safeParse({ ...validCar, fuelType: "Hydrogen" }).success).toBe(false);
    expect(createCarSchema.safeParse({ ...validCar, additionalImageUrls: Array.from({ length: 11 }, () => validCar.mainImageUrl) }).success).toBe(false);
  });
});
