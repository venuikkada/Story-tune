import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Demo mode: runs a pretend backend inside the browser (no real payments, emails or AI).
 * On when VITE_DEMO=true, or automatically when no Supabase keys are set.
 */
export const DEMO = import.meta.env.VITE_DEMO === "true" || !(url && anonKey);

/** True when the app can talk to a backend (real or demo). */
export const isConfigured = DEMO || Boolean(url && anonKey);

export const DEMO_URL = "https://demo.storytune.local";

// The demo backend is only downloaded in demo mode.
const demoFetch: typeof fetch = async (input, init) => (await import("./demo/backend")).handle(input, init);

export const supabase = createClient(DEMO ? DEMO_URL : url!, DEMO ? "demo-key" : anonKey!, {
  global: DEMO ? { fetch: demoFetch } : undefined,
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

export const GOOGLE_LOGIN = !DEMO && import.meta.env.VITE_GOOGLE_LOGIN === "true";
export const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) || "hello@storytune.app";
