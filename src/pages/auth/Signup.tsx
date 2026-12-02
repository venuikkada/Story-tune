import { useEffect } from "react";
import { useNavigate } from "react-router";
import { AuthForm } from "../../components/AuthForm";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";

export default function Signup() {
  const t = useT();
  const navigate = useNavigate();
  const { user } = useAuth();
  useEffect(() => {
    if (user) navigate("/account", { replace: true });
  }, [user, navigate]);
  return (
    <div className="container narrow page">
      <div className="card">
        <h1 style={{ fontSize: "1.8rem" }}>{t("Create your free account")}</h1>
        <p className="muted">{t("We will email you every update about your song.")}</p>
        <AuthForm initialMode="signup" redirectPath="/account" onSignedIn={() => navigate("/account")} />
      </div>
    </div>
  );
}
