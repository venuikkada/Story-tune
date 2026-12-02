import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { ErrorBox, Spinner, StatusBadge } from "../../components/ui";
import { friendlyError } from "../../lib/api";
import { formatDate, STATUS_LABEL } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import { AdminNav, money, PACKAGE_SHORT } from "./shared";

interface Row {
  id: string;
  order_no: number;
  status: string;
  person_name: string | null;
  occasion: string | null;
  song_language: string | null;
  package: string | null;
  express: boolean;
  country: string | null;
  amount_total: number | null;
  currency: string | null;
  created_at: string;
  paid_at: string | null;
  profiles: { email: string | null } | null;
}

const TABS = [
  { id: "active", label: "Active" },
  { id: "new", label: "New" },
  { id: "paid", label: "Paid" },
  { id: "lyrics_ready", label: "Lyrics ready" },
  { id: "awaiting_approval", label: "Customer approval" },
  { id: "making_song", label: "Making song" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
  { id: "draft", label: "Drafts" },
];

const PAGE = 50;

export default function AdminOrders() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "active";
  const [language, setLanguage] = useState("");
  const [pkg, setPkg] = useState("");
  const [country, setCountry] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [options, setOptions] = useState<{ languages: string[]; countries: string[] }>({ languages: [], countries: [] });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc("admin_filter_options").then(({ data }) => data && setOptions(data as typeof options));
  }, []);

  useEffect(() => {
    setPage(0);
  }, [status, language, pkg, country, from, to, search]);

  useEffect(() => {
    let alive = true;
    const id = window.setTimeout(async () => {
      let q = supabase
        .from("orders")
        .select("id, order_no, status, person_name, occasion, song_language, package, express, country, amount_total, currency, created_at, paid_at, profiles(email)")
        .order("created_at", { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE);
      if (status === "active") q = q.in("status", ["paid", "lyrics_ready", "awaiting_approval", "making_song"]);
      else if (status === "all") q = q.neq("status", "draft");
      else q = q.eq("status", status);
      if (language) q = q.eq("song_language", language);
      if (pkg) q = q.eq("package", pkg);
      if (country) q = q.eq("country", country);
      if (from) q = q.gte("created_at", new Date(`${from}T00:00:00`).toISOString());
      if (to) q = q.lte("created_at", new Date(`${to}T23:59:59`).toISOString());
      const s = search.trim();
      if (/^\d+$/.test(s)) q = q.eq("order_no", Number(s));
      else if (s) q = q.ilike("person_name", `%${s.replace(/[%_]/g, "")}%`);
      const { data, error: err } = await q;
      if (!alive) return;
      if (err) setError(friendlyError(err));
      const list = ((data ?? []) as unknown as Row[]).slice(0, PAGE);
      setHasMore((data ?? []).length > PAGE);
      setRows((prev) => (page === 0 ? list : [...(prev ?? []), ...list]));
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [status, language, pkg, country, from, to, search, page]);

  return (
    <div className="container page">
      <h1>Orders</h1>
      <AdminNav />
      <div className="admin-tabs">
        {TABS.map((tab) => (
          <button key={tab.id} type="button" className={`btn btn-sm ${status === tab.id ? "btn-primary" : "btn-outline"}`} onClick={() => setParams({ status: tab.id })}>
            {tab.label}
          </button>
        ))}
      </div>
      <div className="filters">
        <input className="input" placeholder="Search name or order #" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="select" value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language">
          <option value="">All languages</option>
          {options.languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select className="select" value={pkg} onChange={(e) => setPkg(e.target.value)} aria-label="Package">
          <option value="">All packages</option>
          {Object.entries(PACKAGE_SHORT).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select className="select" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country">
          <option value="">All countries</option>
          {options.countries.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>
      <ErrorBox error={error} />
      {rows === null ? (
        <Spinner />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>For</th>
                <th>Language</th>
                <th className="hide-mobile">Package</th>
                <th className="hide-mobile">Country</th>
                <th className="hide-mobile">Amount</th>
                <th>Status</th>
                <th className="hide-mobile">Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="clickable" onClick={() => navigate(`/admin/orders/${o.id}`)}>
                  <td>
                    {o.order_no}
                    {o.express && " ⚡"}
                  </td>
                  <td>
                    {o.person_name ?? "—"}
                    <div className="small muted">{o.profiles?.email}</div>
                  </td>
                  <td>{o.song_language ?? "—"}</td>
                  <td className="hide-mobile">{PACKAGE_SHORT[o.package ?? ""] ?? "—"}</td>
                  <td className="hide-mobile">{o.country ?? "—"}</td>
                  <td className="hide-mobile">{money(o.amount_total, o.currency)}</td>
                  <td>
                    <StatusBadge status={o.status} label={STATUS_LABEL[o.status] ?? o.status} />
                  </td>
                  <td className="hide-mobile">{formatDate(o.created_at)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="center muted">
                    No orders match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {hasMore && (
        <div className="center" style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-outline" onClick={() => setPage((p) => p + 1)}>
            Load more
          </button>
        </div>
      )}
    </div>
  );
}
