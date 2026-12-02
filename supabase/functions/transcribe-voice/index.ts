// Called by the app after a voice note is uploaded. Converts it to text in the
// background (if OPENAI_API_KEY is set) so the AI can use it in the lyrics.

import { db, requireUser } from "../_shared/db.ts";
import { HttpError, json, readJson, runInBackground, serve } from "../_shared/http.ts";
import { transcribeMedia, transcriptionEnabled } from "../_shared/transcribe.ts";

serve(async (req) => {
  const user = await requireUser(req);
  const { media_id } = await readJson<{ media_id: string }>(req);
  if (!transcriptionEnabled()) return json({ skipped: true });

  const { data: media } = await db()
    .from("media")
    .select("id, path, user_id, kind")
    .eq("id", media_id)
    .maybeSingle();
  if (!media || media.kind !== "voice") throw new HttpError(404, "Voice note not found.");
  if (media.user_id !== user.id) {
    const { data: profile } = await db().from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "admin") throw new HttpError(403, "Not allowed.");
  }
  runInBackground(transcribeMedia(media));
  return json({ queued: true });
});
