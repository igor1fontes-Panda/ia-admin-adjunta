/**
 * Stripe webhook — records paid orders in Neon Postgres (Drizzle).
 *
 * Paid checkouts create an order and register the pack for delivery QA in a
 * single atomic SQL statement (the neon-http driver has no interactive
 * transactions). The unique reference makes retries idempotent.
 */
import Stripe from "stripe";
import { isDbConfigured, sql as neonClient } from "../../db";

function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured.");
  return new Stripe(key);
}

export const config = { api: { bodyParser: false } };

async function rawBody(req: any): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function getSignature(req: any): string | undefined {
  const value = req.headers["stripe-signature"];
  return Array.isArray(value) ? value[0] : value;
}

function isMinimalResource(value: unknown): value is { id: string; object?: string } {
  if (!value || typeof value !== "object") return false;
  const resource = value as { id?: unknown; object?: unknown };
  return typeof resource.id === "string" && (resource.object === undefined || typeof resource.object === "string");
}

async function hydrateEventResource(event: Stripe.Event): Promise<Stripe.Event["data"]["object"]> {
  const resource = event.data.object;
  if (!isMinimalResource(resource)) return resource;

  if (event.type.startsWith("setup_intent.")) {
    return stripeClient().setupIntents.retrieve(resource.id);
  }

  return resource;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ error: "Stripe webhook is not configured." });
  }
  if (!isDbConfigured || !neonClient) {
    return res.status(503).json({ error: "Order database is not configured." });
  }

  let event: Stripe.Event;
  try {
    const payload = await rawBody(req);
    const signature = getSignature(req);
    if (!signature) throw new Error("Missing stripe-signature header.");
    event = stripeClient().webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return res.status(400).json({ error: "Invalid Stripe webhook signature." });
  }

  if (event.type.startsWith("setup_intent.")) {
    await hydrateEventResource(event);
    return res.status(200).json({ received: true });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = (await hydrateEventResource(event)) as Stripe.Checkout.Session;
    if (session.payment_status !== "paid" && event.type === "checkout.session.completed") {
      return res.status(200).json({ received: true });
    }

    const amount = ((session.amount_total || 0) / 100).toFixed(2);
    const customerName = session.customer_details?.name || session.customer_details?.email || "Stripe customer";
    const currency = session.currency?.toUpperCase() || "EUR";

    const activityMessage = `Stripe: paid order ${session.id} from ${customerName} (${amount} ${currency}).`;
    try {
      // drizzle-orm/neon-http does not support interactive transactions, so
      // the whole idempotent write runs as one atomic SQL statement. The
      // unique reference constraint makes concurrent retries safe.
      await neonClient.query(
        `with inserted as (
           insert into orders (client_id, client_name, amount, currency, method, status, reference)
           values (null, $2, $3, $4, 'stripe', 'paid', $1)
           on conflict (reference) do nothing
           returning id
         ),
         target as (
           select id from inserted
           union all
           select o.id from orders o
           where o.reference = $1 and not exists (select 1 from inserted)
           limit 1
         ),
         delivery as (
           insert into delivery_status (client_id, order_id, client_name, pack, method, amount)
           select null, t.id, $2, 'stripe', 'stripe', $3
           from target t
           where not exists (select 1 from delivery_status d where d.order_id = t.id)
           returning id
         ),
         activity as (
           insert into activity_log (kind, message)
           select 'sale', $5 from inserted
           returning id
         )
         select id from target`,
        [session.id, customerName, amount, currency, activityMessage],
      );
    } catch (error) {
      // A 5xx response asks Stripe to retry; the single atomic statement
      // ensures retries cannot leave partially written records.
      console.error("[stripe] failed to persist checkout:", error);
      return res.status(500).json({ error: "Unable to record the completed checkout." });
    }
  }

  return res.status(200).json({ received: true });
}
