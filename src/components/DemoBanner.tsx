import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "../lib/auth";
import { DEMO_ADMIN_EMAIL } from "../lib/demo/urls";
import { DEMO, supabase } from "../lib/supabase";

export const SAMPLE_SHARE_PATH = "/s/sample-song-for-amma-lakshmi";

/** Shown only in demo mode: explains it is a demo and lets you switch views. */
export function DemoBanner() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!DEMO) return null;

  async function signInAs(email: string, to: string) {
    setBusy(true);
    if (user && !isAdmin && user.email) {
      try {
        localStorage.setItem("st-demo-customer", user.email);
      } catch {
        /* ignore */
      }
    }
    await supabase.auth.signInWithPassword({ email, password: "demo" });
    setBusy(false);
    navigate(to);
  }

  function customerEmail() {
    try {
      return localStorage.getItem("st-demo-customer") || "guest@storytune.demo";
    } catch {
      return "guest@storytune.demo";
    }
  }

  async function reset() {
    if (!window.confirm("Clear all demo data on this device and start fresh?")) return;
    await supabase.auth.signOut();
    const { resetDemo } = await import("../lib/demo/backend");
    await resetDemo();
    window.location.href = "/";
  }

  return (
    <div className="demo-banner" role="note">
      <span>
        🎭 <b>Demo</b> – no real payments, emails or AI.
      </span>
      <span className="demo-actions">
        <Link to={SAMPLE_SHARE_PATH}>Sample song</Link>
        {isAdmin ? (
          <button type="button" disabled={busy} onClick={() => signInAs(customerEmail(), "/account")}>
            Customer view
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => signInAs(DEMO_ADMIN_EMAIL, "/admin")}>
            Admin view
          </button>
        )}
        <button type="button" onClick={reset}>
          Reset
        </button>
      </span>
    </div>
  );
}
