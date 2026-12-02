import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ErrorBox, Spinner, StatusBadge } from "../../components/ui";
import { friendlyError } from "../../lib/api";
import { formatDate, STATUS_LABEL } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import { AdminNav, money, PACKAGE_SHORT } from "./shared";

interface Stats {
  orders_today: number;
  orders_month: number;
  revenue_month: Record<string, number>;
  pending: number;
  express_pending: number;
  awaiting_payment: number;
  by_status: Record<string, number>;
  top_languages: { language: string; count: number }[];
}

interface Recent {
  id: string;
  order_no: number;
  status: string;
  person_name: string | null;
  song_language: string | null;
  package: string | null;
  express: boolean;
  amount_total: number | null;
  currency: string | null;
  paid_at: string | null;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [queue, setQueue] = useState<Recent[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc("admin_stats").then(({ data, error: err }) => {
      if (err) setError(friendlyError(err));
      else setStats(data as Stats);
    });
    // Work queue: paid orders not yet delivered, express first, oldest first
    supabase
      .from("orders")
      .select("id, order_no, status, person_name, song_language, package, express, amount_total, currency, paid_at")
      .in("status", ["paid", "lyrics_ready", "awaiting_approval", "making_song"])
      .order("express", { ascending: false })
      .order("paid_at", { ascending: true })
      .limit(20)
      .then(({ data }) => setQueue((data as Recent[]) ?? []));
  }, []);

  return (
    <div className="container page">
      <h1>Admin</h1>
      <AdminNav />
      <ErrorBox error={error} />
      {!stats ? (
        <Spinner />
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat">
              <div className="stat-value">{stats.orders_today}</div>
              <div className="stat-label">Orders today</div>
            </div>
            <div className="stat">
              <div className="stat-value">{money(stats.revenue_month.INR ?? 0, "INR")}</div>
              <div className="stat-label">Revenue this month (₹)</div>
            </div>
            <div className="stat">
              <div className="stat-value">{money(stats.revenue_month.USD ?? 0, "USD")}</div>
              <div className="stat-label">Revenue this month ($)</div>
            </div>
            <div className="stat">
              <div className="stat-value">{stats.pending}</div>
              <div className="stat-label">
                Pending orders{stats.express_pending ? ` · ⚡ ${stats.express_pending} express` : ""}
              </div>
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: 16 }}>
            <div className="card">
              <h3>Top languages</h3>
              {stats.top_languages.length === 0 && <p className="muted">No paid orders yet.</p>}
              <ol style={{ margin: 0, paddingLeft: 20 }}>
                {stats.top_languages.map((l) => (
                  <li key={l.language}>
                    {l.language} <span className="muted">({l.count})</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="card">
              <h3>By status</h3>
              <div className="chips">
                {Object.entries(stats.by_status).map(([s, c]) => (
                  <Link key={s} to={`/admin/orders?status=${s}`} className="chip" style={{ textDecoration: "none", color: "inherit" }}>
                    <StatusBadge status={s} label={STATUS_LABEL[s] ?? s} /> {c}
                  </Link>
                ))}
              </div>
              <p className="small muted" style={{ marginTop: 10, marginBottom: 0 }}>
                {stats.orders_month} paid orders this month · {stats.awaiting_payment} waiting for payment
              </p>
            </div>
          </div>
        </>
      )}

      <h2 style={{ marginTop: 26, fontSize: "1.4rem" }}>Work queue</h2>
      <p className="muted small">Express first, then oldest paid first.</p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>For</th>
              <th>Language</th>
              <th className="hide-mobile">Package</th>
              <th>Status</th>
              <th className="hide-mobile">Paid</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((o) => (
              <tr key={o.id} className="clickable" onClick={() => navigate(`/admin/orders/${o.id}`)}>
                <td>
                  {o.order_no} {o.express && "⚡"}
                </td>
                <td>{o.person_name}</td>
                <td>{o.song_language}</td>
                <td className="hide-mobile">{PACKAGE_SHORT[o.package ?? ""] ?? "—"}</td>
                <td>
                  <StatusBadge status={o.status} label={STATUS_LABEL[o.status]} />
                </td>
                <td className="hide-mobile">{formatDate(o.paid_at, true)}</td>
              </tr>
            ))}
            {queue.length === 0 && (
              <tr>
                <td colSpan={6} className="muted center">
                  Nothing waiting. 🎉
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
