// Optional: turns customer voice notes into text so the AI can use them in the lyrics.
// Uses OpenAI's speech-to-text because Claude does not accept audio input.
// If OPENAI_API_KEY is not set, voice notes are kept for the admin to listen to,
// but the AI will not hear them.

import { db, STORY_BUCKET, type MediaRow } from "./db.ts";

export function transcriptionEnabled(): boolean {
  return !!Deno.env.get("OPENAI_API_KEY");
}

export async function transcribeMedia(media: Pick<MediaRow, "id" | "path">): Promise<string | null> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return null;

  const { data: blob, error } = await db().storage.from(STORY_BUCKET).download(media.path);
  if (error || !blob) {
    console.error("Could not download voice note", media.path, error);
    return null;
  }
  const ext = media.path.split(".").pop() || "webm";
  const form = new FormData();
  form.append("file", new File([blob], `voice.${ext}`, { type: blob.type || "audio/webm" }));
  form.append("model", Deno.env.get("TRANSCRIBE_MODEL") || "whisper-1");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    console.error("Transcription failed", res.status, await res.text());
    return null;
  }
  const out = (await res.json()) as { text?: string };
  const text = (out.text ?? "").trim();
  if (text) {
    await db().from("media").update({ transcript: text }).eq("id", media.id);
  }
  return text || null;
}
