import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { friendlyError } from "../lib/api";
import { useT } from "../lib/i18n";
import { DEMO, GOOGLE_LOGIN, supabase } from "../lib/supabase";
import { ErrorBox, Spinner } from "./ui";

/** Sign up / sign in form. `redirectPath` is where email links and Google bring the user back to. */
export function AuthForm({
  initialMode = "signup",
  redirectPath = "/account",
  onSignedIn,
}: {
  initialMode?: "signup" | "login";
  redirectPath?: string;
  onSignedIn?: () => void;
}) {
  const t = useT();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const redirectTo = `${window.location.origin}${redirectPath}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error(t("Password must be at least 8 characters."));
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo, data: { full_name: name.trim() } },
        });
        if (err) throw err;
        if (data.session) onSignedIn?.();
        else setCheckEmail(true);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) {
          if (/confirm/i.test(err.message)) throw new Error(t("Please confirm your email first. Check your inbox (and spam folder)."));
          if (/invalid/i.test(err.message)) throw new Error(t("Wrong email or password."));
          throw err;
        }
        onSignedIn?.();
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (err) setError(friendlyError(err));
  }

  async function resend() {
    setBusy(true);
    const { error: err } = await supabase.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: redirectTo } });
    setBusy(false);
    setError(err ? friendlyError(err) : null);
  }

  if (checkEmail) {
    return (
      <div className="center">
        <div style={{ fontSize: "3rem" }}>📩</div>
        <h2>{t("Check your email")}</h2>
        <p>
          {t("We sent a confirmation link to")} <b>{email}</b>. {t("Tap the link to finish creating your account.")}
        </p>
        <p className="muted small">{t("Your story is saved on this phone. After you confirm, you will come right back to it.")}</p>
        <ErrorBox error={error} />
        <button className="btn btn-outline" onClick={resend} disabled={busy}>
          {t("Send the link again")}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      {DEMO && <div className="alert alert-info small">Demo: any email and password (8+ characters) works. No email is sent.</div>}
      {GOOGLE_LOGIN && (
        <>
          <button type="button" className="btn btn-outline btn-block" onClick={google}>
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            {t("Continue with Google")}
          </button>
          <div className="center muted small" style={{ margin: "12px 0" }}>
            {t("or use your email")}
          </div>
        </>
      )}
      {mode === "signup" && (
        <div className="field">
          <label htmlFor="auth-name">{t("Your name")}</label>
          <input id="auth-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
      )}
      <div className="field">
        <label htmlFor="auth-email">{t("Email")}</label>
        <input
          id="auth-email"
          className="input"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="auth-password">{t("Password")}</label>
        <input
          id="auth-password"
          className="input"
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mode === "signup" && <div className="hint">{t("At least 8 characters")}</div>}
      </div>
      <ErrorBox error={error} />
      <button className="btn btn-primary btn-block" disabled={busy || !email || !password}>
        {busy ? <Spinner small /> : mode === "signup" ? t("Create free account") : t("Sign in")}
      </button>
      <div className="center small" style={{ marginTop: 14 }}>
        {mode === "signup" ? (
          <>
            {t("Already have an account?")}{" "}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("login")}>
              {t("Sign in")}
            </button>
          </>
        ) : (
          <>
            <Link to="/forgot-password">{t("Forgot password?")}</Link> ·{" "}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("signup")}>
              {t("Create account")}
            </button>
          </>
        )}
      </div>
    </form>
  );
}
