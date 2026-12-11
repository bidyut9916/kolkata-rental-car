export const CLEANUP_OPTIONS = [
  { id: "last_10", label: "Up to 10 eligible customers", kind: "fixed", amount: 10 },
  { id: "last_20", label: "Up to 20 eligible customers", kind: "fixed", amount: 20 },
  { id: "percent_20", label: "20% of eligible customers", kind: "percent", amount: 20 },
  { id: "percent_30", label: "30% of eligible customers", kind: "percent", amount: 30 },
] as const;

export type CleanupOptionId = (typeof CLEANUP_OPTIONS)[number]["id"];
export type CleanupExclusionReason = "active_or_upcoming_booking" | "unpaid_or_outstanding" | "payment_review" | "retention_window";
export type CleanupCustomerInput = { id: string; name: string; createdAt: number };
export type CleanupBookingInput = {
  id: string;
  customerId: string;
  status: string;
  paymentStatus: string;
  amountReceived: number;
  totalAmount: number;
  startAt: number;
  endAt: number;
  createdAt: number;
  updatedAt: number;
};
export type CleanupPaymentInput = { bookingId: string; status: string };

export type CleanupCustomerDecision = {
  customerId: string;
  name: string;
  lastActivityAt: number;
  bookingCount: number;
  exclusionReasons: CleanupExclusionReason[];
};

const activeStatuses = new Set(["pending", "awaiting_verification", "awaiting_payment", "confirmed", "vehicle_handed_over", "ongoing"]);
const terminalStatuses = new Set(["cancelled", "rejected", "returned", "completed"]);
const reviewPaymentPattern = /disput|chargeback|refund|review|fraud/i;

export function cleanupRetentionCutoff(now: number, retentionMonths: number) {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(retentionMonths) || retentionMonths < 1 || retentionMonths > 120) {
    throw new Error("Cleanup retention settings are invalid.");
  }
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - retentionMonths);
  return cutoff.getTime();
}

export function evaluateCleanupEligibility(input: {
  customers: CleanupCustomerInput[];
  bookings: CleanupBookingInput[];
  payments: CleanupPaymentInput[];
  now: number;
  retentionMonths: number;
}): CleanupCustomerDecision[] {
  const cutoff = cleanupRetentionCutoff(input.now, input.retentionMonths);
  const paymentsByBooking = new Map<string, string[]>();
  for (const payment of input.payments) paymentsByBooking.set(payment.bookingId, [...(paymentsByBooking.get(payment.bookingId) ?? []), payment.status]);
  const bookingsByCustomer = new Map<string, CleanupBookingInput[]>();
  for (const booking of input.bookings) bookingsByCustomer.set(booking.customerId, [...(bookingsByCustomer.get(booking.customerId) ?? []), booking]);

  return input.customers.map((customer) => {
    const customerBookings = bookingsByCustomer.get(customer.id) ?? [];
    const reasons = new Set<CleanupExclusionReason>();
    let lastActivityAt = customer.createdAt;
    for (const booking of customerBookings) {
      const wasCancelled = booking.status === "cancelled" || booking.status === "rejected";
      lastActivityAt = Math.max(lastActivityAt, wasCancelled ? booking.updatedAt : booking.endAt, booking.updatedAt);
      if (activeStatuses.has(booking.status) || (booking.startAt > input.now && !terminalStatuses.has(booking.status))) {
        reasons.add("active_or_upcoming_booking");
      }
      if (booking.paymentStatus === "unpaid" || booking.paymentStatus === "partial" || booking.amountReceived < booking.totalAmount) {
        reasons.add("unpaid_or_outstanding");
      }
      if (booking.paymentStatus === "refunded" || (paymentsByBooking.get(booking.id) ?? []).some((status) => reviewPaymentPattern.test(status))) {
        reasons.add("payment_review");
      }
    }
    if (lastActivityAt > cutoff) reasons.add("retention_window");
    return {
      customerId: customer.id,
      name: customer.name,
      lastActivityAt,
      bookingCount: customerBookings.length,
      exclusionReasons: [...reasons],
    };
  });
}

export function selectCleanupCustomers(decisions: CleanupCustomerDecision[], optionId: CleanupOptionId) {
  const option = CLEANUP_OPTIONS.find(({ id }) => id === optionId);
  if (!option) throw new Error("Cleanup option is invalid.");
  const eligible = decisions.filter(({ exclusionReasons }) => exclusionReasons.length === 0)
    .sort((first, second) => first.lastActivityAt - second.lastActivityAt || first.customerId.localeCompare(second.customerId));
  const requestedCount = option.kind === "fixed" ? option.amount : Math.floor(eligible.length * option.amount / 100);
  return {
    optionId,
    eligibleCount: eligible.length,
    selectedCount: Math.min(eligible.length, requestedCount),
    selected: eligible.slice(0, requestedCount),
    excluded: decisions.filter(({ exclusionReasons }) => exclusionReasons.length > 0),
  };
}
