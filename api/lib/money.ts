/**
 * Convert PostgreSQL/Drizzle NUMERIC(12,2) values into the JSON number
 * contract consumed by the dashboard. These fields represent positive gross
 * amounts (MRR, order value and delivery value); refunds are represented by
 * order status, not a negative amount. Reject negative and malformed values.
 */
export function toMoneyNumber(value: string | number): number {
  const raw = typeof value === "number" ? String(value) : value;
  const match = /^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) throw new TypeError("Invalid NUMERIC(12,2) money value: " + raw);

  const whole = match[1];
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const cents = BigInt(whole) * 100n + BigInt(fraction || "0");
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Money value exceeds the safe integer-cent range: " + raw);
  }
  return Number(cents) / 100;
}
