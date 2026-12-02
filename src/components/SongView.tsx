import { useEffect, useRef, useState } from "react";
import { splitLyrics } from "../lib/format";
import { useT } from "../lib/i18n";

export interface ShareData {
  person_name: string | null;
  package: "short" | "full" | "video" | null;
  occasion: string | null;
  language: string | null;
  title: string | null;
  title_romanised: string | null;
  native_text: string;
  romanised_text: string;
  audio_url: string | null;
  video_url: string | null;
  audio_download_url: string | null;
  video_download_url: string | null;
  photos: { url: string; caption: string | null }[];
  delivered_at: string | null;
}

function mmss(sec: number): string {
  if (!Number.isFinite(sec)) return "0:00";
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Big, simple audio player (works well on small screens). */
export function AudioPlayer({ src, onPlayingChange }: { src: string; onPlayingChange?: (p: boolean) => void }) {
  const t = useT();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => onPlayingChange?.(playing), [playing, onPlayingChange]);

  return (
    <div className="player">
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
      />
      <button
        type="button"
        className="play-btn"
        aria-label={playing ? t("Pause") : t("Play song")}
        onClick={() => (playing ? audio.current?.pause() : audio.current?.play())}
      >
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="player-track">
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={time}
          aria-label={t("Song position")}
          onChange={(e) => {
            if (audio.current) audio.current.currentTime = Number(e.target.value);
          }}
        />
        <div className="player-time">
          <span>{mmss(time)}</span>
          <span>{mmss(duration)}</span>
        </div>
      </div>
    </div>
  );
}

/** Photo slideshow with gentle fades. Moves faster while the song plays. */
export function Slideshow({ photos, playing }: { photos: { url: string; caption: string | null }[]; playing?: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (photos.length < 2) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % photos.length), playing ? 4500 : 6000);
    return () => window.clearInterval(id);
  }, [photos.length, playing]);
  if (!photos.length) return null;
  return (
    <div className="slideshow" onClick={() => setIndex((i) => (i + 1) % photos.length)}>
      {photos.map((p, i) =>
        // keep only the current, previous and next image in the page (saves memory on cheap phones)
        Math.abs(i - index) <= 1 || (index === 0 && i === photos.length - 1) || (index === photos.length - 1 && i === 0) ? (
          <img key={p.url} src={p.url} alt={p.caption ?? ""} className={i === index ? "show" : ""} loading={i === 0 ? "eager" : "lazy"} />
        ) : null,
      )}
      {photos[index]?.caption && <div className="slide-caption">{photos[index].caption}</div>}
    </div>
  );
}

export function LyricsView({ native, romanised }: { native: string; romanised: string }) {
  const t = useT();
  const same = !romanised.trim() || native.trim() === romanised.trim();
  const [tab, setTab] = useState<"native" | "romanised">("native");
  const sections = splitLyrics(tab === "native" || same ? native : romanised);
  return (
    <div>
      {!same && (
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "native"} onClick={() => setTab("native")}>
            {t("Original script")}
          </button>
          <button role="tab" aria-selected={tab === "romanised"} onClick={() => setTab("romanised")}>
            {t("English letters")}
          </button>
        </div>
      )}
      <div className="lyrics">
        {sections.map((s, i) => (
          <div className="lyrics-section" key={i}>
            {s.label && <div className="lyrics-label">{s.label}</div>}
            {s.lines.map((l, j) => (
              <div key={j}>{l}</div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShareButtons({ url, personName }: { url: string; personName: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const message = t("A song made just for {name}, from the story of their life ❤️ Listen here:", { name: personName });
  const wa = `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`;
  const mail = `mailto:?subject=${encodeURIComponent(t("A song for {name}", { name: personName }))}&body=${encodeURIComponent(`${message}\n\n${url}`)}`;

  async function nativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({ title: t("A song for {name}", { name: personName }), text: message, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="stack">
      <a className="btn btn-block" style={{ background: "#25D366", color: "#fff" }} href={wa} target="_blank" rel="noreferrer">
        {t("Share on WhatsApp")}
      </a>
      <button
        type="button"
        className="btn btn-block"
        style={{ background: "linear-gradient(90deg,#f58529,#dd2a7b,#8134af)", color: "#fff" }}
        onClick={nativeShare}
      >
        {copied ? t("Link copied! Paste it in your Instagram story or bio") : t("Share on Instagram")}
      </button>
      <a className="btn btn-outline btn-block" href={mail}>
        {t("Share by email")}
      </a>
      <p className="small muted center" style={{ margin: 0 }}>
        {t("Tip: download the video and post it as an Instagram Reel or WhatsApp status.")}
      </p>
    </div>
  );
}
