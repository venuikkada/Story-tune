import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { AuthForm } from "../../components/AuthForm";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";

function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

export default function Login() {
  const t = useT();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const next = safeNext(params.get("next"));

  useEffect(() => {
    if (user) navigate(next, { replace: true });
  }, [user, next, navigate]);

  return (
    <div className="container narrow page">
      <div className="card">
        <h1 style={{ fontSize: "1.8rem" }}>{t("Welcome back")}</h1>
        <p className="muted">{t("Sign in to see your songs and continue your story.")}</p>
        <AuthForm initialMode="login" redirectPath={next} onSignedIn={() => navigate(next, { replace: true })} />
      </div>
      <p className="center small muted" style={{ marginTop: 16 }}>
        {t("New here?")} <Link to="/create">{t("Start a song – no account needed for step 1")}</Link>
      </p>
    </div>
  );
}
