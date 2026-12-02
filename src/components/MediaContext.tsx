import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { callFunction, friendlyError } from "../lib/api";
import { deleteMedia, LIMITS, uploadPhoto, uploadVideo, uploadVoice, withSignedUrls, type MediaItem } from "../lib/media";
import { supabase } from "../lib/supabase";

interface MediaCtx {
  enabled: boolean;
  items: MediaItem[];
  loading: boolean;
  pending: Record<string, number>;
  error: string | null;
  clearError: () => void;
  photoCount: number;
  videoCount: number;
  bySection: (section: string) => MediaItem[];
  addPhotos: (files: File[], section: string, maxInSection?: number) => Promise<void>;
  addVideos: (files: File[]) => Promise<void>;
  addVoice: (blob: Blob, seconds: number, key: string) => Promise<void>;
  remove: (item: MediaItem) => Promise<void>;
  removeSection: (section: string) => Promise<void>;
  setCaption: (id: string, caption: string) => void;
  /** Returns false (and asks the customer to sign in) if uploads are not possible yet. */
  requireAccount: () => boolean;
}

const Ctx = createContext<MediaCtx | null>(null);

export function MediaProvider({
  orderId,
  userId,
  onNeedAccount,
  children,
}: {
  orderId: string | null;
  userId: string | null;
  onNeedAccount: () => void;
  children: ReactNode;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const captionTimers = useRef<Record<string, number>>({});
  const enabled = Boolean(orderId && userId);

  useEffect(() => {
    if (!orderId) {
      setItems([]);
      return;
    }
    let alive = true;
    setLoading(true);
    supabase
      .from("media")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at")
      .then(async ({ data, error: err }) => {
        if (!alive) return;
        if (err) setError(friendlyError(err));
        const signed = await withSignedUrls((data ?? []) as MediaItem[]);
        if (alive) {
          setItems(signed);
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [orderId]);

  const bump = (section: string, by: number) =>
    setPending((p) => ({ ...p, [section]: Math.max(0, (p[section] ?? 0) + by) }));

  const requireAccount = useCallback(() => {
    if (enabled) return true;
    onNeedAccount();
    return false;
  }, [enabled, onNeedAccount]);

  const photoCount = items.filter((m) => m.kind === "photo").length;
  const videoCount = items.filter((m) => m.kind === "video").length;

  const addPhotos = useCallback(
    async (files: File[], section: string, maxInSection = LIMITS.photosPerSection) => {
      if (!requireAccount() || !orderId || !userId) return;
      setError(null);
      const inSection = items.filter((m) => m.kind === "photo" && m.section === section).length;
      const totalLeft = LIMITS.photosTotal - items.filter((m) => m.kind === "photo").length;
      const room = Math.min(maxInSection - inSection, totalLeft);
      if (room <= 0) {
        setError(totalLeft <= 0 ? `You can add up to ${LIMITS.photosTotal} photos in total.` : `You can add up to ${maxInSection} photos here.`);
        return;
      }
      const chosen = files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name)).slice(0, room);
      if (files.length > chosen.length) {
        setError(`Only ${room} more photo${room === 1 ? "" : "s"} can be added here.`);
      }
      // One at a time: gentle on low-memory phones and slow networks.
      for (const file of chosen) {
        bump(section, 1);
        try {
          const item = await uploadPhoto(file, { userId, orderId, section });
          const [signed] = await withSignedUrls([item]);
          setItems((prev) => [...prev, signed]);
        } catch (e) {
          setError(friendlyError(e));
        } finally {
          bump(section, -1);
        }
      }
    },
    [items, orderId, userId, requireAccount],
  );

  const addVideos = useCallback(
    async (files: File[]) => {
      if (!requireAccount() || !orderId || !userId) return;
      setError(null);
      const room = LIMITS.videos - items.filter((m) => m.kind === "video").length;
      if (room <= 0) {
        setError(`You can add up to ${LIMITS.videos} video clips.`);
        return;
      }
      for (const file of files.slice(0, room)) {
        bump("videos", 1);
        try {
          const item = await uploadVideo(file, { userId, orderId, section: "gallery" });
          const [signed] = await withSignedUrls([item]);
          setItems((prev) => [...prev, signed]);
        } catch (e) {
          setError(friendlyError(e));
        } finally {
          bump("videos", -1);
        }
      }
    },
    [items, orderId, userId, requireAccount],
  );

  const addVoice = useCallback(
    async (blob: Blob, seconds: number, key: string) => {
      if (!requireAccount() || !orderId || !userId) return;
      const section = `voice:${key}`;
      bump(section, 1);
      setError(null);
      try {
        const item = await uploadVoice(blob, seconds, { userId, orderId, section });
        const [signed] = await withSignedUrls([item]);
        setItems((prev) => [...prev, signed]);
        // Turn speech into text for the lyric writer (runs on the server; ignore failures).
        callFunction("transcribe-voice", { media_id: item.id }).catch(() => {});
      } catch (e) {
        setError(friendlyError(e));
      } finally {
        bump(section, -1);
      }
    },
    [orderId, userId, requireAccount],
  );

  const remove = useCallback(async (item: MediaItem) => {
    setError(null);
    try {
      await deleteMedia(item);
      setItems((prev) => prev.filter((m) => m.id !== item.id));
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);

  const removeSection = useCallback(
    async (section: string) => {
      const toRemove = items.filter((m) => m.section === section || m.section === `voice:${section}`);
      for (const m of toRemove) await remove(m);
    },
    [items, remove],
  );

  const setCaption = useCallback((id: string, caption: string) => {
    setItems((prev) => prev.map((m) => (m.id === id ? { ...m, caption } : m)));
    window.clearTimeout(captionTimers.current[id]);
    captionTimers.current[id] = window.setTimeout(async () => {
      const { error: err } = await supabase.from("media").update({ caption: caption.slice(0, 300) }).eq("id", id);
      if (err) setError(friendlyError(err));
    }, 900);
  }, []);

  const value = useMemo<MediaCtx>(
    () => ({
      enabled,
      items,
      loading,
      pending,
      error,
      clearError: () => setError(null),
      photoCount,
      videoCount,
      bySection: (section) => items.filter((m) => m.section === section),
      addPhotos,
      addVideos,
      addVoice,
      remove,
      removeSection,
      setCaption,
      requireAccount,
    }),
    [enabled, items, loading, pending, error, photoCount, videoCount, addPhotos, addVideos, addVoice, remove, removeSection, setCaption, requireAccount],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMedia(): MediaCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useMedia must be inside MediaProvider");
  return ctx;
}
