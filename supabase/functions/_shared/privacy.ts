import { db, STORY_BUCKET, type OrderRow } from "./db.ts";

/**
 * Deletes the raw story and every photo, video and voice note of an order.
 * The final song (songs bucket) and the lyrics are kept.
 * Drafts are deleted completely.
 */
export async function deleteStoryAndMedia(order: Pick<OrderRow, "id" | "status" | "story">): Promise<void> {
  const client = db();
  const { data: media } = await client.from("media").select("id, path, thumb_path").eq("order_id", order.id);
  const paths = (media ?? []).flatMap((m) => [m.path, m.thumb_path]).filter((p): p is string => !!p);
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await client.storage.from(STORY_BUCKET).remove(paths.slice(i, i + 500));
    if (error) console.error("Storage delete failed", order.id, error);
  }
  await client.from("media").delete().eq("order_id", order.id);

  if (order.status === "draft") {
    await client.from("orders").delete().eq("id", order.id);
    return;
  }
  // Keep only the basics (name, occasion, language) that the song page needs.
  const basics = order.story?.basics ?? {};
  await client
    .from("orders")
    .update({
      story: {
        basics: {
          name: basics.name,
          nickname: basics.nickname,
          relation: basics.relation,
          occasion: basics.occasion,
          occasionOther: basics.occasionOther,
          occasionDate: basics.occasionDate,
          language: basics.language,
          languageOther: basics.languageOther,
          style: basics.style,
          mood: basics.mood,
          singer: basics.singer,
          length: basics.length,
        },
      },
      story_deleted_at: new Date().toISOString(),
    })
    .eq("id", order.id);
}
