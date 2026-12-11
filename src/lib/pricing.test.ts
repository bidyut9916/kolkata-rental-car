import { describe, expect, it } from "vitest";
import { calculatePrice, type PricingInput } from "./pricing";

const hour = 60 * 60 * 1000;
const baseInput: PricingInput = {
  startAt: 0,
  endAt: 24 * hour,
  dailyRate: 2_500,
  extraHourRate: 200,
  minRentalHours: 24,
  pickupLocation: { charge: 300, isFree: false },
  dropLocation: { charge: 150, isFree: false },
  selectedAddons: [],
  discountAmount: 0,
};

describe("price calculation", () => {
  it("prices an exact 24-hour rental as one full day", () => {
    expect(calculatePrice(baseInput)).toMatchObject({
      durationHours: 24,
      fullDays: 1,
      extraHours: 0,
      baseAmount: 2_500,
      totalAmount: 2_950,
    });
  });

  it("prices two days and six hours with fees, enabled add-ons, and a snapshot", () => {
    const result = calculatePrice({
      ...baseInput,
      endAt: 54 * hour,
      selectedAddons: [{ id: "seat", name: "Child Safety Seat", price: 150 }],
    });
    expect(result).toMatchObject({
      durationHours: 54,
      fullDays: 2,
      extraHours: 6,
      baseAmount: 5_000,
      extraHourAmount: 1_200,
      pickupFee: 300,
      dropFee: 150,
      addonsAmount: 150,
      totalAmount: 6_800,
      amountUnit: "whole_rupees",
    });
    expect(result.addons).toEqual([{ id: "seat", name: "Child Safety Seat", price: 150 }]);
  });

  it("caps extra-hour charges at one daily rate and discounts at the subtotal", () => {
    expect(
      calculatePrice({
        ...baseInput,
        endAt: 47 * hour,
        extraHourRate: 700,
        discountAmount: 99_999,
      }),
    ).toMatchObject({ extraHours: 23, extraHourAmount: 2_500, discountAmount: 5_450, totalAmount: 0 });
  });

  it("does not charge free locations and rounds a partial hour up", () => {
    expect(
      calculatePrice({
        ...baseInput,
        endAt: 25 * hour + 1,
        pickupLocation: { charge: 300, isFree: true },
        dropLocation: { charge: 150, isFree: true },
      }),
    ).toMatchObject({ durationHours: 26, extraHours: 2, pickupFee: 0, dropFee: 0 });
  });

  it("rejects durations below the configured minimum", () => {
    expect(() => calculatePrice({ ...baseInput, endAt: 23 * hour })).toThrow(/at least 24 hours/);
  });
});
