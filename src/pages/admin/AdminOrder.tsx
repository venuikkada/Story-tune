import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ErrorBox, Modal, Spinner, StatusBadge, copyText } from "../../components/ui";
import { callFunction, friendlyError } from "../../lib/api";
import { formatDate, STATUS_LABEL } from "../../lib/format";
import { resolveUrl } from "../../lib/demo/urls";
import { withSignedUrls, type MediaItem } from "../../lib/media";
import { labelFor, MEMORY_FIELDS, normaliseStory, OCCASIONS, type Story } from "../../lib/story";
import { SONG_BUCKET, supabase } from "../../lib/supabase";
import { orderedPhotos } from "../wizard/steps";
import { AdminNav, money, PACKAGE_SHORT } from "./shared";

interface Lyrics {
  title: string;
  title_romanised?: string;
  native_text: string;
  romanised_text: string;
  style_prompt: string;
  pronunciation_note?: string;
  notes_for_admin?: string;
  details_used?: string[];
  sections?: { label: string; photo_ids: string[] }[];
  model?: string;
  version?: number;
  generated_at?: string;
}

interface Order {
  id: string;
  order_no: number;
  user_id: string;
  status: string;
  story: Story;
  person_name: string | null;
  song_language: string | null;
  package: string | null;
  express: boolean;
  country: string | null;
  currency: string | null;
  amount_subtotal: number | null;
  discount_amount: number;
  credit_applied: number;
  amount_total: number | null;
  payment_provider: string | null;
  payment_id: string | null;
  referral_code_used: string | null;
  paid_at: string | null;
  lyrics: Lyrics | null;
  lyrics_status: string;
  lyrics_error: string | null;
  change_request: string | null;
  change_used: boolean;
  approved_at: string | null;
  song_audio_path: string | null;
  song_video_path: string | null;
  delivered_at: string | null;
  share_token: string;
  story_deleted_at: string | null;
  admin_notes: string | null;
  created_at: string;
  profiles: { email: string | null; full_name: string | null } | null;
}

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  display_name: string | null;
  show_on_home: boolean;
}

const STATUSES = ["draft", "new", "paid", "lyrics_ready", "awaiting_approval", "making_song", "delivered", "cancelled"];

