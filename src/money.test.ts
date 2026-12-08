import { describe, expect, it } from "vitest";
import { toMoneyNumber } from "../api/lib/money";

describe("toMoneyNumber — PostgreSQL NUMERIC(12,2) API contract", () => {
  it.each([
    ["0.00", 0],
    ["1250.00", 1250],
    ["0.10", 0.1],
    ["2916.50", 2916.5],
    ["9999999999.99", 9999999999.99],
    [1234.56, 1234.56],
  ])("normalizes %s to a JSON number", (input, expected) => {
    expect(toMoneyNumber(input)).toBe(expected);
    expect(typeof toMoneyNumber(input)).toBe("number");
  });

  it.each(["-1.00", "01.00", "1.234", "10000000000.00", "NaN", "", "1e3"])(
    "rejects invalid NUMERIC(12,2) value %s",
    (input) => {
      expect(() => toMoneyNumber(input)).toThrow();
    },
  );

  it("does not concatenate decimal strings when values enter dashboard calculations", () => {
    const normalized = ["1250.00", "2916.50"].map(toMoneyNumber);
    expect(normalized.reduce((sum, amount) => sum + amount, 0)).toBe(4166.5);
  });
});
