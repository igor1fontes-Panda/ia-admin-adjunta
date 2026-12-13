import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const state: { clients: Row[]; orders: Row[]; deliveries: Row[] } = {
    clients: [],
    orders: [],
    deliveries: [],
  };
  const schema = {
    clients: { id: "clients.id", created_at: "clients.created_at" },
    orders: { id: "orders.id", created_at: "orders.created_at" },
    deliveryStatus: {
      id: "deliveryStatus.id",
      created_at: "deliveryStatus.created_at",
    },
  };
  const rowsFor = (table: unknown) => {
    if (table === schema.clients) return state.clients;
    if (table === schema.orders) return state.orders;
    if (table === schema.deliveryStatus) return state.deliveries;
    throw new Error("Unexpected select table");
  };
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        orderBy: () => ({
          limit: async () => rowsFor(table),
        }),
      }),
    }),
    insert: (table: unknown) => ({
      values: (value: Row) => {
        const collection = rowsFor(table);
        const row = {
          id: `test-${collection.length + 1}`,
          created_at: "2026-12-08T00:00:00.000Z",
          ...value,
        };
        if (table === schema.deliveryStatus) {
          collection.push(row);
          return Promise.resolve(row);
        }
        return {
          returning: async () => {
            collection.push(row);
            return [row];
          },
        };
      },
    }),
    update: (table: unknown) => ({
      set: (patch: Row) => ({
        where: (condition: { column: unknown; value: unknown }) => ({
          returning: async () => {
            const row = rowsFor(table).find(
              (candidate) => candidate.id === condition.value,
            );
            if (!row) return [];
            Object.assign(row, patch);
            return [row];
          },
        }),
      }),
    }),
  };
  return { state, schema, db };
});

vi.mock("../../db", () => ({
  db: mocks.db,
  readDb: mocks.db,
  isDbConfigured: true,
}));
vi.mock("../../db/schema", () => mocks.schema);
vi.mock("../../server/auth", () => ({ auth: {} }));
vi.mock("drizzle-orm", () => ({
  desc: (column: unknown) => ({ column }),
  eq: (column: unknown, value: unknown) => ({ column, value }),
}));
vi.mock("../../api/lib/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/lib/http")>();
  return {
    ...actual,
    getSessionUser: vi.fn(async () => ({
      id: "admin-1",
      email: "admin@example.com",
      name: "Test Admin",
    })),
  };
});

import clientsHandler from "../../api/clients";
import deliveriesHandler from "../../api/deliveries";
import ordersHandler from "../../api/orders";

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
    end() {
      return this;
    },
    append() {
      return this;
    },
    setHeader() {
      return this;
    },
    getHeader() {
      return undefined;
    },
  };
}

function makeRequest(
  method: string,
  body: unknown = {},
  query: Record<string, string> = {},
) {
  return { method, body, query, headers: {} };
}

