import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2.119.2";
import { env, HttpError } from "./http.ts";

let cached: SupabaseClient | null = null;

/** Server-side client with full access. Never send this key to the browser. */
export function db(): SupabaseClient {
  if (!cached) {
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || env("SERVICE_ROLE_KEY");
    cached = createClient(env("SUPABASE_URL"), key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}

export async function getUser(req: Request): Promise<User | null> {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function requireUser(req: Request): Promise<User> {
  const user = await getUser(req);
  if (!user) throw new HttpError(401, "Please sign in again.");
  return user;
}

export async function requireAdmin(req: Request): Promise<User> {
  const user = await requireUser(req);
  const { data } = await db().from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (data?.role !== "admin") throw new HttpError(403, "Admin only.");
  return user;
}

export const STORY_BUCKET = "story-media";
export const SONG_BUCKET = "songs";

export interface OrderRow {
  id: string;
  order_no: number;
  user_id: string;
  status: string;
  story: Story;
  person_name: string | null;
  occasion: string | null;
  song_language: string | null;
  package: "short" | "full" | "video" | null;
  express: boolean;
  country: string | null;
  currency: "INR" | "USD" | null;
  consent: boolean;
  referral_code_used: string | null;
  price_snapshot: PriceSnapshot | null;
  amount_subtotal: number | null;
  discount_amount: number;
  credit_applied: number;
  amount_total: number | null;
  payment_provider: string | null;
  payment_order_id: string | null;
  payment_id: string | null;
  paid_at: string | null;
  lyrics: Lyrics | null;
  lyrics_status: string;
  change_request: string | null;
  change_used: boolean;
  song_audio_path: string | null;
  song_video_path: string | null;
  delivered_at: string | null;
  share_token: string;
  story_deleted_at: string | null;
}

export interface PriceSnapshot {
  package: "short" | "full" | "video";
  express: boolean;
  currency: "INR" | "USD";
  subtotal: number;
  discount: number;
  credit: number;
  total: number;
}

export interface MediaRow {
  id: string;
  order_id: string;
  kind: "photo" | "video" | "voice";
  section: string;
  path: string;
  thumb_path: string | null;
  caption: string | null;
  transcript: string | null;
  duration_sec: number | null;
  created_at: string;
}

// The story JSON saved by the step-by-step form (see src/lib/story.ts).
export interface Story {
  basics?: {
    name?: string;
    nickname?: string;
    pronunciation?: string;
    relation?: string;
    occasion?: string;
    occasionOther?: string;
    occasionDate?: string;
    language?: string;
    languageOther?: string;
    style?: string;
    styleCustom?: string;
    mood?: string;
    singer?: string;
    length?: string;
  };
  life?: {
    birthplace?: string;
    childhood?: string;
    family?: string;
    education?: string;
    career?: string;
    moments?: { id: string; year?: string; text?: string }[];
  };
  people?: { id: string; name?: string; relation?: string; memory?: string }[];
  struggles?: { id: string; hardship?: string; overcame?: string; mention?: "proud" | "gentle" | "skip" }[];
  qualities?: { name: string; example?: string }[];
  memories?: Record<string, string | undefined>;
  message?: { feelings?: string[]; feelOther?: string; message?: string };
  gallery?: { order?: string[]; favourites?: string[] };
}

export interface LyricsSection {
  kind: string;
  label: string;
  native: string;
  romanised: string;
  photo_ids: string[];
}

export interface Lyrics {
  title: string;
  title_romanised: string;
  language: string;
  script_name: string;
  native_text: string;
  romanised_text: string;
  sections: LyricsSection[];
  style_prompt: string;
  pronunciation_note: string;
  details_used: string[];
  notes_for_admin: string;
  model: string;
  version: number;
  generated_at: string;
}
