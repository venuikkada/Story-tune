import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ErrorBox, Spinner } from "../../components/ui";
import { friendlyError } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";

export default function ForgotPassword() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (err) setError(friendlyError(err));
    else setSent(true);
  }

  return (
    <div className="container narrow page">
      <div className="card">
        <h1 style={{ fontSize: "1.8rem" }}>{t("Forgot your password?")}</h1>
        {sent ? (
          <>
            <div className="alert alert-ok">{t("If an account exists for {email}, we have sent a link to reset the password. Check your inbox and spam folder.", { email })}</div>
            <Link to="/login">{t("Back to sign in")}</Link>
          </>
        ) : (
          <form onSubmit={submit}>
            <p className="muted">{t("Enter your email and we will send you a link to choose a new password.")}</p>
            <div className="field">
              <label htmlFor="fp-email">{t("Email")}</label>
              <input id="fp-email" className="input" type="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <ErrorBox error={error} />
            <button className="btn btn-primary btn-block" disabled={busy || !email}>
              {busy ? <Spinner small /> : t("Send reset link")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
