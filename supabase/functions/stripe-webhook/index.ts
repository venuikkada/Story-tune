// Stripe tells us here when an international payment succeeds.
// Set this URL in Stripe Dashboard -> Developers -> Webhooks,
// events: checkout.session.completed, checkout.session.async_payment_succeeded.

import { db } from "../_shared/db.ts";
import { env, hmacSha256Hex, json, runInBackground, safeEqual, serve } from "../_shared/http.ts";
import { markPaidAndWriteLyrics } from "../_shared/orders.ts";

interface StripeEvent {
  type: string;
  data: {
    object: {
      id: string;
      payment_status?: string;
      payment_intent?: string | null;
      amount_total?: number | null;
      metadata?: Record<string, string>;
      client_reference_id?: string | null;
    };
  };
}

async function verifyStripeSignature(raw: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(
    header.split(",").map((kv) => {
      const i = kv.indexOf("=");
      return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()];
    }),
  );
  const timestamp = Number(parts["t"]);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = await hmacSha256Hex(secret, `${timestamp}.${raw}`);
  const signatures = header
    .split(",")
    .filter((kv) => kv.trim().startsWith("v1="))
    .map((kv) => kv.trim().slice(3));
  return signatures.some((sig) => safeEqual(expected, sig));
}

serve(async (req) => {
  const raw = await req.text();
  const ok = await verifyStripeSignature(raw, req.headers.get("stripe-signature") ?? "", env("STRIPE_WEBHOOK_SECRET"));
  if (!ok) return json({ error: "bad signature" }, 400);

  const evt = JSON.parse(raw) as StripeEvent;
  if (evt.type !== "checkout.session.completed" && evt.type !== "checkout.session.async_payment_succeeded") {
    return json({ ignored: evt.type });
  }
  const session = evt.data.object;
  if (session.payment_status !== "paid") return json({ waiting: session.payment_status });

  const orderId = session.metadata?.order_id ?? session.client_reference_id;
  if (!orderId) return json({ ignored: "no order id" });

  const { data: order } = await db().from("orders").select("id, status, payment_order_id").eq("id", orderId).maybeSingle();
  if (!order) return json({ ignored: "unknown order" });
  if (order.status === "new") {
    runInBackground(
      markPaidAndWriteLyrics(order.id, {
        provider: "stripe",
        paymentId: session.payment_intent ?? session.id,
        amountPaid: session.amount_total ?? null,
      }),
    );
  }
  return json({ received: true });
});
