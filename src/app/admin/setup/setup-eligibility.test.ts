import { describe, expect, it } from "vitest";
import { isInitialSetupAllowed } from "./setup-eligibility";

describe("initial admin setup availability", () => {
  it("allows setup only when the database is empty and a setup token is configured", () => {
    expect(isInitialSetupAllowed(0, true)).toBe(true);
  });

  it("disables first-admin setup after any account exists", () => {
    expect(isInitialSetupAllowed(1, true)).toBe(false);
    expect(isInitialSetupAllowed(2, true)).toBe(false);
  });

  it("does not expose setup when the token is missing", () => {
    expect(isInitialSetupAllowed(0, false)).toBe(false);
  });
});