function slug(s: string): string {
  return s.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40);
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function AdminOrder() {
  const { id } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [events, setEvents] = useState<{ status: string; created_at: string }[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [lyrics, setLyrics] = useState<Lyrics>({ title: "", native_text: "", romanised_text: "", style_prompt: "" });
  const [notes, setNotes] = useState("");
  const [songUrls, setSongUrls] = useState<{ audio?: string; video?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [regenOpen, setRegenOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [preview, setPreview] = useState<MediaItem | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: err } = await supabase.from("orders").select("*, profiles(email, full_name)").eq("id", id).maybeSingle();
    if (err || !data) {
      setError(err ? friendlyError(err) : "Order not found");
      return;
    }
    const o = { ...(data as unknown as Order), story: normaliseStory((data as { story: unknown }).story) };
    setOrder(o);
    setNotes(o.admin_notes ?? "");
    if (o.lyrics) setLyrics({ ...o.lyrics });
    const [{ data: m }, { data: ev }, { data: rv }] = await Promise.all([
      supabase.from("media").select("*").eq("order_id", id).order("created_at"),
      supabase.from("order_events").select("status, created_at").eq("order_id", id).order("created_at"),
      supabase.from("reviews").select("*").eq("order_id", id).maybeSingle(),
    ]);
    setMedia(await withSignedUrls((m ?? []) as MediaItem[]));
    setEvents((ev as { status: string; created_at: string }[]) ?? []);
    setReview((rv as Review) ?? null);
    const paths = [o.song_audio_path, o.song_video_path];
    const urls: { audio?: string; video?: string } = {};
    for (const [i, p] of paths.entries()) {
      if (!p) continue;
      const { data: s } = await supabase.storage.from(SONG_BUCKET).createSignedUrl(p, 60 * 60 * 4);
      if (s) urls[i === 0 ? "audio" : "video"] = resolveUrl(s.signedUrl);
    }
    setSongUrls(urls);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // While the AI is writing, check every few seconds.
  useEffect(() => {
    if (order?.lyrics_status !== "generating") return;
    const timer = window.setInterval(async () => {
      const { data } = await supabase.from("orders").select("lyrics_status").eq("id", order.id).single();
      if (data && data.lyrics_status !== "generating") {
        window.clearInterval(timer);
        load();
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [order?.lyrics_status, order?.id, load]);

  const photos = useMemo(() => (order ? orderedPhotos(media, order.story) : []), [media, order]);
  const photoById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const favourites = new Set(order?.story.gallery.favourites ?? []);

  async function run(label: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(label);
    setError(null);
    setMessage(null);
    try {
      await fn();
      if (done) setMessage(done);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  const adminAction = (action: string, extra: Record<string, unknown> = {}) => callFunction("admin-action", { order_id: id, action, ...extra });

  async function saveLyrics() {
    if (!order) return;
    await run(
      "save",
      async () => {
        const next = { ...(order.lyrics ?? {}), ...lyrics };
        const patch: Record<string, unknown> = { lyrics: next, lyrics_status: "ready" };
        if (order.status === "paid") patch.status = "lyrics_ready";
        const { error: err } = await supabase.from("orders").update(patch).eq("id", order.id);
        if (err) throw err;
      },
      "Lyrics saved.",
    );
  }

  async function uploadSong(kind: "audio" | "video", file: File) {
    if (!order) return;
    await run(
      `upload-${kind}`,
      async () => {
        const ext = (file.name.split(".").pop() || (kind === "audio" ? "mp3" : "mp4")).toLowerCase();
        const path = `${order.id}/${kind === "audio" ? "song" : "video"}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from(SONG_BUCKET).upload(path, file, { contentType: file.type || undefined });
        if (upErr) throw upErr;
        const old = kind === "audio" ? order.song_audio_path : order.song_video_path;
        const { error: err } = await supabase.from("orders").update(kind === "audio" ? { song_audio_path: path } : { song_video_path: path }).eq("id", order.id);
        if (err) throw err;
        if (old) await supabase.storage.from(SONG_BUCKET).remove([old]);
      },
      `${kind === "audio" ? "MP3" : "MP4"} uploaded.`,
    );
  }

  async function downloadZip() {
    if (!order) return;
    await run("zip", async () => {
      const { zipSync, strToU8 } = await import("fflate");
      const files: Record<string, Uint8Array> = {};
      const lines: string[] = [];
      for (const [i, p] of photos.entries()) {
        if (!p.url) continue;
        const res = await fetch(p.url);
        const buf = new Uint8Array(await res.arrayBuffer());
        const name = `${String(i + 1).padStart(2, "0")}${favourites.has(p.id) ? "_FAV" : ""}${p.caption ? "_" + slug(p.caption) : ""}.jpg`;
        files[`photos/${name}`] = buf;
        lines.push(`${name}\t${p.section}\t${p.caption ?? ""}`);
      }
      files["captions.txt"] = strToU8(lines.join("\n"));
      if (order.lyrics) {
        files["lyrics-native.txt"] = strToU8(`${order.lyrics.title}\n\n${order.lyrics.native_text}`);
        files["lyrics-romanised.txt"] = strToU8(`${order.lyrics.title_romanised ?? ""}\n\n${order.lyrics.romanised_text}`);
        files["style-prompt.txt"] = strToU8(order.lyrics.style_prompt ?? "");
        const plan = (order.lyrics.sections ?? [])
          .map((s) => `${s.label}: ${(s.photo_ids ?? []).map((pid) => photos.findIndex((p) => p.id === pid) + 1).filter((n) => n > 0).join(", ")}`)
          .join("\n");
        files["photo-order-for-video.txt"] = strToU8(plan);
      }
      const zipped = zipSync(files, { level: 0 });
      download(new Blob([zipped as BlobPart], { type: "application/zip" }), `storytune-${order.order_no}-${slug(order.person_name ?? "photos")}.zip`);
    });
  }

  async function copy(label: string, text: string) {
    const ok = await copyText(text);
    setMessage(ok ? `${label} copied.` : "Could not copy – select and copy by hand.");
  }

  if (error && !order) return <div className="container page"><ErrorBox error={error} /></div>;
  if (!order) return <Spinner />;

  const s = order.story;
  const voice = media.filter((m) => m.kind === "voice");
  const videos = media.filter((m) => m.kind === "video");
  const sectionPhotos = (section: string) => media.filter((m) => m.kind === "photo" && m.section === section);
  const shareUrl = `${window.location.origin}/s/${order.share_token}`;
  const paid = !["draft", "new"].includes(order.status);

  const Thumbs = ({ items }: { items: MediaItem[] }) =>
    items.length ? (
      <div className="thumbs" style={{ marginTop: 8 }}>
        {items.map((p) => (
          <button key={p.id} type="button" className="thumb" style={{ border: 0, padding: 0, cursor: "zoom-in" }} onClick={() => setPreview(p)}>
            <img src={p.thumbUrl} alt={p.caption ?? ""} loading="lazy" />
          </button>
        ))}
      </div>
    ) : null;

  const KV = ({ rows }: { rows: [string, ReactNode][] }) => (
    <dl className="kv">
      {rows
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );

  return (
    <div className="container page">
      <AdminNav />
      <div className="row-between">
        <h1 style={{ margin: 0, fontSize: "1.7rem" }}>
          #{order.order_no} · {order.person_name ?? "—"} {order.express && <span className="badge badge-gold">⚡ EXPRESS</span>}
        </h1>
        <StatusBadge status={order.status} label={STATUS_LABEL[order.status] ?? order.status} />
      </div>
      <p className="muted small">
        {order.profiles?.email} · {order.song_language} · {PACKAGE_SHORT[order.package ?? ""] ?? "no package"} · {order.country} · {money(order.amount_total, order.currency)}
        {order.discount_amount ? ` (ref ${order.referral_code_used} −${money(order.discount_amount, order.currency)})` : ""}
        {order.credit_applied ? ` (credit −${money(order.credit_applied, order.currency)})` : ""} · paid {formatDate(order.paid_at, true) || "—"} via {order.payment_provider ?? "—"}
      </p>

      {message && <div className="alert alert-ok">{message}</div>}
      <ErrorBox error={error} />
      {order.change_request && order.status === "lyrics_ready" && (
        <div className="alert alert-warn">
          <b>Customer asked for a change:</b> {order.change_request}
        </div>
      )}
      {order.story_deleted_at && <div className="alert alert-info">Story and photos were deleted on {formatDate(order.story_deleted_at)}.</div>}

      {/* ---------- Actions ---------- */}
      <div className="card">
        <h3>Actions</h3>
        <div className="admin-actions">
          {paid && (
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy || order.lyrics_status === "generating"} onClick={() => setRegenOpen(true)}>
              {order.lyrics_status === "generating" ? "✍️ AI is writing…" : order.lyrics ? "↻ Regenerate lyrics" : "✍️ Generate lyrics"}
            </button>
          )}
          {["lyrics_ready", "paid", "awaiting_approval"].includes(order.status) && (
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || !order.lyrics?.native_text} onClick={() => run("send", () => adminAction("send_for_approval"), "Lyrics emailed to the customer for approval.")}>
              📧 Send lyrics for approval
            </button>
          )}
          {["lyrics_ready", "awaiting_approval"].includes(order.status) && (
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => run("making", () => adminAction("set_status", { status: "making_song" }), "Marked as making song.")}>
              Skip approval → Making song
            </button>
          )}
          {paid && (
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy || photos.length === 0} onClick={downloadZip}>
              {busy === "zip" ? <Spinner small /> : `⬇ Download all photos (${photos.length})`}
            </button>
          )}
          {order.status !== "delivered" && paid && (
            <button type="button" className="btn btn-gold btn-sm" disabled={!!busy || (!order.song_audio_path && !order.song_video_path)} onClick={() => window.confirm("Mark delivered and email the customer?") && run("deliver", () => adminAction("deliver"), "Delivered! The customer has been emailed.")}>
              ✓ Mark delivered & email
            </button>
          )}
          {order.status === "delivered" && (
            <>
              <a className="btn btn-outline btn-sm" href={shareUrl} target="_blank" rel="noreferrer">
                Open share page
              </a>
              <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => run("resend", () => adminAction("resend_delivery_email"), "Delivery email sent again.")}>
                Resend delivery email
              </button>
            </>
          )}
          <select
            className="select"
            style={{ width: "auto", minHeight: 40, padding: "4px 10px" }}
            value={order.status}
            aria-label="Set status"
            onChange={(e) => window.confirm(`Change status to "${STATUS_LABEL[e.target.value]}"? (No email is sent.)`) && run("status", () => adminAction("set_status", { status: e.target.value }), "Status changed.")}
          >
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                Set: {STATUS_LABEL[st]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ---------- Lyrics ---------- */}
      {paid && (
        <div className="card">
          <div className="row-between">
            <h3 style={{ margin: 0 }}>Lyrics {order.lyrics?.version ? <span className="muted small">v{order.lyrics.version}</span> : null}</h3>
            <span className="small muted">{order.lyrics?.generated_at ? `AI draft ${formatDate(order.lyrics.generated_at, true)}` : ""}</span>
          </div>
          {order.lyrics_status === "generating" && (
            <div className="alert alert-info row" style={{ marginTop: 10 }}>
              <Spinner small /> The AI is writing the lyrics. This usually takes 1–2 minutes.
            </div>
          )}
          {order.lyrics_status === "error" && <div className="alert alert-error" style={{ marginTop: 10 }}>AI error: {order.lyrics_error}</div>}
          {order.lyrics?.notes_for_admin && (
            <div className="alert alert-warn small" style={{ marginTop: 10 }}>
              <b>AI notes:</b> {order.lyrics.notes_for_admin}
            </div>
          )}
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="ly-title">Title</label>
            <input id="ly-title" className="input" value={lyrics.title} onChange={(e) => setLyrics({ ...lyrics, title: e.target.value })} />
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="ly-native">Lyrics – native script</label>
              <textarea id="ly-native" className="textarea lyrics-editor" value={lyrics.native_text} onChange={(e) => setLyrics({ ...lyrics, native_text: e.target.value })} />
              <div className="hint">Use [Verse 1], [Chorus], [Bridge] on their own lines for headings.</div>
            </div>
            <div className="field">
              <label htmlFor="ly-roman">Lyrics – English letters (romanised)</label>
              <textarea id="ly-roman" className="textarea lyrics-editor" value={lyrics.romanised_text} onChange={(e) => setLyrics({ ...lyrics, romanised_text: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="ly-style">Music style prompt</label>
            <textarea id="ly-style" className="textarea" value={lyrics.style_prompt} onChange={(e) => setLyrics({ ...lyrics, style_prompt: e.target.value })} />
          </div>
          {order.lyrics?.pronunciation_note && (
            <p className="small">
              <b>Pronunciation:</b> {order.lyrics.pronunciation_note}
            </p>
          )}
          <div className="admin-actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={saveLyrics}>
              {busy === "save" ? <Spinner small /> : "💾 Save lyrics"}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => copy("Lyrics", `${lyrics.title}\n\n${lyrics.native_text}`)}>
              📋 Copy lyrics
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => copy("Romanised lyrics", lyrics.romanised_text)}>
              📋 Copy romanised
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => copy("Style prompt", lyrics.style_prompt)}>
              📋 Copy style prompt
            </button>
          </div>
          {!!order.lyrics?.details_used?.length && (
            <details style={{ marginTop: 12 }}>
              <summary className="small">Story details the AI used ({order.lyrics.details_used.length})</summary>
              <ul className="small">
                {order.lyrics.details_used.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </details>
          )}
          {!!order.lyrics?.sections?.length && (
            <details style={{ marginTop: 8 }}>
              <summary className="small">Suggested photo order for the video</summary>
              {order.lyrics.sections.map((sec, i) => (
                <div key={i} style={{ marginTop: 10 }}>
                  <b className="small">{sec.label}</b>
                  <Thumbs items={(sec.photo_ids ?? []).map((pid) => photoById.get(pid)).filter((x): x is MediaItem => !!x)} />
                </div>
              ))}
            </details>
          )}
        </div>
      )}

      {/* ---------- Final files ---------- */}
      {paid && (
        <div className="card">
          <h3>Final song files</h3>
          <div className="grid-2">
            <div>
              <div className="label">MP3 song</div>
              {songUrls.audio && <audio controls src={songUrls.audio} style={{ width: "100%" }} />}
              <label className="btn btn-outline btn-sm" style={{ marginTop: 8 }}>
                {busy === "upload-audio" ? <Spinner small /> : order.song_audio_path ? "Replace MP3" : "Upload MP3"}
                <input type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && uploadSong("audio", e.target.files[0])} />
              </label>
            </div>
            <div>
              <div className="label">MP4 photo video {order.package !== "video" && <span className="optional-tag">(not in package)</span>}</div>
              {songUrls.video && <video controls src={songUrls.video} style={{ width: "100%", borderRadius: 10 }} preload="metadata" />}
              <label className="btn btn-outline btn-sm" style={{ marginTop: 8 }}>
                {busy === "upload-video" ? <Spinner small /> : order.song_video_path ? "Replace MP4" : "Upload MP4"}
                <input type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && uploadSong("video", e.target.files[0])} />
              </label>
            </div>
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Large videos can take a few minutes to upload. Keep this page open.
          </p>
        </div>
      )}

      {/* ---------- Story ---------- */}
      <div className="card">
        <h3>Basics</h3>
        <KV
          rows={[
            ["Name", s.basics.name],
            ["Nickname", s.basics.nickname],
            ["Pronunciation", s.basics.pronunciation],
            ["Relation", s.basics.relation],
            ["Occasion", s.basics.occasion === "other" ? s.basics.occasionOther : labelFor(OCCASIONS, s.basics.occasion)],
            ["Occasion date", s.basics.occasionDate],
            ["Language", s.basics.languageOther || s.basics.language],
            ["Style", s.basics.style === "custom" ? s.basics.styleCustom : s.basics.style],
            ["Mood", s.basics.mood],
            ["Singer", s.basics.singer],
            ["Length", s.basics.length],
          ]}
        />
      </div>

      <div className="card">
        <h3>Life story</h3>
        <KV rows={[["Birthplace", s.life.birthplace], ["Childhood", s.life.childhood], ["Family", s.life.family], ["Education", s.life.education], ["Career", s.life.career]]} />
        {s.life.moments.map((m) => (
          <div className="entry" key={m.id} style={{ marginTop: 10 }}>
            <b>{m.year || "Moment"}</b>: {m.text}
            <Thumbs items={sectionPhotos(`moment:${m.id}`)} />
          </div>
        ))}
      </div>

      {s.people.length > 0 && (
        <div className="card">
          <h3>People</h3>
          {s.people.map((p) => (
            <div className="entry" key={p.id}>
              <b>{p.name}</b> {p.relation && <span className="muted">({p.relation})</span>}
              {p.memory && <p style={{ margin: "6px 0 0" }}>{p.memory}</p>}
              <Thumbs items={sectionPhotos(`person:${p.id}`)} />
            </div>
          ))}
        </div>
      )}

      {s.struggles.length > 0 && (
        <div className="card">
          <h3>Struggles & victories</h3>
          {s.struggles.map((st) => (
            <div className="entry" key={st.id}>
              <span className={`badge mention-${st.mention}`}>{st.mention === "skip" ? "DO NOT MENTION" : st.mention === "proud" ? "Mention proudly" : "Mention gently"}</span>
              <p style={{ margin: "8px 0 4px" }}>
                <b>Hardship:</b> {st.hardship}
              </p>
              <p style={{ margin: 0 }}>
                <b>Overcame:</b> {st.overcame}
              </p>
              <Thumbs items={sectionPhotos(`struggle:${st.id}`)} />
            </div>
          ))}
        </div>
      )}

      {s.qualities.length > 0 && (
        <div className="card">
          <h3>Good qualities</h3>
          <KV rows={s.qualities.map((q) => [q.name, q.example || "—"] as [string, string])} />
        </div>
      )}

      <div className="card">
        <h3>Special memories</h3>
        {MEMORY_FIELDS.map((f) => {
          const text = s.memories[f.key];
          const ph = sectionPhotos(`memory:${f.key}`);
          if (!text && !ph.length) return null;
          return (
            <div key={f.key} style={{ marginBottom: 12 }}>
              <b>{f.label}:</b> {text}
              <Thumbs items={ph} />
            </div>
          );
        })}
      </div>

      <div className="card">
        <h3>Their message</h3>
        <KV rows={[["Should feel", [...s.message.feelings, s.message.feelOther].filter(Boolean).join(", ")], ["Message", s.message.message]]} />
      </div>

      {voice.length > 0 && (
        <div className="card">
          <h3>Voice notes ({voice.length})</h3>
          {voice.map((v) => (
            <div key={v.id} style={{ marginBottom: 12 }}>
              <div className="small">
                <b>{v.section.replace(/^voice:/, "")}</b> · {Math.round(v.duration_sec ?? 0)}s
              </div>
              <audio controls preload="none" src={v.url} style={{ width: "100%" }} />
              {v.transcript && <div className="small muted">“{v.transcript}”</div>}
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h3>
          Gallery · {photos.length} photos · {favourites.size} favourites · {videos.length} videos
        </h3>
        <div className="thumbs" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))" }}>
          {photos.map((p, i) => (
            <button key={p.id} type="button" className="thumb" style={{ border: favourites.has(p.id) ? "3px solid var(--gold)" : 0, padding: 0, cursor: "zoom-in" }} onClick={() => setPreview(p)}>
              <img src={p.thumbUrl} alt={p.caption ?? ""} loading="lazy" />
              <span className="badge" style={{ position: "absolute", bottom: 4, left: 4 }}>
                {i + 1}
                {favourites.has(p.id) ? " ★" : ""}
              </span>
            </button>
          ))}
        </div>
        {videos.length > 0 && (
          <div className="thumbs" style={{ marginTop: 12, gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))" }}>
            {videos.map((v) => (
              <div key={v.id}>
                <video src={v.url} controls preload="metadata" playsInline style={{ width: "100%", borderRadius: 10 }} />
                <a href={v.url} download className="small">
                  Download clip
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {review && (
        <div className="card">
          <h3>Review: {"★".repeat(review.rating)}</h3>
          <p>{review.comment}</p>
          <p className="small muted">— {review.display_name}</p>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={review.show_on_home}
              onChange={(e) => run("review", async () => {
                const { error: err } = await supabase.from("reviews").update({ show_on_home: e.target.checked }).eq("id", review.id);
                if (err) throw err;
              })}
            />
            <span>Show on homepage</span>
          </label>
        </div>
      )}

      <div className="card">
        <h3>Admin notes (private)</h3>
        <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button
          type="button"
          className="btn btn-outline btn-sm"
          style={{ marginTop: 8 }}
          onClick={() => run("notes", async () => {
            const { error: err } = await supabase.from("orders").update({ admin_notes: notes }).eq("id", order.id);
            if (err) throw err;
          }, "Notes saved.")}
        >
          Save notes
        </button>
        <h3 style={{ marginTop: 18 }}>History</h3>
        <ul className="small" style={{ paddingLeft: 18 }}>
          <li>Created {formatDate(order.created_at, true)}</li>
          {events.map((e, i) => (
            <li key={i}>
              {STATUS_LABEL[e.status] ?? e.status} – {formatDate(e.created_at, true)}
            </li>
          ))}
        </ul>
        <Link to="/admin/orders" className="small">
          ← Back to orders
        </Link>
      </div>

      <Modal open={regenOpen} onClose={() => setRegenOpen(false)} title={order.lyrics ? "Regenerate lyrics" : "Generate lyrics"}>
        <p className="small muted">
          The AI writes a new version from the full story{order.change_request ? ", including the customer's change request" : ""}. Your current edits will be replaced (copy them first if needed).
        </p>
        <textarea className="textarea" placeholder="Optional notes for the AI, e.g. Make the chorus shorter, add the Ooty trip, more folk feel" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        <button
          type="button"
          className="btn btn-primary btn-block"
          style={{ marginTop: 12 }}
          disabled={!!busy}
          onClick={() => {
            setRegenOpen(false);
            run("regen", () => callFunction("generate-lyrics", { order_id: order.id, instructions }), "The AI is writing. This page will update when it is done.");
          }}
        >
          ✍️ Write lyrics now
        </button>
      </Modal>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.caption ?? "Photo"}>
        {preview && (
          <>
            <img src={preview.url} alt={preview.caption ?? ""} style={{ width: "100%", borderRadius: 12 }} />
            <p className="small muted">Section: {preview.section}</p>
            <a href={preview.url} download className="btn btn-outline btn-sm">
              Download
            </a>
          </>
        )}
      </Modal>
    </div>
  );
}
