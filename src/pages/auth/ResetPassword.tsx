import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { ErrorBox, Spinner } from "../../components/ui";
import { friendlyError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";

export default function ResetPassword() {
  const t = useT();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError(t("Password must be at least 8 characters."));
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) setError(friendlyError(err));
    else navigate("/account", { replace: true });
  }

  if (loading) return <Spinner />;

  return (
    <div className="container narrow page">
      <div className="card">
        <h1 style={{ fontSize: "1.8rem" }}>{t("Choose a new password")}</h1>
        {!user ? (
          <div className="alert alert-warn">{t("This reset link has expired or was already used. Please ask for a new one.")}</div>
        ) : (
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="rp-password">{t("New password")}</label>
              <input
                id="rp-password"
                className="input"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <div className="hint">{t("At least 8 characters")}</div>
            </div>
            <ErrorBox error={error} />
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? <Spinner small /> : t("Save new password")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
