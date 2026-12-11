import { z } from "zod";

const amountSchema = z.number().int().nonnegative().safe();
const timestampSchema = z.number().int().nonnegative().safe();

export const pricingInputSchema = z
  .object({
    startAt: timestampSchema,
    endAt: timestampSchema,
    dailyRate: amountSchema,
    extraHourRate: amountSchema,
    extraHourCapRule: z.enum(["daily_rate", "uncapped"]).default("daily_rate"),
    minRentalHours: z.number().int().positive().safe(),
    pickupLocation: z.object({ charge: amountSchema, isFree: z.boolean() }).strict(),
    dropLocation: z.object({ charge: amountSchema, isFree: z.boolean() }).strict(),
    selectedAddons: z
      .array(z.object({ id: z.string().min(1), name: z.string().min(1), price: amountSchema }).strict())
      .default([]),
    discountAmount: amountSchema.default(0),
  })
  .strict()
  .refine((input) => input.endAt > input.startAt, {
    message: "End time must be after start time",
    path: ["endAt"],
  })
  .refine(
    (input) => new Set(input.selectedAddons.map((addon) => addon.id)).size === input.selectedAddons.length,
    { message: "An add-on can only be selected once", path: ["selectedAddons"] },
  );

export type PricingInput = z.input<typeof pricingInputSchema>;

export type PriceSnapshot = {
  currency: "INR";
  amountUnit: "whole_rupees";
  durationHours: number;
  fullDays: number;
  extraHours: number;
  dailyRate: number;
  extraHourRate: number;
  extraHourCapRule: "daily_rate" | "uncapped";
  baseAmount: number;
  extraHourAmount: number;
  pickupFee: number;
  dropFee: number;
  addons: Array<{ id: string; name: string; price: number }>;
  addonsAmount: number;
  discountAmount: number;
  totalAmount: number;
};

export type PriceCalculation = PriceSnapshot;

/** Calculates a quote from server-loaded rates. All money amounts are whole rupees. */
export function calculatePrice(input: PricingInput): PriceCalculation {
  const data = pricingInputSchema.parse(input);
  const hourMs = 60 * 60 * 1000;
  // Partial hours are charged as a full extra hour; exact-hour durations remain unchanged.
  const durationHours = Math.ceil((data.endAt - data.startAt) / hourMs);
  if (durationHours < data.minRentalHours) {
    throw new RangeError(`Rental must be at least ${data.minRentalHours} hours`);
  }

  const fullDays = Math.floor(durationHours / 24);
  const extraHours = durationHours - fullDays * 24;
  const baseAmount = safeAmount(data.dailyRate * fullDays, "base amount");
  const rawExtraHourAmount = data.extraHourRate * extraHours;
  const extraHourAmount = safeAmount(
    data.extraHourCapRule === "daily_rate" ? Math.min(rawExtraHourAmount, data.dailyRate) : rawExtraHourAmount,
    "extra-hour amount",
  );
  const pickupFee = data.pickupLocation.isFree ? 0 : data.pickupLocation.charge;
  const dropFee = data.dropLocation.isFree ? 0 : data.dropLocation.charge;
  const addons = data.selectedAddons.map(({ id, name, price }) => ({ id, name, price }));
  const addonsAmount = safeAmount(addons.reduce((sum, addon) => sum + addon.price, 0), "add-ons amount");
  const subtotal = safeAmount(baseAmount + extraHourAmount + pickupFee + dropFee + addonsAmount, "subtotal");
  const discountAmount = Math.min(data.discountAmount, subtotal);
  const totalAmount = subtotal - discountAmount;

  return {
    currency: "INR",
    amountUnit: "whole_rupees",
    durationHours,
    fullDays,
    extraHours,
    dailyRate: data.dailyRate,
    extraHourRate: data.extraHourRate,
    extraHourCapRule: data.extraHourCapRule,
    baseAmount,
    extraHourAmount,
    pickupFee,
    dropFee,
    addons,
    addonsAmount,
    discountAmount,
    totalAmount,
  };
}

function safeAmount(amount: number, label: string): number {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`${label} exceeds the supported whole-rupee range`);
  }
  return amount;
}
