export function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

export const STATUS_STEPS = [
  { id: "new", label: "New" },
  { id: "paid", label: "Paid" },
  { id: "lyrics_ready", label: "Lyrics ready" },
  { id: "awaiting_approval", label: "Customer approval" },
  { id: "making_song", label: "Making song" },
  { id: "delivered", label: "Delivered" },
] as const;

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  new: "Waiting for payment",
  paid: "Paid",
  lyrics_ready: "Lyrics ready",
  awaiting_approval: "Customer approval",
  making_song: "Making song",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** Customer-friendly description of each status. */
export const STATUS_HELP: Record<string, string> = {
  draft: "You have not finished your story yet.",
  new: "Your story is ready. Complete the payment to start your song.",
  paid: "Payment received. Our songwriter is writing your lyrics.",
  lyrics_ready: "Your lyrics are written and being checked by our team.",
  awaiting_approval: "Your lyrics are ready! Please read and approve them.",
  making_song: "Lyrics approved. We are making your song now.",
  delivered: "Your song is ready to play and share!",
  cancelled: "This order was cancelled.",
};

export function statusIndex(status: string): number {
  return STATUS_STEPS.findIndex((s) => s.id === status);
}

/** Splits "[Chorus]\nline\nline" text into sections for nice display. */
export function splitLyrics(text: string): { label: string; lines: string[] }[] {
  const out: { label: string; lines: string[] }[] = [];
  let current: { label: string; lines: string[] } | null = null;
  for (const raw of (text || "").split(/\r?\n/)) {
    const line = raw.trimEnd();
    const head = line.match(/^\s*\[(.+?)\]\s*$/);
    if (head) {
      current = { label: head[1], lines: [] };
      out.push(current);
    } else if (line.trim()) {
      if (!current) {
        current = { label: "", lines: [] };
        out.push(current);
      }
      current.lines.push(line);
    }
  }
  return out;
}
