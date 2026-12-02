import { db, type OrderRow } from "./db.ts";
import { adminEmail, emails, sendEmail } from "./email.ts";
import { generateLyrics } from "./lyrics.ts";
import { REFERRAL_REWARD, shareOf, type Currency } from "./pricing.ts";

export async function customerEmail(userId: string): Promise<string | null> {
  const { data } = await db().from("profiles").select("email").eq("id", userId).maybeSingle();
  return data?.email ?? null;
}

/**
 * Marks an order as paid exactly once (safe to call from both the payment
 * page and the payment webhook). Then records credits, sends emails and
 * starts the AI lyrics. Returns the order if this call marked it paid.
 */
export async function markOrderPaid(
  orderId: string,
  payment: { provider: "razorpay" | "stripe" | "credit"; paymentId: string | null; amountPaid: number | null },
): Promise<OrderRow | null> {
  const client = db();
  const { data: current } = await client.from("orders").select("*").eq("id", orderId).maybeSingle<OrderRow>();
  if (!current) {
    console.error("markOrderPaid: order not found", orderId);
    return null;
  }
  if (current.status !== "new") return null; // already handled

  const snap = current.price_snapshot;
  if (payment.amountPaid != null && current.amount_total != null && payment.amountPaid !== current.amount_total) {
    console.warn(`Amount mismatch on order ${orderId}: paid ${payment.amountPaid}, expected ${current.amount_total}`);
  }

  const { data: order } = await client
    .from("orders")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      payment_provider: payment.provider,
      payment_id: payment.paymentId,
      // The customer gets exactly what was priced when payment started.
      ...(snap ? { package: snap.package, express: snap.express } : {}),
      admin_notes: payment.amountPaid != null && current.amount_total != null && payment.amountPaid !== current.amount_total
        ? `Check payment: paid ${payment.amountPaid}, expected ${current.amount_total}`
        : undefined,
    })
    .eq("id", orderId)
    .eq("status", "new") // only one caller can win
    .select("*")
    .maybeSingle<OrderRow>();
  if (!order) return null;

  // Credits: spent credit, and the referral reward for the friend who shared their code.
  if (order.credit_applied > 0 && order.currency) {
    await client.from("credits").insert({
      user_id: order.user_id,
      amount: -order.credit_applied,
      currency: order.currency,
      reason: `Used on order #${order.order_no}`,
      order_id: order.id,
    });
  }
  if (order.referral_code_used && order.discount_amount > 0 && order.currency) {
    const { data: referrer } = await client
      .from("profiles")
      .select("id")
      .eq("referral_code", order.referral_code_used)
      .maybeSingle();
    if (referrer && referrer.id !== order.user_id) {
      const base = (order.amount_subtotal ?? 0) - order.discount_amount;
      const reward = shareOf(base, REFERRAL_REWARD, order.currency as Currency);
      if (reward > 0) {
        await client.from("credits").insert({
          user_id: referrer.id,
          amount: reward,
          currency: order.currency,
          reason: `Referral reward – a friend ordered (#${order.order_no})`,
          order_id: order.id,
        });
      }
    }
  }

  const email = await customerEmail(order.user_id);
  const toCustomer = emails.paidCustomer(order);
  const toAdmin = emails.newOrderAdmin(order, email);
  await Promise.all([
    sendEmail(email, toCustomer.subject, toCustomer.html),
    sendEmail(adminEmail(), toAdmin.subject, toAdmin.html),
  ]);

  return order;
}

/** Marks paid and then writes the lyrics (call inside runInBackground). */
export async function markPaidAndWriteLyrics(
  orderId: string,
  payment: Parameters<typeof markOrderPaid>[1],
): Promise<void> {
  const order = await markOrderPaid(orderId, payment);
  if (order) await generateLyrics(order.id);
}
