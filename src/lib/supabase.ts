import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False until you add your Supabase keys to the .env file. */
export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient(url || "https://not-configured.supabase.co", anonKey || "not-configured", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // "implicit" lets the email confirmation link work even if opened on another phone/browser
    flowType: "implicit",
  },
});

export const STORY_BUCKET = "story-media";
export const SONG_BUCKET = "songs";

export const GOOGLE_LOGIN = import.meta.env.VITE_GOOGLE_LOGIN === "true";
export const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || "hello@storytune.app";
