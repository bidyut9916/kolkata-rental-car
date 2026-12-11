export function bookingOverlapGuard(input: {
  carId: string;
  startAt: number;
  endAt: number;
  now: number;
  bufferMs: number;
}) {
  return {
    sql: `NOT EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.car_id = ?
        AND b.status IN ('pending', 'awaiting_verification', 'awaiting_payment', 'confirmed', 'vehicle_handed_over', 'ongoing')
        AND (b.status NOT IN ('pending', 'awaiting_verification', 'awaiting_payment') OR b.hold_expires_at IS NULL OR b.hold_expires_at > ?)
        AND b.start_at < ? AND b.end_at > ?
    )`,
    params: [input.carId, input.now, input.endAt + input.bufferMs, input.startAt - input.bufferMs],
  };
}
