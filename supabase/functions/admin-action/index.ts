// Admin actions that also send emails:
//   send_for_approval, deliver, set_status, resend_delivery_email

import { db, requireAdmin, type OrderRow } from "../_shared/db.ts";
import { emails, sendEmail } from "../_shared/email.ts";
import { HttpError, json, readJson, serve } from "../_shared/http.ts";
import { customerEmail } from "../_shared/orders.ts";

const STATUSES = ["draft", "new", "paid", "lyrics_ready", "awaiting_approval", "making_song", "delivered", "cancelled"];

interface Body {
  order_id: string;
  action: "send_for_approval" | "deliver" | "set_status" | "resend_delivery_email";
  status?: string;
}

serve(async (req) => {
  await requireAdmin(req);
  const body = await readJson<Body>(req);
  const client = db();

  const { data: order } = await client.from("orders").select("*").eq("id", body.order_id).maybeSingle<OrderRow>();
  if (!order) throw new HttpError(404, "Order not found.");

  switch (body.action) {
    case "send_for_approval": {
      if (!order.lyrics?.native_text?.trim()) throw new HttpError(400, "Write or generate the lyrics first.");
      const { data: updated } = await client
        .from("orders")
        .update({ status: "awaiting_approval" })
        .eq("id", order.id)
        .select("*")
        .single<OrderRow>();
      const mail = emails.lyricsForApproval(updated ?? order);
      await sendEmail(await customerEmail(order.user_id), mail.subject, mail.html);
      return json({ ok: true, status: "awaiting_approval" });
    }

    case "deliver": {
      if (!order.song_audio_path && !order.song_video_path) {
        throw new HttpError(400, "Upload the final MP3 or MP4 first.");
      }
      const { data: updated } = await client
        .from("orders")
        .update({ status: "delivered", delivered_at: new Date().toISOString() })
        .eq("id", order.id)
        .select("*")
        .single<OrderRow>();
      const mail = emails.deliveredCustomer(updated ?? order);
      await sendEmail(await customerEmail(order.user_id), mail.subject, mail.html);
      return json({ ok: true, status: "delivered" });
    }

    case "resend_delivery_email": {
      if (order.status !== "delivered") throw new HttpError(400, "This order is not delivered yet.");
      const mail = emails.deliveredCustomer(order);
      await sendEmail(await customerEmail(order.user_id), mail.subject, mail.html);
      return json({ ok: true });
    }

    case "set_status": {
      if (!body.status || !STATUSES.includes(body.status)) throw new HttpError(400, "Unknown status.");
      await client.from("orders").update({ status: body.status }).eq("id", order.id);
      return json({ ok: true, status: body.status });
    }

    default:
      throw new HttpError(400, "Unknown action.");
  }
});
