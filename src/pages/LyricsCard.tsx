import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { ShareData } from "../components/SongView";
import { Spinner } from "../components/ui";
import { callFunction } from "../lib/api";
import { splitLyrics } from "../lib/format";
import { useT } from "../lib/i18n";

/** Printable lyrics card ("Save as PDF" from the print dialog, or print and frame it). */
export default function LyricsCard() {
  const t = useT();
  const { token } = useParams();
  const [song, setSong] = useState<ShareData | null>(null);
  const [missing, setMissing] = useState(false);
  const [script, setScript] = useState<"native" | "romanised">("native");

  useEffect(() => {
    if (!token) return;
    callFunction<ShareData>("share", { token })
      .then(setSong)
      .catch(() => setMissing(true));
  }, [token]);

  if (missing) {
    return (
      <div className="container narrow page center">
        <h1>{t("This song link is not available")}</h1>
        <Link to="/">{t("Visit StoryTune")}</Link>
      </div>
    );
  }
  if (!song) return <Spinner />;

  const hasRoman = song.romanised_text.trim() && song.romanised_text.trim() !== song.native_text.trim();
  const sections = splitLyrics(script === "native" ? song.native_text : song.romanised_text);

  return (
    <div className="container narrow page">
      <div className="no-print row" style={{ justifyContent: "center" }}>
        {hasRoman && (
          <div className="tabs" role="tablist" style={{ marginBottom: 0 }}>
            <button role="tab" aria-selected={script === "native"} onClick={() => setScript("native")}>
              {t("Original script")}
            </button>
            <button role="tab" aria-selected={script === "romanised"} onClick={() => setScript("romanised")}>
              {t("English letters")}
            </button>
          </div>
        )}
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          🖨 {t("Print / Save as PDF")}
        </button>
      </div>

      <article className="lyrics-card">
        <div className="ornament">✦ ♪ ✦</div>
        <div className="small muted">{t("A song for")}</div>
        <h1>{song.person_name}</h1>
        {song.title && <div className="card-title">“{script === "native" ? song.title : song.title_romanised || song.title}”</div>}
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
        <div className="ornament">✦ ♪ ✦</div>
        <div className="card-foot">StoryTune · Created by Venu Brushwood</div>
      </article>

      <p className="no-print small muted center">{t("Tip: in the print window choose “Save as PDF” to keep a copy or send it on WhatsApp.")}</p>
    </div>
  );
}
