// Admin "Regenerate" button: writes a new version of the lyrics in the background.
// The admin page checks every few seconds until lyrics_status is "ready" or "error".

import { db, requireAdmin } from "../_shared/db.ts";
import { HttpError, json, readJson, runInBackground, serve } from "../_shared/http.ts";
import { generateLyrics } from "../_shared/lyrics.ts";

interface Body {
  order_id: string;
  instructions?: string;
}

serve(async (req) => {
  await requireAdmin(req);
  const body = await readJson<Body>(req);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) throw new HttpError(500, "Add ANTHROPIC_API_KEY to the server secrets first.");

  const { data: order } = await db().from("orders").select("id, status").eq("id", body.order_id).maybeSingle();
  if (!order) throw new HttpError(404, "Order not found.");
  if (order.status === "draft" || order.status === "new") throw new HttpError(400, "This order is not paid yet.");

  await db().from("orders").update({ lyrics_status: "generating", lyrics_error: null }).eq("id", order.id);
  runInBackground(generateLyrics(order.id, body.instructions?.slice(0, 3000)));
  return json({ ok: true, lyrics_status: "generating" });
});
