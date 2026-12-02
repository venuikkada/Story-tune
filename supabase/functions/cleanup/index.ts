// Daily privacy clean-up (run by a scheduled job, see supabase/cron.sql):
//  1. 90 days after delivery: delete the raw story, photos, videos and voice notes.
//     The final song, video and lyrics are kept.
//  2. Drafts nobody touched for 90 days are deleted.

import { db, type OrderRow } from "../_shared/db.ts";
import { env, json, safeEqual, serve } from "../_shared/http.ts";
import { deleteStoryAndMedia } from "../_shared/privacy.ts";

const DAYS = 90;

serve(async (req) => {
  if (!safeEqual(req.headers.get("x-cron-secret") ?? "", env("CRON_SECRET"))) {
    return json({ error: "Not allowed" }, 401);
  }
  const cutoff = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const client = db();

  const { data: delivered } = await client
    .from("orders")
    .select("id, status, story")
    .eq("status", "delivered")
    .is("story_deleted_at", null)
    .lt("delivered_at", cutoff)
    .limit(200);

  const { data: oldDrafts } = await client
    .from("orders")
    .select("id, status, story")
    .eq("status", "draft")
    .lt("updated_at", cutoff)
    .limit(200);

  let cleaned = 0;
  for (const order of [...(delivered ?? []), ...(oldDrafts ?? [])] as Pick<OrderRow, "id" | "status" | "story">[]) {
    try {
      await deleteStoryAndMedia(order);
      cleaned++;
    } catch (err) {
      console.error("Cleanup failed for", order.id, err);
    }
  }
  return json({ cleaned });
});
