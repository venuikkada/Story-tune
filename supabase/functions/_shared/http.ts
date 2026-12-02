// Small helpers shared by all StoryTune server functions.

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function errorResponse(message: string, status = 400): Response {
  return json({ error: message }, status);
}

/** A user-facing error: the message is safe to show in the app. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Wraps a handler with CORS, OPTIONS handling and error reporting. */
export function serve(handler: (req: Request) => Promise<Response>): void {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }
    try {
      return await handler(req);
    } catch (err) {
      if (err instanceof HttpError) {
        return errorResponse(err.message, err.status);
      }
      console.error(err);
      return errorResponse("Something went wrong. Please try again.", 500);
    }
  });
}

export function env(name: string, required = true): string {
  const value = Deno.env.get(name) ?? "";
  if (required && !value) {
    throw new HttpError(500, `Server is missing the ${name} setting.`);
  }
  return value;
}

export function siteUrl(): string {
  return (Deno.env.get("SITE_URL") ?? "http://localhost:5173").replace(/\/$/, "");
}

/** Keeps slow work (AI lyrics, emails) running after the response is sent. */
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;
export function runInBackground(promise: Promise<unknown>): void {
  const safe = promise.catch((err) => console.error("Background task failed:", err));
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) {
    EdgeRuntime.waitUntil(safe);
  }
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
}

// ---- crypto helpers (webhook signatures) ----

const encoder = new TextEncoder();

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
