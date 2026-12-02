// Photos, videos and voice notes: compress on the phone, then upload to private storage.
import { resolveUrl } from "./demo/urls";
import { STORY_BUCKET, supabase } from "./supabase";

export type MediaKind = "photo" | "video" | "voice";

export interface MediaItem {
  id: string;
  order_id: string;
  user_id: string;
  kind: MediaKind;
  section: string;
  path: string;
  thumb_path: string | null;
  caption: string | null;
  mime: string | null;
  size_bytes: number | null;
  duration_sec: number | null;
  transcript: string | null;
  created_at: string;
  /** signed links (filled in by the app, valid for a few hours) */
  url?: string;
  thumbUrl?: string;
}

export const LIMITS = {
  photosTotal: 60,
  photosPerSection: 5,
  videos: 5,
  videoSeconds: 30,
  videoMB: 50,
  voiceSeconds: 180,
};

// ---------- Image compression (saves data on mobile networks) ----------

async function decodeImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if ("createImageBitmap" in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

/** Resizes a photo so its longest side is at most `maxSide` pixels and saves it as JPEG. */
export async function compressImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<{ blob: Blob; width: number; height: number }> {
  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch {
    throw new Error("This photo could not be opened. Please choose a JPG or PNG photo.");
  }
  const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your phone could not process this photo.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(decoded.source, 0, 0, width, height);
  decoded.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  canvas.width = 0; // free memory on low-end phones
  canvas.height = 0;
  if (!blob) throw new Error("Your phone could not process this photo.");
  return { blob, width, height };
}

// ---------- Helpers ----------

function randomName(): string {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return r.replace(/[^a-z0-9-]/gi, "");
}

function baseMime(mime: string): string {
  return (mime || "").split(";")[0].trim();
}

function extFor(mime: string, fallback: string): string {
  const m = baseMime(mime);
  const map: Record<string, string> = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/aac": "aac",
    "audio/wav": "wav",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/3gpp": "3gp",
  };
  return map[m] ?? fallback;
}

async function upload(path: string, body: Blob, contentType: string): Promise<void> {
  const { error } = await supabase.storage.from(STORY_BUCKET).upload(path, body, {
    contentType: baseMime(contentType) || "application/octet-stream",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
}

async function insertRow(row: Partial<MediaItem>): Promise<MediaItem> {
  const { data, error } = await supabase.from("media").insert(row).select("*").single();
  if (error) throw error;
  return data as MediaItem;
}

interface Target {
  userId: string;
  orderId: string;
  section: string;
}

// ---------- Uploads ----------

export async function uploadPhoto(file: File, t: Target, caption = ""): Promise<MediaItem> {
  const main = await compressImage(file, 1600, 0.82);
  const thumb = await compressImage(main.blob, 420, 0.72);
  const name = randomName();
  const path = `${t.userId}/${t.orderId}/photos/${name}.jpg`;
  const thumbPath = `${t.userId}/${t.orderId}/photos/${name}_thumb.jpg`;
  await upload(path, main.blob, "image/jpeg");
  await upload(thumbPath, thumb.blob, "image/jpeg");
  try {
    return await insertRow({
      order_id: t.orderId,
      user_id: t.userId,
      kind: "photo",
      section: t.section,
      path,
      thumb_path: thumbPath,
      caption: caption || null,
      mime: "image/jpeg",
      size_bytes: main.blob.size,
      width: main.width,
      height: main.height,
    } as Partial<MediaItem>);
  } catch (e) {
    await supabase.storage.from(STORY_BUCKET).remove([path, thumbPath]);
    throw e;
  }
}

export function videoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(v.duration);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This video could not be opened. Please choose an MP4 video."));
    };
    v.src = url;
  });
}

export async function uploadVideo(file: File, t: Target): Promise<MediaItem> {
  if (file.size > LIMITS.videoMB * 1024 * 1024) {
    throw new Error(`This video is bigger than ${LIMITS.videoMB} MB. Please choose a shorter clip or record in 720p.`);
  }
  const seconds = await videoDuration(file);
  if (seconds > LIMITS.videoSeconds + 0.9) {
    throw new Error(`Video clips can be up to ${LIMITS.videoSeconds} seconds. This one is ${Math.round(seconds)} seconds.`);
  }
  const path = `${t.userId}/${t.orderId}/videos/${randomName()}.${extFor(file.type, "mp4")}`;
  await upload(path, file, file.type || "video/mp4");
  try {
    return await insertRow({
      order_id: t.orderId,
      user_id: t.userId,
      kind: "video",
      section: t.section,
      path,
      mime: baseMime(file.type),
      size_bytes: file.size,
      duration_sec: Math.round(seconds * 10) / 10,
    });
  } catch (e) {
    await supabase.storage.from(STORY_BUCKET).remove([path]);
    throw e;
  }
}

export async function uploadVoice(blob: Blob, seconds: number, t: Target): Promise<MediaItem> {
  const path = `${t.userId}/${t.orderId}/voice/${randomName()}.${extFor(blob.type, "webm")}`;
  await upload(path, blob, blob.type || "audio/webm");
  try {
    return await insertRow({
      order_id: t.orderId,
      user_id: t.userId,
      kind: "voice",
      section: t.section,
      path,
      mime: baseMime(blob.type),
      size_bytes: blob.size,
      duration_sec: Math.round(seconds * 10) / 10,
    });
  } catch (e) {
    await supabase.storage.from(STORY_BUCKET).remove([path]);
    throw e;
  }
}

export async function deleteMedia(item: Pick<MediaItem, "id" | "path" | "thumb_path">): Promise<void> {
  const { error } = await supabase.from("media").delete().eq("id", item.id);
  if (error) throw error;
  await supabase.storage.from(STORY_BUCKET).remove([item.path, item.thumb_path].filter((p): p is string => !!p));
}

/** Adds signed (temporary, private) links to media items. */
export async function withSignedUrls(items: MediaItem[], seconds = 60 * 60 * 4): Promise<MediaItem[]> {
  const paths = Array.from(new Set(items.flatMap((m) => [m.path, m.thumb_path]).filter((p): p is string => !!p)));
  if (paths.length === 0) return items;
  const { data } = await supabase.storage.from(STORY_BUCKET).createSignedUrls(paths, seconds);
  const map = new Map<string, string>();
  (data ?? []).forEach((d) => {
    if (d.path && d.signedUrl) map.set(d.path, resolveUrl(d.signedUrl)!);
  });
  return items.map((m) => ({
    ...m,
    url: map.get(m.path),
    thumbUrl: (m.thumb_path && map.get(m.thumb_path)) || map.get(m.path),
  }));
}
