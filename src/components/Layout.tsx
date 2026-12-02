import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useEffect } from "react";
import { useAuth } from "../lib/auth";
import { APP_LANGUAGES, useI18n } from "../lib/i18n";
import { isConfigured } from "../lib/supabase";
import { LogoMark } from "./ui";
import { DemoBanner } from "./DemoBanner";

export function Header() {
  const { user, isAdmin } = useAuth();
  const { t, lang, setLang } = useI18n();
  return (
    <header className="header">
      <div className="container header-inner">
        <Link to="/" className="logo" aria-label="StoryTune home">
          <LogoMark />
          <span>StoryTune</span>
        </Link>
        <nav aria-label="Main">
          {isAdmin && <NavLink to="/admin">Admin</NavLink>}
          {user ? <NavLink to="/account">{t("My songs")}</NavLink> : <NavLink to="/login">{t("Sign in")}</NavLink>}
          <select
            className="lang-select"
            aria-label={t("App language")}
            value={lang}
            onChange={(e) => setLang(e.target.value)}
          >
            {APP_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} disabled={!l.ready}>
                {l.label}
                {l.ready ? "" : " (soon)"}
              </option>
            ))}
          </select>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-links">
          <Link to="/">{t("Home")}</Link>
          <Link to="/create">{t("Make a song")}</Link>
          <Link to="/privacy">{t("Privacy policy")}</Link>
          <Link to="/terms">{t("Terms")}</Link>
        </div>
        <div className="small">© {new Date().getFullYear()} StoryTune</div>
        <div className="credit">Created by Venu Brushwood</div>
      </div>
    </footer>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function Layout() {
  return (
    <div className="app">
      <ScrollToTop />
      <Header />
      <DemoBanner />
      {!isConfigured && (
        <div className="alert alert-warn" style={{ borderRadius: 0, margin: 0, textAlign: "center" }}>
          Setup needed: add your Supabase keys to the <b>.env</b> file (see docs/SETUP.md).
        </div>
      )}
      <main>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
