import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Stars } from "../components/ui";
import { guessCountry } from "../lib/countries";
import { useT } from "../lib/i18n";
import { currencyForCountry, formatMoney, PACKAGES, PRICES } from "../lib/pricing";
import { OCCASIONS } from "../lib/story";
import { isConfigured, supabase } from "../lib/supabase";
import { BUSINESS } from "../lib/business";
import { SAMPLE_SHARE_PATH } from "../components/DemoBanner";
import { DEMO } from "../lib/supabase";

interface PublicReview {
  id: string;
  rating: number;
  comment: string | null;
  display_name: string | null;
}

export function Home() {
  const t = useT();
  const [params] = useSearchParams();
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const currency = currencyForCountry(guessCountry());

  // Remember a friend's referral code from links like storytune.app/?ref=ST7KQ2MX
  useEffect(() => {
    const ref = params.get("ref");
    if (ref) {
      try {
        localStorage.setItem("st-ref", ref.toUpperCase().slice(0, 20));
      } catch {
        /* ignore */
      }
    }
  }, [params]);

  useEffect(() => {
    if (!isConfigured) return;
    supabase
      .from("reviews")
      .select("id, rating, comment, display_name")
      .eq("show_on_home", true)
      .order("created_at", { ascending: false })
      .limit(6)
      .then(({ data }) => setReviews((data as PublicReview[]) ?? []));
  }, []);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <h1>
              {t("Their life story,")} <em>{t("sung as a song.")}</em>
            </h1>
            <p className="lead">
              {t("Tell us about someone you love – their childhood, their struggles, the little things only family knows. We turn it into a personalised song in any language. A gift they will play forever.")}
            </p>
            <div className="row" style={{ marginTop: 22 }}>
              <Link to="/create" className="btn btn-gold">
                🎵 {t("Start their song")}
              </Link>
              <a href="#how" className="btn btn-outline" style={{ borderColor: "var(--gold-light)", color: "var(--cream)" }}>
                {t("How it works")}
              </a>
            </div>
            <div className="trust">
              <span>✓ {t("Any language in the world")}</span>
              <span>✓ {t("You approve the lyrics first")}</span>
              <span>✓ {t("Private & secure")}</span>
            </div>
          </div>
          <div className="hero-card" aria-label={t("Example lyrics")}>
            <div className="small" style={{ color: "var(--gold-light)", letterSpacing: 1, textTransform: "uppercase" }}>
              {t("From a real-style example")}
            </div>
            <div className="hero-lyric">
              <p style={{ margin: "10px 0" }}>
                Gongura pickle on Sunday rice,
                <br />
                five-a.m. prayers, your gentle advice…
              </p>
              <p style={{ margin: 0 }}>
                <b>Amma, Amma</b>, you held the sky,
                <br />
                when the storms came in, you taught us to fly.
              </p>
            </div>
            <div className="small" style={{ color: "var(--cream-3)", marginTop: 10 }}>
              {t("Every line comes from the story you tell us.")}
            </div>
            {DEMO && (
              <Link to={SAMPLE_SHARE_PATH} className="btn btn-light btn-sm" style={{ marginTop: 12 }}>
                ▶ {t("Hear a sample song page")}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <h2 className="center">{t("How it works")}</h2>
          <p className="center muted" style={{ maxWidth: 560, margin: "0 auto 26px" }}>
            {t("Simple questions, step by step. Type or just speak – you can record voice notes in your own language.")}
          </p>
          <div className="steps-list">
            {[
              [t("Tell their story"), t("Answer friendly questions about their life, people, struggles and special memories. Add photos.")],
              [t("We write the lyrics"), t("Our songwriter turns your memories into lyrics in your chosen language, with their name in the chorus.")],
              [t("You approve"), t("Read the lyrics. Happy? Approve. Want something changed? One change is free.")],
              [t("Get your song"), t("We make the song and send it by email, with a beautiful page to share on WhatsApp.")],
            ].map(([title, text], i) => (
              <div className="how-step" key={title}>
                <div className="num">{i + 1}</div>
                <h3>{title}</h3>
                <p className="muted" style={{ margin: 0 }}>
                  {text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container center">
          <h2>{t("For every special moment")}</h2>
          <div className="chips" style={{ justifyContent: "center", marginTop: 16 }}>
            {OCCASIONS.filter((o) => o.id !== "other").map((o) => (
              <Link key={o.id} to="/create" className="chip" style={{ textDecoration: "none", color: "inherit" }}>
                <span aria-hidden>{o.emoji}</span> {t(o.label)}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="pricing">
        <div className="container">
          <h2 className="center">{t("Simple prices")}</h2>
          <p className="center muted">{t("One-time payment. No subscription.")}</p>
          <div className="price-grid" style={{ marginTop: 20 }}>
            {PACKAGES.map((p) => (
              <div className="card" key={p.id} style={{ position: "relative" }}>
                {p.popular && <span className="badge badge-gold ribbon">{t("Most loved")}</span>}
                <h3>{t(p.name)}</h3>
                <div className="package-price">{formatMoney(PRICES[currency][p.id], currency)}</div>
                <ul className="muted small" style={{ paddingLeft: 18 }}>
                  {p.includes.map((x) => (
                    <li key={x}>{t(x)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="center small muted" style={{ marginTop: 14 }}>
            {t("Need it today? Add Express same-day delivery for {price}.", { price: formatMoney(PRICES[currency].express, currency) })}
          </p>
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="section section-alt">
          <div className="container">
            <h2 className="center">{t("What families say")}</h2>
            <div className="price-grid" style={{ marginTop: 18 }}>
              {reviews.map((r) => (
                <div className="card" key={r.id}>
                  <Stars value={r.rating} />
                  <p className="quote">“{r.comment}”</p>
                  <div className="muted small">— {r.display_name || t("A happy customer")}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container narrow">
          <h2 className="center">{t("Questions")}</h2>
          {[
            [t("Which languages can I choose?"), t("Any language in the world – Telugu, Hindi, Tamil, Arabic, Spanish, even dialects. If it is not in our list, just type it.")],
            [t("How long does it take?"), t("Usually {days} after you approve the lyrics. Choose Express for same-day delivery.", { days: BUSINESS.deliveryTime })],
            [t("Who can see our story and photos?"), t("Only you and our song team. Your story and photos are deleted {days} days after delivery, and you can delete them any time.", { days: BUSINESS.retentionDays })],
            [t("What if I don't like the lyrics?"), t("You read the lyrics before we make the song, and one change is free.")],
          ].map(([q, a]) => (
            <details className="card" key={q}>
              <summary style={{ fontWeight: 700, cursor: "pointer" }}>{q}</summary>
              <p className="muted" style={{ margin: "10px 0 0" }}>
                {a}
              </p>
            </details>
          ))}
          <div className="cta-banner" style={{ marginTop: 28 }}>
            <h3>{t("Give a gift they will never forget")}</h3>
            <p>{t("It takes about 15 minutes to tell their story.")}</p>
            <Link to="/create" className="btn btn-gold">
              {t("Start their song")}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
