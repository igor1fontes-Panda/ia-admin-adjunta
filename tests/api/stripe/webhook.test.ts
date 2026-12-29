import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    orders: [] as Array<Record<string, any>>,
    deliveries: [] as Array<Record<string, any>>,
    activities: [] as Array<Record<string, any>>,
    queries: [] as Array<{ text: string; params: unknown[] }>,
    reset: () => {},
  };
  state.reset = () => {
    state.orders.length = 0;
    state.deliveries.length = 0;
    state.activities.length = 0;
    state.queries.length = 0;
  };

  // Emulates the single atomic SQL statement used by the webhook against
  // the neon-http client: insert order, delivery row and sale activity once.
  const sql = {
    async query(text: string, params: unknown[] = []) {
      state.queries.push({ text, params });
      const [reference, customerName, amount] = params as [string, string, string];
      let inserted = false;
      let order = state.orders.find((row) => row.reference === reference);
      if (!order) {
        order = { id: `order-${state.orders.length + 1}`, reference, client_name: customerName, amount };
        state.orders.push(order);
        inserted = true;
      }
      if (!state.deliveries.some((row) => row.order_id === order!.id)) {
        state.deliveries.push({ order_id: order.id, client_name: customerName, amount, pack: "stripe" });
      }
      if (inserted) {
        state.activities.push({ kind: "sale", message: params[4] });
      }
      return [{ id: order.id }];
    },
  };

  return {
    state,
    sql,
    constructEvent: vi.fn(),
    retrieveSetupIntent: vi.fn(),
  };
});

vi.mock("../../../db", () => ({ sql: mocks.sql, isDbConfigured: true }));
vi.mock("stripe", () => ({
  default: class StripeMock {
    webhooks = { constructEvent: mocks.constructEvent };
    setupIntents = { retrieve: mocks.retrieveSetupIntent };
  },
}));

import handler from "../../../api/stripe/webhook";

function makeRequest() {
  return {
    method: "POST",
    headers: { "stripe-signature": "test-signature" },
    async *[Symbol.asyncIterator]() {
      yield Buffer.from("{}");
    },
  };
}

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
}

function paidCheckoutEvent() {
  return {
    id: "evt_checkout_paid",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_idempotent_123",
        object: "checkout.session",
        payment_status: "paid",
        amount_total: 12500,
        currency: "eur",
        customer_details: { name: "Test Customer", email: "customer@example.com" },
      },
    },
  };
}

beforeEach(() => {
  mocks.state.reset();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test_placeholder");
  mocks.constructEvent.mockReturnValue(paidCheckoutEvent());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("Stripe checkout webhook idempotency", () => {
  it("creates one order, delivery record and sale log for repeated delivery", async () => {
    const first = makeResponse();
    const retry = makeResponse();

    await handler(makeRequest(), first);
    await handler(makeRequest(), retry);

    expect(first.statusCode).toBe(200);
    expect(retry.statusCode).toBe(200);
    expect(mocks.state.orders).toHaveLength(1);
    expect(mocks.state.deliveries).toHaveLength(1);
    expect(mocks.state.activities).toHaveLength(1);
    expect(mocks.state.queries).toHaveLength(2);
    expect(mocks.state.queries[0].text).toContain("on conflict (reference) do nothing");
  });

  it("keeps concurrent deliveries idempotent through one atomic SQL statement", async () => {
    const responses = [makeResponse(), makeResponse()];

    await Promise.all(responses.map((res) => handler(makeRequest(), res)));

    expect(responses.map((res) => res.statusCode)).toEqual([200, 200]);
    expect(mocks.state.orders).toHaveLength(1);
    expect(mocks.state.deliveries).toHaveLength(1);
    expect(mocks.state.activities).toHaveLength(1);
  });

  it("rejects an invalid signature without writing order data", async () => {
    mocks.constructEvent.mockImplementationOnce(() => {
      throw new Error("signature mismatch");
    });
    const res = makeResponse();

    await handler(makeRequest(), res);

    expect(res.statusCode).toBe(400);
    expect(mocks.state.orders).toHaveLength(0);
    expect(mocks.state.deliveries).toHaveLength(0);
    expect(mocks.state.activities).toHaveLength(0);
    expect(mocks.state.queries).toHaveLength(0);
  });
});
