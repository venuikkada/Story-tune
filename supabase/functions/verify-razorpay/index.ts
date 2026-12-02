// Called by the app right after a successful Razorpay payment.
// Checks the payment signature, then marks the order paid and starts the AI lyrics.

import { db, requireUser, type OrderRow } from "../_shared/db.ts";
import { env, hmacSha256Hex, HttpError, json, readJson, runInBackground, safeEqual, serve } from "../_shared/http.ts";
import { generateLyrics } from "../_shared/lyrics.ts";
import { markOrderPaid } from "../_shared/orders.ts";

interface Body {
  order_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<Body>(req);

  const { data: order } = await db()
    .from("orders")
    .select("*")
    .eq("id", body.order_id)
    .eq("user_id", user.id)
    .maybeSingle<OrderRow>();
  if (!order) throw new HttpError(404, "Order not found.");
  if (order.status !== "new") return json({ ok: true, status: order.status });
  if (order.payment_order_id !== body.razorpay_order_id) throw new HttpError(400, "Payment does not match this order.");

  const expected = await hmacSha256Hex(
    env("RAZORPAY_KEY_SECRET"),
    `${body.razorpay_order_id}|${body.razorpay_payment_id}`,
  );
  if (!safeEqual(expected, body.razorpay_signature ?? "")) {
    throw new HttpError(400, "Payment could not be verified. If money was taken, contact us and we will fix it.");
  }

  const paid = await markOrderPaid(order.id, {
    provider: "razorpay",
    paymentId: body.razorpay_payment_id,
    amountPaid: order.amount_total,
  });
  if (paid) runInBackground(generateLyrics(paid.id));
  return json({ ok: true, status: "paid" });
});
