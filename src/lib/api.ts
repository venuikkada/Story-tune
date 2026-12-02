import { supabase } from "./supabase";

/** Calls a StoryTune server function and turns its error into a friendly message. */
export async function callFunction<T = unknown>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body: body as Record<string, unknown> });
  if (error) {
    let message = "Something went wrong. Please check your internet and try again.";
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        const payload = (await ctx.json()) as { error?: string };
        if (payload?.error) message = payload.error;
      } catch {
        /* not JSON */
      }
    }
    throw new Error(message);
  }
  return data as T;
}

/** Turns database / storage errors into simple English. */
export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  const known = raw.match(/(PHOTO_LIMIT|SECTION_PHOTO_LIMIT|VIDEO_LIMIT|VIDEO_TOO_LONG|VOICE_LIMIT): (.*)/);
  if (known) return known[2];
  if (/Failed to fetch|NetworkError|network/i.test(raw)) return "No internet connection. Your work is saved on this phone – try again when you are online.";
  if (/row-level security|violates/i.test(raw)) return "This order can no longer be changed.";
  if (/exceeded the maximum allowed size|Payload too large|413/i.test(raw)) return "This file is too big. Please choose a smaller one.";
  if (/mime type|not supported/i.test(raw)) return "This file type is not supported.";
  return raw || "Something went wrong. Please try again.";
}
