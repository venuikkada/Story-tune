// Starts payment for an order. The price is always calculated here on the
// server (never trusted from the browser).
// India -> Razorpay (UPI, cards). Other countries -> Stripe Checkout.

import { db, requireUser, type OrderRow, type PriceSnapshot } from "../_shared/db.ts";
import { env, HttpError, json, readJson, runInBackground, serve, siteUrl } from "../_shared/http.ts";
import { generateLyrics } from "../_shared/lyrics.ts";
import { markOrderPaid } from "../_shared/orders.ts";
import {
  currencyForCountry,
  isPackage,
  MIN_CHARGE,
  PACKAGE_NAMES,
  PRICES,
  REFERRAL_DISCOUNT,
  shareOf,
} from "../_shared/pricing.ts";

interface Body {
  order_id: string;
  use_credit?: boolean;
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<Body>(req);
  const client = db();

  const { data: order } = await client
    .from("orders")
    .select("*")
    .eq("id", body.order_id)
    .eq("user_id", user.id)
    .maybeSingle<OrderRow>();
  if (!order) throw new HttpError(404, "Order not found.");
  if (order.status !== "draft" && order.status !== "new") {
    throw new HttpError(400, "This order is already paid.");
  }

  // --- Check the form is complete ---
  const b = order.story?.basics ?? {};
  if (!b.name?.trim()) throw new HttpError(400, "Please add the person's name (Step 1).");
  if (!b.relation?.trim()) throw new HttpError(400, "Please add how they are related to you (Step 1).");
  if (!b.occasion?.trim()) throw new HttpError(400, "Please choose the occasion (Step 1).");
  if (!(b.language?.trim() || b.languageOther?.trim())) throw new HttpError(400, "Please choose the song language (Step 1).");
  if (!isPackage(order.package)) throw new HttpError(400, "Please choose a package.");
  if (!order.consent) throw new HttpError(400, "Please tick the permission box.");
  if (!order.country || !/^[A-Z]{2}$/.test(order.country)) throw new HttpError(400, "Please choose your country.");

  // --- Price ---
  const currency = currencyForCountry(order.country);
  const prices = PRICES[currency];
  const subtotal = prices[order.package] + (order.express ? prices.express : 0);

  // Friend's referral code: 10% off the first paid order only.
  let discount = 0;
  let referralCode: string | null = null;
  if (order.referral_code_used) {
    const { data: referrer } = await client
      .from("profiles")
      .select("id")
      .eq("referral_code", order.referral_code_used)
      .maybeSingle();
    const { count: paidBefore } = await client
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .not("paid_at", "is", null);
    if (referrer && referrer.id !== user.id && (paidBefore ?? 0) === 0) {
      discount = shareOf(subtotal, REFERRAL_DISCOUNT, currency);
      referralCode = order.referral_code_used;
    }
  }

  // Credit balance (from referring friends)
  let credit = 0;
  if (body.use_credit) {
    const { data: rows } = await client.from("credits").select("amount").eq("user_id", user.id).eq("currency", currency);
    const balance = (rows ?? []).reduce((sum, r) => sum + (r.amount as number), 0);
    credit = Math.max(0, Math.min(balance, subtotal - discount));
    const remaining = subtotal - discount - credit;
    if (remaining > 0 && remaining < MIN_CHARGE[currency]) {
      credit = Math.max(0, subtotal - discount - MIN_CHARGE[currency]);
    }
  }
  const total = subtotal - discount - credit;

  const snapshot: PriceSnapshot = {
    package: order.package,
    express: order.express,
    currency,
    subtotal,
    discount,
    credit,
    total,
  };

  const baseUpdate = {
    status: "new",
    price_snapshot: snapshot,
    amount_subtotal: subtotal,
    discount_amount: discount,
    credit_applied: credit,
    amount_total: total,
    referral_code_used: referralCode,
  };

  // --- Fully paid with credit: no gateway needed ---
  if (total === 0) {
    await client.from("orders").update({ ...baseUpdate, payment_provider: "credit" }).eq("id", order.id);
    const paid = await markOrderPaid(order.id, { provider: "credit", paymentId: null, amountPaid: 0 });
    if (paid) runInBackground(generateLyrics(paid.id));
    return json({ provider: "credit", paid: true });
  }

  const description = `${PACKAGE_NAMES[order.package]}${order.express ? " + Express same-day" : ""} – song for ${b.name}`;

  if (currency === "INR") {
    const keyId = env("RAZORPAY_KEY_ID");
    const keySecret = env("RAZORPAY_KEY_SECRET");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: "Basic " + btoa(`${keyId}:${keySecret}`),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: total,
        currency: "INR",
        receipt: `storytune_${order.order_no}`,
        notes: { order_id: order.id, order_no: String(order.order_no) },
      }),
    });
    if (!res.ok) {
      console.error("Razorpay order failed", res.status, await res.text());
      throw new HttpError(502, "Could not start payment. Please try again.");
    }
    const rp = (await res.json()) as { id: string };
    await client
      .from("orders")
      .update({ ...baseUpdate, payment_provider: "razorpay", payment_order_id: rp.id })
      .eq("id", order.id);
    return json({
      provider: "razorpay",
      key_id: keyId,
      razorpay_order_id: rp.id,
      amount: total,
      currency: "INR",
      description,
      email: user.email,
    });
  }

  // Stripe Checkout (hosted payment page)
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", "usd");
  form.set("line_items[0][price_data][unit_amount]", String(total));
  form.set("line_items[0][price_data][product_data][name]", `StoryTune – ${PACKAGE_NAMES[order.package]}${order.express ? " + Express" : ""}`);
  form.set("line_items[0][price_data][product_data][description]", `Personalised song for ${b.name}`);
  form.set("success_url", `${siteUrl()}/order/${order.id}?paid=1`);
  form.set("cancel_url", `${siteUrl()}/create/${order.id}?step=9`);
  form.set("client_reference_id", order.id);
  form.set("metadata[order_id]", order.id);
  form.set("payment_intent_data[metadata][order_id]", order.id);
  if (user.email) form.set("customer_email", user.email);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  if (!res.ok) {
    console.error("Stripe session failed", res.status, await res.text());
    throw new HttpError(502, "Could not start payment. Please try again.");
  }
  const session = (await res.json()) as { id: string; url: string };
  await client
    .from("orders")
    .update({ ...baseUpdate, payment_provider: "stripe", payment_order_id: session.id })
    .eq("id", order.id);
  return json({ provider: "stripe", url: session.url });
});