beforeEach(() => {
  mocks.state.clients.length = 0;
  mocks.state.orders.length = 0;
  mocks.state.deliveries.length = 0;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("monetary API endpoint contracts", () => {
  it("serializes clients.mrr as a JSON number on GET", async () => {
    mocks.state.clients.push({
      id: "client-1",
      name: "Acme",
      email: "billing@example.com",
      plan: "starter",
      mrr: "1250.00",
      status: "active",
      created_at: "2026-12-08T00:00:00.000Z",
    });
    const res = makeResponse();

    await clientsHandler(makeRequest("GET"), res);

    expect(res.statusCode).toBe(200);
    expect((res.body as Array<{ mrr: unknown }>)[0].mrr).toBe(1250);
    expect(typeof (res.body as Array<{ mrr: unknown }>)[0].mrr).toBe("number");
  });

  it("returns a numeric MRR from client POST", async () => {
    const res = makeResponse();

    await clientsHandler(
      makeRequest("POST", {
        name: "Acme",
        email: "billing@example.com",
        plan: "starter",
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    expect((res.body as { mrr: unknown }).mrr).toBe(1250);
    expect(typeof (res.body as { mrr: unknown }).mrr).toBe("number");
  });

  it("returns a numeric MRR from client PATCH", async () => {
    mocks.state.clients.push({
      id: "client-patch",
      name: "Acme",
      email: "billing@example.com",
      plan: "starter",
      mrr: "1250.00",
      status: "active",
      created_at: "2026-12-08T00:00:00.000Z",
    });
    const res = makeResponse();

    await clientsHandler(
      makeRequest(
        "PATCH",
        { plan: "professional" },
        { id: "client-patch" },
      ),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect((res.body as { mrr: unknown }).mrr).toBe(2916);
    expect(typeof (res.body as { mrr: unknown }).mrr).toBe("number");
  });

  it("serializes orders.amount as a JSON number on GET", async () => {
    mocks.state.orders.push({
      id: "order-1",
      client_name: "Acme",
      amount: "2916.50",
      currency: "AOA",
      status: "pending",
      reference: "order-ref-1",
      created_at: "2026-12-08T00:00:00.000Z",
    });
    const res = makeResponse();

    await ordersHandler(makeRequest("GET"), res);

    expect(res.statusCode).toBe(200);
    expect((res.body as Array<{ amount: unknown }>)[0].amount).toBe(2916.5);
    expect(typeof (res.body as Array<{ amount: unknown }>)[0].amount).toBe(
      "number",
    );
  });

  it("serializes delivery_status.amount as a JSON number on GET", async () => {
    mocks.state.deliveries.push({
      id: "delivery-1",
      client_name: "Acme",
      amount: "2916.50",
      created_at: "2026-12-08T00:00:00.000Z",
    });
    const res = makeResponse();

    await deliveriesHandler(makeRequest("GET"), res);

    expect(res.statusCode).toBe(200);
    expect((res.body as Array<{ amount: unknown }>)[0].amount).toBe(2916.5);
    expect(typeof (res.body as Array<{ amount: unknown }>)[0].amount).toBe(
      "number",
    );
  });

  it(
    "returns a numeric amount from order POST and mirrors the persisted amount to delivery",
    async () => {
      const res = makeResponse();

      await ordersHandler(
        makeRequest("POST", {
          client_id: null,
          client_name: "Walk-in",
          amount: 12500,
          method: "multicaixa",
        }),
        res,
      );

      expect(res.statusCode).toBe(201);
      expect((res.body as { amount: unknown }).amount).toBe(12500);
      expect(typeof (res.body as { amount: unknown }).amount).toBe("number");
      expect(mocks.state.orders[0].amount).toBe("12500.00");
      expect(mocks.state.deliveries[0].amount).toBe("12500.00");
    },
  );

  it("rejects negative order amounts before any database write", async () => {
    const res = makeResponse();

    await ordersHandler(
      makeRequest("POST", {
        client_id: null,
        client_name: "Walk-in",
        amount: -12500,
        method: "multicaixa",
      }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(mocks.state.orders).toHaveLength(0);
    expect(mocks.state.deliveries).toHaveLength(0);
  });

  it(
    "keeps the original positive amount when an order is marked refunded",
    async () => {
      mocks.state.orders.push({
        id: "order-refund",
        client_name: "Acme",
        amount: "12500.00",
        currency: "AOA",
        status: "paid",
        reference: "order-refund-ref",
        created_at: "2026-12-08T00:00:00.000Z",
      });
      const res = makeResponse();

      await ordersHandler(
        makeRequest("PATCH", { status: "refunded" }, { id: "order-refund" }),
        res,
      );

      expect(res.statusCode).toBe(200);
      expect((res.body as { status: string; amount: unknown }).status).toBe(
        "refunded",
      );
      expect((res.body as { amount: unknown }).amount).toBe(12500);
      expect(typeof (res.body as { amount: unknown }).amount).toBe("number");
    },
  );
});
