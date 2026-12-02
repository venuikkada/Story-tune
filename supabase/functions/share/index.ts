// Public data for the share page (/s/<token>) and the customer's song page.
// Only works for delivered songs. Returns short-lived links to the song and photos.
// Never returns the private story.

import { db, SONG_BUCKET, STORY_BUCKET, type MediaRow, type OrderRow } from "../_shared/db.ts";
import { json, serve } from "../_shared/http.ts";

const LINK_SECONDS = 60 * 60 * 6; // links work for 6 hours, page refresh gets new ones

async function signed(bucket: string, path: string | null, download?: string): Promise<string | null> {
  if (!path) return null;
  const { data } = await db().storage.from(bucket).createSignedUrl(
    path,
    LINK_SECONDS,
    download ? { download } : undefined,
  );
  return data?.signedUrl ?? null;
}

function safeFileName(s: string): string {
  return s.replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-").slice(0, 60) || "song";
}

serve(async (req) => {
  let token = new URL(req.url).searchParams.get("t") ?? "";
  if (!token && req.method === "POST") {
    try {
      token = ((await req.json()) as { token?: string }).token ?? "";
    } catch { /* ignore */ }
  }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return json({ error: "Song not found." }, 404);

  const { data: order } = await db()
    .from("orders")
    .select("*")
    .eq("share_token", token)
    .eq("status", "delivered")
    .maybeSingle<OrderRow>();
  if (!order) return json({ error: "Song not found." }, 404);

  const name = order.person_name ?? "you";
  const base = safeFileName(`StoryTune-${name}`);
  const audioExt = order.song_audio_path?.split(".").pop() ?? "mp3";
  const videoExt = order.song_video_path?.split(".").pop() ?? "mp4";

  // Slideshow photos: favourites first, then the AI photo plan, then the gallery order.
  let photos: { url: string; caption: string | null }[] = [];
  if (!order.story_deleted_at) {
    const { data: mediaRows } = await db()
      .from("media")
      .select("id, path, caption, kind, section, created_at")
      .eq("order_id", order.id)
      .eq("kind", "photo");
    const media = (mediaRows ?? []) as MediaRow[];
    const rank = new Map<string, number>();
    const push = (id: string) => {
      if (!rank.has(id)) rank.set(id, rank.size);
    };
    (order.story?.gallery?.favourites ?? []).forEach(push);
    (order.lyrics?.sections ?? []).forEach((s) => (s.photo_ids ?? []).forEach(push));
    (order.story?.gallery?.order ?? []).forEach(push);
    media.sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999) || a.created_at.localeCompare(b.created_at));
    // Skip photos the customer attached to a "do not mention" hardship.
    const skipSections = new Set(
      (order.story?.struggles ?? []).filter((s) => s.mention === "skip").map((s) => `struggle:${s.id}`),
    );
    const chosen = media.filter((m) => !skipSections.has(m.section)).slice(0, 40);
    if (chosen.length) {
      const { data: urls } = await db().storage.from(STORY_BUCKET).createSignedUrls(
        chosen.map((m) => m.path),
        LINK_SECONDS,
      );
      photos = chosen
        .map((m, i) => ({ url: urls?.[i]?.signedUrl ?? "", caption: m.caption }))
        .filter((p) => p.url);
    }
  }

  const [audioUrl, videoUrl, audioDownload, videoDownload] = await Promise.all([
    signed(SONG_BUCKET, order.song_audio_path),
    signed(SONG_BUCKET, order.song_video_path),
    signed(SONG_BUCKET, order.song_audio_path, `${base}.${audioExt}`),
    signed(SONG_BUCKET, order.song_video_path, `${base}.${videoExt}`),
  ]);

  return json({
    person_name: order.person_name,
    package: order.package,
    occasion: order.occasion === "other" ? order.story?.basics?.occasionOther ?? null : order.occasion,
    language: order.song_language,
    title: order.lyrics?.title ?? null,
    title_romanised: order.lyrics?.title_romanised ?? null,
    native_text: order.lyrics?.native_text ?? "",
    romanised_text: order.lyrics?.romanised_text ?? "",
    audio_url: audioUrl,
    video_url: videoUrl,
    audio_download_url: audioDownload,
    video_download_url: videoDownload,
    photos,
    delivered_at: order.delivered_at,
  });
});
