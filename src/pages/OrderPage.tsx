import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { LyricsView } from "../components/SongView";
import { ErrorBox, Modal, Spinner, StatusBadge } from "../components/ui";
import { callFunction, friendlyError } from "../lib/api";
import { BUSINESS } from "../lib/business";
import { formatDate, STATUS_HELP, STATUS_LABEL, STATUS_STEPS, statusIndex } from "../lib/format";
import { useT } from "../lib/i18n";
import { formatMoney, type Currency } from "../lib/pricing";
import { supabase } from "../lib/supabase";

interface Order {
  id: string;
  order_no: number;
  status: string;
  person_name: string | null;
  song_language: string | null;
  package: string | null;
  express: boolean;
  currency: Currency | null;
  amount_total: number | null;
  paid_at: string | null;
  lyrics: { title?: string; native_text?: string; romanised_text?: string } | null;
  change_used: boolean;
  change_request: string | null;
  story_deleted_at: string | null;
  created_at: string;
}

interface OrderEvent {
  status: string;
  created_at: string;
}

export default function OrderPage() {
  const t = useT();
  const { id } = useParams();
  const [params] = useSearchParams();
  const justPaid = params.get("paid") === "1";
  const [order, setOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeNote, setChangeNote] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: err } = await supabase
      .from("orders")
      .select("id, order_no, status, person_name, song_language, package, express, currency, amount_total, paid_at, lyrics, change_used, change_request, story_deleted_at, created_at")
      .eq("id", id)
      .maybeSingle();
    if (err) setError(friendlyError(err));
    setOrder((data as Order) ?? null);
    const { data: ev } = await supabase.from("order_events").select("status, created_at").eq("order_id", id).order("created_at");
    setEvents((ev as OrderEvent[]) ?? []);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Just paid: the payment confirmation can take a few seconds to arrive.
  useEffect(() => {
    if (!order || order.status !== "new" || !justPaid) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries++;
      load();
      if (tries > 24) window.clearInterval(timer);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [order, justPaid, load]);

  async function act(action: "approve_lyrics" | "request_change" | "delete_story", note?: string) {
    setBusy(true);
    setError(null);
    try {
      await callFunction("order-action", { order_id: id, action, note });
      setChangeOpen(false);
      setDeleteOpen(false);
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;
  if (!order) {
    return (
      <div className="container narrow page center">
        <h1>{t("Order not found")}</h1>
        <Link to="/account">{t("Go to my songs")}</Link>
      </div>
    );
  }

  const current = statusIndex(order.status);
  const eventDate = (s: string) => events.filter((e) => e.status === s).pop()?.created_at;

  return (
    <div className="container narrow page">
      {justPaid && order.status !== "new" && (
        <div className="alert alert-ok">
          🎉 {t("Thank you! Payment received. We have emailed you a confirmation.")}
        </div>
      )}
      {justPaid && order.status === "new" && (
        <div className="alert alert-info row">
          <Spinner small /> {t("Confirming your payment… this can take a minute.")}
        </div>
      )}

      <div className="row-between">
        <h1 style={{ margin: 0, fontSize: "1.7rem" }}>{order.person_name ? t("Song for {name}", { name: order.person_name }) : t("Your song")}</h1>
        <StatusBadge status={order.status} label={t(STATUS_LABEL[order.status] ?? order.status)} />
      </div>
      <p className="muted small">
        {t("Order")} #{order.order_no} · {order.song_language}
        {order.express ? ` · ⚡ ${t("Express")}` : ""}
        {order.amount_total != null && order.currency ? ` · ${formatMoney(order.amount_total, order.currency)}` : ""}
      </p>
      <p>{t(STATUS_HELP[order.status] ?? "")}</p>
      <ErrorBox error={error} />

      {order.status === "new" && (
        <Link to={`/create/${order.id}?step=9`} className="btn btn-gold btn-block">
          {t("Complete payment")}
        </Link>
      )}

      {order.status === "awaiting_approval" && order.lyrics?.native_text && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2 style={{ fontSize: "1.35rem" }}>{order.lyrics.title ? `“${order.lyrics.title}”` : t("Your lyrics")}</h2>
          <LyricsView native={order.lyrics.native_text} romanised={order.lyrics.romanised_text ?? ""} />
          <hr className="divider" />
          <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => act("approve_lyrics")}>
            {busy ? <Spinner small /> : `✓ ${t("I love it – approve lyrics")}`}
          </button>
          {!order.change_used ? (
            <button type="button" className="btn btn-outline btn-block" style={{ marginTop: 10 }} onClick={() => setChangeOpen(true)}>
              ✎ {t("Request one free change")}
            </button>
          ) : (
            <p className="small muted center" style={{ marginTop: 10 }}>
              {t("You have used your free change. Need more help? Reply to our email.")}
            </p>
          )}
        </div>
      )}

      {order.status === "lyrics_ready" && order.change_request && (
        <div className="alert alert-info">
          {t("We received your change request and are updating the lyrics:")} <i>“{order.change_request}”</i>
        </div>
      )}

      {order.status === "delivered" && (
        <Link to={`/song/${order.id}`} className="btn btn-gold btn-block" style={{ marginBottom: 16 }}>
          ▶ {t("Play & share your song")}
        </Link>
      )}

      {order.status !== "cancelled" && (
        <div className="card">
          <h3>{t("Progress")}</h3>
          <ol className="timeline">
            {STATUS_STEPS.map((s, i) => {
              const cls = i < current || order.status === "delivered" ? "done" : i === current ? "current" : "";
              const when = eventDate(s.id) ?? (s.id === "paid" ? order.paid_at : s.id === "new" ? order.created_at : null);
              return (
                <li key={s.id} className={cls}>
                  <span className="dot">{cls === "done" ? "✓" : i + 1}</span>
                  <div>
                    <b>{t(s.label)}</b>
                    {when && cls && <div className="small muted">{formatDate(when, true)}</div>}
                  </div>
                </li>
              );
            })}
          </ol>
          {order.express && order.status !== "delivered" && (
            <p className="small muted" style={{ margin: 0 }}>
              ⚡ {t("Express: delivered the same day once you approve the lyrics.")}
            </p>
          )}
          {!order.express && order.status === "making_song" && (
            <p className="small muted" style={{ margin: 0 }}>
              {t("Usually ready in {days}.", { days: BUSINESS.deliveryTime })}
            </p>
          )}
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h3>🔒 {t("Your privacy")}</h3>
        {order.story_deleted_at ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("Your story and photos were deleted on {date}. Your song is kept.", { date: formatDate(order.story_deleted_at) })}
          </p>
        ) : (
          <>
            <p className="muted small">
              {t("Only you and our song team can see your story and photos. They are deleted automatically {days} days after delivery.", { days: BUSINESS.retentionDays })}
            </p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setDeleteOpen(true)}>
              {t("Delete my story & photos now")}
            </button>
          </>
        )}
      </div>

      <Modal open={changeOpen} onClose={() => setChangeOpen(false)} title={t("What should we change?")}>
        <p className="muted small">{t("Tell us clearly what to change – a line, a name, a memory to add. You have one free change.")}</p>
        <textarea className="textarea" value={changeNote} maxLength={2000} onChange={(e) => setChangeNote(e.target.value)} placeholder={t("e.g. Please mention her garden and change 'mother' to 'Amma' in the chorus.")} />
        <ErrorBox error={error} />
        <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} disabled={busy || changeNote.trim().length < 5} onClick={() => act("request_change", changeNote)}>
          {busy ? <Spinner small /> : t("Send change request")}
        </button>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title={t("Delete story & photos?")}>
        <p>{t("This permanently deletes the story, photos, videos and voice notes for this song.")}</p>
        {order.status !== "delivered" && (
          <div className="alert alert-warn small">{t("Your song is not finished yet. Without the story and photos we can only use what is already in the lyrics, and there will be no photo video.")}</div>
        )}
        <button type="button" className="btn btn-danger btn-block" disabled={busy} onClick={() => act("delete_story")}>
          {busy ? <Spinner small /> : t("Yes, delete permanently")}
        </button>
      </Modal>
    </div>
  );
}
