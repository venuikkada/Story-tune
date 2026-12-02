import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { AudioPlayer, LyricsView, ShareButtons, Slideshow, type ShareData } from "../components/SongView";
import { ErrorBox, Spinner, Stars, copyText } from "../components/ui";
import { callFunction, friendlyError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { REFERRAL_PERCENT } from "../lib/pricing";
import { supabase } from "../lib/supabase";

interface Review {
  id?: string;
  rating: number;
  comment: string;
  display_name: string;
}

export default function SongPage() {
  const t = useT();
  const { id } = useParams();
  const { user, profile } = useAuth();
  const [song, setSong] = useState<ShareData | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [review, setReview] = useState<Review>({ rating: 0, comment: "", display_name: "" });
  const [reviewSaved, setReviewSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: order, error: err } = await supabase.from("orders").select("share_token, status").eq("id", id).maybeSingle();
      if (err || !order) {
        setError(err ? friendlyError(err) : t("Song not found."));
        return;
      }
      setStatus(order.status);
      if (order.status !== "delivered") return;
      setToken(order.share_token);
      try {
        setSong(await callFunction<ShareData>("share", { token: order.share_token }));
      } catch (e) {
        setError(friendlyError(e));
      }
      const { data: r } = await supabase.from("reviews").select("id, rating, comment, display_name").eq("order_id", id).maybeSingle();
      if (r) {
        setReview({ id: r.id, rating: r.rating, comment: r.comment ?? "", display_name: r.display_name ?? "" });
        setReviewSaved(true);
      }
    })();
  }, [id, t]);

  useEffect(() => {
    if (profile?.full_name && !review.display_name && !review.id) {
      setReview((r) => ({ ...r, display_name: profile.full_name!.split(" ")[0] }));
    }
  }, [profile, review.display_name, review.id]);

  async function saveReview() {
    if (!user || !id || review.rating < 1) return;
    setError(null);
    const row = { order_id: id, user_id: user.id, rating: review.rating, comment: review.comment.trim().slice(0, 1000), display_name: review.display_name.trim().slice(0, 40) };
    const { error: err } = review.id ? await supabase.from("reviews").update(row).eq("id", review.id) : await supabase.from("reviews").insert(row);
    if (err) setError(friendlyError(err));
    else setReviewSaved(true);
  }

  if (status && status !== "delivered") {
    return (
      <div className="container narrow page center">
        <h1>{t("Your song is not ready yet")}</h1>
        <Link className="btn btn-primary" to={`/order/${id}`}>
          {t("Track my order")}
        </Link>
      </div>
    );
  }
  if (error && !song) return <div className="container narrow page"><ErrorBox error={error} /></div>;
  if (!song || !token) return <Spinner />;

  const shareUrl = `${window.location.origin}/s/${token}`;
  const name = song.person_name ?? "";

  return (
    <>
      <section className="song-hero">
        <div className="container narrow">
          <div className="sub">{t("A song for")}</div>
          <h1>{name}</h1>
          {song.title && <div className="sub">“{song.title}”</div>}
          <Slideshow photos={song.photos} playing={playing} />
          {song.audio_url && <AudioPlayer src={song.audio_url} onPlayingChange={setPlaying} />}
        </div>
      </section>

      <div className="container narrow page">
        <ErrorBox error={error} />
        {song.video_url && (
          <div className="card" style={{ padding: 8, marginBottom: 16 }}>
            <video src={song.video_url} controls playsInline preload="metadata" style={{ width: "100%", borderRadius: 12 }} />
          </div>
        )}

        <div className="card">
          <h2 style={{ fontSize: "1.3rem" }}>{t("Download")}</h2>
          <div className="row">
            {song.audio_download_url && (
              <a className="btn btn-primary" href={song.audio_download_url}>
                ⬇ {t("Song (MP3)")}
              </a>
            )}
            {song.video_download_url && (
              <a className="btn btn-primary" href={song.video_download_url}>
                ⬇ {t("Video (MP4)")}
              </a>
            )}
            {song.package !== "short" && (
              <Link className="btn btn-outline" to={`/card/${token}`}>
                🖼 {t("Lyrics card")}
              </Link>
            )}
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: "1.3rem" }}>{t("Share with {name}", { name })}</h2>
          <p className="muted small">{t("This private link has the song, lyrics and your photos. Only people you send it to can open it.")}</p>
          <div className="row" style={{ marginBottom: 12 }}>
            <input className="input" readOnly value={shareUrl} style={{ flex: 1, minWidth: 0 }} onFocus={(e) => e.target.select()} />
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                setCopied(await copyText(shareUrl));
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? t("Copied!") : t("Copy")}
            </button>
          </div>
          <ShareButtons url={shareUrl} personName={name} />
        </div>

        <div className="card">
          <h2 style={{ fontSize: "1.3rem" }}>{t("Lyrics")}</h2>
          <LyricsView native={song.native_text} romanised={song.romanised_text} />
        </div>

        <div className="card">
          <h2 style={{ fontSize: "1.3rem" }}>{t("How did they react?")}</h2>
          {reviewSaved ? (
            <>
              <Stars value={review.rating} />
              <p className="muted">{t("Thank you for your review! ❤️")}</p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReviewSaved(false)}>
                {t("Edit review")}
              </button>
            </>
          ) : (
            <>
              <Stars value={review.rating} onChange={(rating) => setReview((r) => ({ ...r, rating }))} />
              <textarea className="textarea" style={{ marginTop: 10 }} maxLength={1000} placeholder={t("Tell us what happened when they heard it…")} value={review.comment} onChange={(e) => setReview((r) => ({ ...r, comment: e.target.value }))} />
              <input className="input" style={{ marginTop: 10 }} maxLength={40} placeholder={t("Your first name (shown with the review)")} value={review.display_name} onChange={(e) => setReview((r) => ({ ...r, display_name: e.target.value }))} />
              <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 10 }} disabled={review.rating < 1} onClick={saveReview}>
                {t("Submit review")}
              </button>
            </>
          )}
        </div>

        {profile && (
          <div className="cta-banner" style={{ marginTop: 16 }}>
            <h3>🎁 {t("Give friends {p}% off", { p: REFERRAL_PERCENT })}</h3>
            <p>{t("Your code:")}</p>
            <div className="code-box" style={{ color: "var(--maroon-deep)" }}>
              {profile.referral_code}
            </div>
            <p className="small" style={{ marginTop: 10 }}>
              {t("You get {p}% of their order as credit.", { p: REFERRAL_PERCENT })}
            </p>
            <Link to="/account" className="btn btn-gold btn-sm">
              {t("Share my code")}
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
