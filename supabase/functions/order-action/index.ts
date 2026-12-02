// Customer actions on their own order:
//   approve_lyrics, request_change, delete_story

import { db, requireUser, type OrderRow } from "../_shared/db.ts";
import { adminEmail, emails, sendEmail } from "../_shared/email.ts";
import { HttpError, json, readJson, serve } from "../_shared/http.ts";
import { deleteStoryAndMedia } from "../_shared/privacy.ts";

interface Body {
  order_id: string;
  action: "approve_lyrics" | "request_change" | "delete_story";
  note?: string;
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

  switch (body.action) {
    case "approve_lyrics": {
      if (order.status !== "awaiting_approval") throw new HttpError(400, "These lyrics are not waiting for approval.");
      const { data: updated } = await client
        .from("orders")
        .update({ status: "making_song", approved_at: new Date().toISOString() })
        .eq("id", order.id)
        .eq("status", "awaiting_approval")
        .select("*")
        .single<OrderRow>();
      if (updated) {
        const mail = emails.approvedAdmin(updated);
        await sendEmail(adminEmail(), mail.subject, mail.html);
      }
      return json({ ok: true, status: "making_song" });
    }

    case "request_change": {
      if (order.status !== "awaiting_approval") throw new HttpError(400, "These lyrics are not waiting for approval.");
      if (order.change_used) {
        throw new HttpError(400, "You have already used your free change. Please reply to our email if you need more help.");
      }
      const note = (body.note ?? "").trim().slice(0, 2000);
      if (note.length < 5) throw new HttpError(400, "Please tell us what you would like to change.");
      await client
        .from("orders")
        .update({ status: "lyrics_ready", change_request: note, change_used: true })
        .eq("id", order.id)
        .eq("status", "awaiting_approval");
      const mail = emails.changeRequestedAdmin(order, note);
      await sendEmail(adminEmail(), mail.subject, mail.html);
      return json({ ok: true, status: "lyrics_ready" });
    }

    case "delete_story": {
      await deleteStoryAndMedia(order);
      return json({ ok: true, deleted: order.status === "draft" ? "order" : "story" });
    }

    default:
      throw new HttpError(400, "Unknown action.");
  }
});
