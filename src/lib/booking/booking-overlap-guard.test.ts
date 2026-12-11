import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { bookingOverlapGuard } from "./booking-overlap-guard";

describe("atomic booking overlap guard", () => {
  it("allows only one concurrent booking for the same car and dates", async () => {
    const database = new Database(":memory:");
    database.exec(`CREATE TABLE bookings (
      id TEXT PRIMARY KEY,
      car_id TEXT NOT NULL,
      start_at INTEGER NOT NULL,
      end_at INTEGER NOT NULL,
      status TEXT NOT NULL,
      hold_expires_at INTEGER
    )`);

    const startAt = 2_000_000;
    const endAt = 3_000_000;
    const guard = bookingOverlapGuard({ carId: "car-1", startAt, endAt, now: 100, bufferMs: 0 });
    const insert = database.prepare(`
      INSERT INTO bookings (id, car_id, start_at, end_at, status, hold_expires_at)
      SELECT ?, ?, ?, ?, 'pending', ?
      WHERE ${guard.sql}
      RETURNING id
    `);
    const createBooking = (id: string) => new Promise<number>((resolve, reject) => {
      setTimeout(() => {
        try {
          const transaction = database.transaction(() => insert.all(
            id, "car-1", startAt, endAt, 5_000,
            ...guard.params,
          ));
          resolve(transaction().length);
        } catch (error) {
          reject(error);
        }
      }, 0);
    });

    try {
      const results = await Promise.all([createBooking("booking-a"), createBooking("booking-b")]);
      expect(results.sort()).toEqual([0, 1]);
      expect(database.prepare("SELECT COUNT(*) AS count FROM bookings").get()).toEqual({ count: 1 });
    } finally {
      database.close();
    }
  });
});
