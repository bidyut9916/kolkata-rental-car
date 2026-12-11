import { describe, expect, it } from "vitest";
import { evaluateCleanupEligibility, selectCleanupCustomers, type CleanupBookingInput } from "./cleanup-eligibility";

const now = Date.UTC(2026, 11, 12);
const oldCreatedAt = Date.UTC(2023, 0, 1);

function booking(id: string, customerId: string, overrides: Partial<CleanupBookingInput> = {}): CleanupBookingInput {
  return {
    id, customerId, status: "completed", paymentStatus: "paid", amountReceived: 100, totalAmount: 100,
    startAt: oldCreatedAt, endAt: oldCreatedAt + 86_400_000, createdAt: oldCreatedAt, updatedAt: oldCreatedAt,
    ...overrides,
  };
}

describe("cleanup eligibility", () => {
  it("excludes active/upcoming, unpaid, payment-review, and recent records", () => {
    const decisions = evaluateCleanupEligibility({
      now,
      retentionMonths: 24,
      customers: [
        { id: "active", name: "Active", createdAt: oldCreatedAt },
        { id: "upcoming", name: "Upcoming", createdAt: oldCreatedAt },
        { id: "unpaid", name: "Unpaid", createdAt: oldCreatedAt },
        { id: "disputed", name: "Disputed", createdAt: oldCreatedAt },
        { id: "recent", name: "Recent", createdAt: now - 1 },
      ],
      bookings: [
        booking("b-active", "active", { status: "ongoing" }),
        booking("b-upcoming", "upcoming", { status: "scheduled", startAt: now + 1000 }),
        booking("b-unpaid", "unpaid", { paymentStatus: "partial", amountReceived: 50 }),
        booking("b-disputed", "disputed"),
      ],
      payments: [{ bookingId: "b-disputed", status: "chargeback_review" }],
    });
    expect(decisions.filter((decision) => decision.exclusionReasons.length === 0)).toEqual([]);
    expect(decisions.find((decision) => decision.customerId === "disputed")?.exclusionReasons).toContain("payment_review");
  });

  it("selects the oldest eligible records and rounds percentage options down", () => {
    const decisions = evaluateCleanupEligibility({
      now,
      retentionMonths: 24,
      customers: Array.from({ length: 11 }, (_, index) => ({
        id: `customer-${index}`,
        name: `Customer ${index}`,
        createdAt: oldCreatedAt + index,
      })),
      bookings: [],
      payments: [],
    });
    const fixed = selectCleanupCustomers(decisions, "last_10");
    const percentage = selectCleanupCustomers(decisions, "percent_20");
    expect(fixed.selectedCount).toBe(10);
    expect(fixed.selected[0]?.customerId).toBe("customer-0");
    expect(percentage.selectedCount).toBe(2);
  });
});
