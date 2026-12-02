import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ErrorBox, Spinner, StatusBadge, copyText } from "../components/ui";
import { callFunction, friendlyError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDate, STATUS_LABEL } from "../lib/format";
import { useT } from "../lib/i18n";
import { formatMoney, REFERRAL_PERCENT, type Currency } from "../lib/pricing";
import { supabase } from "../lib/supabase";

interface OrderSummary {
  id: string;
  order_no: number;
  status: string;
  person_name: string | null;
  occasion: string | null;
  song_language: string | null;
  created_at: string;
  updated_at: string;
}

export default function Account() {
  const t = useT();
  const { profile, user, signOut } = useAuth();
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [credits, setCredits] = useState<{ currency: Currency; balance: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("orders")
      .select("id, order_no, status, person_name, occasion, song_language, created_at, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .then(({ data, error: err }) => {
        if (err) setError(friendlyError(err));
        setOrders((data as OrderSummary[]) ?? []);
      });
    supabase.rpc("my_credit_balance").then(({ data }) => setCredits((data as { currency: Currency; balance: number }[]) ?? []));
  }, [user]);

  const referralLink = profile ? `${window.location.origin}/?ref=${profile.referral_code}` : "";
  const shareText = t("I made a personalised song for my family on StoryTune ❤️ Use my code {code} to get {p}% off your first song:", {
    code: profile?.referral_code ?? "",
    p: REFERRAL_PERCENT,
  });

  async function deleteDraft(o: OrderSummary) {
    if (!window.confirm(t("Delete this draft and all its photos? This cannot be undone."))) return;
    try {
      await callFunction("order-action", { order_id: o.id, action: "delete_story" });
      setOrders((prev) => (prev ?? []).filter((x) => x.id !== o.id));
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <div className="container narrow page">
      <div className="row-between">
        <h1 style={{ margin: 0 }}>{t("My songs")}</h1>
        <Link to="/create" className="btn btn-primary btn-sm">
          + {t("New song")}
        </Link>
      </div>
      <p className="muted small">{profile?.email}</p>
      <ErrorBox error={error} />

      {orders === null ? (
        <Spinner />
      ) : orders.length === 0 ? (
        <div className="card center">
          <div style={{ fontSize: "2.5rem" }}>🎵</div>
          <p>{t("You have not made a song yet.")}</p>
          <Link to="/create" className="btn btn-gold">
            {t("Start their song")}
          </Link>
        </div>
      ) : (
        orders.map((o) => {
          const link = o.status === "draft" || o.status === "new" ? `/create/${o.id}` : o.status === "delivered" ? `/song/${o.id}` : `/order/${o.id}`;
          return (
            <div className="card" key={o.id}>
              <div className="row-between">
                <div>
                  <b>{o.person_name ? t("Song for {name}", { name: o.person_name }) : t("Untitled song")}</b>
                  <div className="small muted">
                    #{o.order_no} · {o.song_language ?? "—"} · {formatDate(o.updated_at)}
                  </div>
                </div>
                <StatusBadge status={o.status} label={t(STATUS_LABEL[o.status] ?? o.status)} />
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <Link to={link} className="btn btn-primary btn-sm">
                  {o.status === "draft" ? t("Continue story") : o.status === "new" ? t("Complete payment") : o.status === "delivered" ? t("Play song") : t("Track order")}
                </Link>
                {o.status === "delivered" && (
                  <Link to={`/order/${o.id}`} className="btn btn-outline btn-sm">
                    {t("Order details")}
                  </Link>
                )}
                {o.status === "draft" && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => deleteDraft(o)}>
                    {t("Delete draft")}
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}

      {profile && (
        <div className="card" style={{ marginTop: 22 }}>
          <h2 style={{ fontSize: "1.3rem" }}>🎁 {t("Give {p}%, get {p}%", { p: REFERRAL_PERCENT })}</h2>
          <p className="muted">
            {t("Share your code. Friends get {p}% off their first song, and you get {p}% of their order as credit for your next song.", { p: REFERRAL_PERCENT })}
          </p>
          <div className="code-box">{profile.referral_code}</div>
          <div className="row" style={{ marginTop: 12 }}>
            <a className="btn btn-sm" style={{ background: "#25D366", color: "#fff" }} href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${referralLink}`)}`} target="_blank" rel="noreferrer">
              {t("Share on WhatsApp")}
            </a>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                setCopied(await copyText(referralLink));
                window.setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? t("Copied!") : t("Copy link")}
            </button>
          </div>
          {credits.length > 0 && (
            <p style={{ marginTop: 14, marginBottom: 0 }}>
              {t("Your credit")}: <b>{credits.map((c) => formatMoney(Number(c.balance), c.currency)).join(" + ")}</b>
            </p>
          )}
        </div>
      )}

      <div className="center" style={{ marginTop: 26 }}>
        <button type="button" className="btn btn-ghost" onClick={signOut}>
          {t("Sign out")}
        </button>
      </div>
    </div>
  );
}
