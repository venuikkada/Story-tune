// Backup for Razorpay: if the customer closes the app before the payment page
// returns, Razorpay still tells us here. Set this URL in
// Razorpay Dashboard -> Settings -> Webhooks, events: payment.captured, order.paid.

import { db } from "../_shared/db.ts";
import { env, hmacSha256Hex, json, runInBackground, safeEqual, serve } from "../_shared/http.ts";
import { markPaidAndWriteLyrics } from "../_shared/orders.ts";

interface RazorpayEvent {
  event: string;
  payload?: {
    payment?: { entity?: { id: string; order_id: string; amount: number; status: string } };
    order?: { entity?: { id: string } };
  };
}

serve(async (req) => {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  const expected = await hmacSha256Hex(env("RAZORPAY_WEBHOOK_SECRET"), raw);
  if (!safeEqual(expected, signature)) return json({ error: "bad signature" }, 400);

  const evt = JSON.parse(raw) as RazorpayEvent;
  if (evt.event !== "payment.captured" && evt.event !== "order.paid") return json({ ignored: evt.event });

  const payment = evt.payload?.payment?.entity;
  const rpOrderId = evt.payload?.order?.entity?.id ?? payment?.order_id;
  if (!rpOrderId) return json({ ignored: "no order id" });

  const { data: order } = await db()
    .from("orders")
    .select("id, status")
    .eq("payment_order_id", rpOrderId)
    .maybeSingle();
  if (!order) return json({ ignored: "unknown order" });
  if (order.status === "new") {
    runInBackground(
      markPaidAndWriteLyrics(order.id, {
        provider: "razorpay",
        paymentId: payment?.id ?? null,
        amountPaid: payment?.amount ?? null,
      }),
    );
  }
  return json({ received: true });
});
