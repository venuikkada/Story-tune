import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { AudioPlayer, LyricsView, Slideshow, type ShareData } from "../components/SongView";
import { Spinner } from "../components/ui";
import { callFunction } from "../lib/api";
import { useT } from "../lib/i18n";

const OCCASION_LINE: Record<string, string> = {
  birthday: "Happy Birthday",
  anniversary: "Happy Anniversary",
  wedding: "For your wedding",
  retirement: "Happy Retirement",
  memorial: "In loving memory",
  "thank-you": "Thank you",
};

/** The page the loved one opens. Private link, not listed on Google. */
export default function SharePage() {
  const t = useT();
  const { token } = useParams();
  const [song, setSong] = useState<ShareData | null>(null);
  const [missing, setMissing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showSticky, setShowSticky] = useState(false);

  // Show the bottom "make your own" bar only after scrolling past the player.
  useEffect(() => {
    const onScroll = () => setShowSticky(window.scrollY > window.innerHeight * 0.8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    if (!token) return;
    callFunction<ShareData>("share", { token })
      .then((data) => {
        setSong(data);
        if (data.person_name) document.title = `A song for ${data.person_name} · StoryTune`;
      })
      .catch(() => setMissing(true));
  }, [token]);

  if (missing) {
    return (
      <div className="container narrow page center">
        <h1>{t("This song link is not available")}</h1>
        <p className="muted">{t("Please check the link, or ask the person who sent it.")}</p>
        <Link to="/" className="btn btn-primary">
          {t("Visit StoryTune")}
        </Link>
      </div>
    );
  }
  if (!song) return <Spinner />;

  const occasion = song.occasion ? OCCASION_LINE[song.occasion] ?? song.occasion : "";

  return (
    <>
      <section className="song-hero">
        <div className="container narrow">
          {occasion && <div className="sub">{t(occasion)}</div>}
          <h1>{song.person_name}</h1>
          <div className="sub">{song.title ? `“${song.title}”` : t("A song made from your life story")}</div>
          <Slideshow photos={song.photos} playing={playing} />
          {song.audio_url && <AudioPlayer src={song.audio_url} onPlayingChange={setPlaying} />}
          {!playing && song.audio_url && (
            <p className="small" style={{ color: "var(--gold-light)", marginTop: 12 }}>
              ▶ {t("Press play – someone who loves you made this.")}
            </p>
          )}
        </div>
      </section>

      <div className="container narrow page">
        {song.video_url && (
          <div className="card" style={{ padding: 8, marginBottom: 16 }}>
            <video src={song.video_url} controls playsInline preload="metadata" style={{ width: "100%", borderRadius: 12 }} />
          </div>
        )}
        <div className="card">
          <h2 style={{ fontSize: "1.3rem" }}>{t("Lyrics")}</h2>
          <LyricsView native={song.native_text} romanised={song.romanised_text} />
        </div>
        {(song.audio_download_url || song.video_download_url) && (
          <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
            {song.audio_download_url && (
              <a className="btn btn-outline btn-sm" href={song.audio_download_url}>
                ⬇ {t("Download song")}
              </a>
            )}
            {song.video_download_url && (
              <a className="btn btn-outline btn-sm" href={song.video_download_url}>
                ⬇ {t("Download video")}
              </a>
            )}
          </div>
        )}
        <div className="cta-banner" style={{ marginTop: 24 }}>
          <h3>{t("Want a song for someone you love?")}</h3>
          <p>{t("Tell us their story. We turn it into a song in any language.")}</p>
          <Link to="/" className="btn btn-gold">
            {t("Make one at StoryTune")}
          </Link>
        </div>
      </div>

      {showSticky && (
        <div className="sticky-cta">
          <span>{t("Want a song for someone you love?")}</span>
          <Link to="/" className="btn btn-gold btn-sm">
            {t("Make one at StoryTune")}
          </Link>
        </div>
      )}
    </>
  );
}
