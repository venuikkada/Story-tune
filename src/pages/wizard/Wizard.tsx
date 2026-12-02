import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { AuthForm } from "../../components/AuthForm";
import { MediaProvider, useMedia } from "../../components/MediaContext";
import { ErrorBox, Modal, ProgressBar, Spinner } from "../../components/ui";
import { friendlyError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { guessCountry } from "../../lib/countries";
import { useT } from "../../lib/i18n";
import { emptyStory, missingBasics, normaliseStory, STEPS, type Story } from "../../lib/story";
import { supabase } from "../../lib/supabase";
import { StepPayment, type OrderFields } from "./StepPayment";
import { StepBasics, StepGallery, StepLife, StepMemories, StepMessage, StepPeople, StepQualities, StepStruggles } from "./steps";

// ---- Draft copy kept on the phone (works offline, survives closing the browser) ----
interface LocalDraft {
  story: Story;
  fields: OrderFields;
  savedAt: number;
}
const localKey = (orderId: string | null) => `st-draft-${orderId ?? "local"}`;
function readLocal(orderId: string | null): LocalDraft | null {
  try {
    const raw = localStorage.getItem(localKey(orderId));
    return raw ? (JSON.parse(raw) as LocalDraft) : null;
  } catch {
    return null;
  }
}
function writeLocal(orderId: string | null, d: LocalDraft) {
  try {
    localStorage.setItem(localKey(orderId), JSON.stringify(d));
  } catch {
    /* storage full or blocked */
  }
}
function clearLocal(orderId: string | null) {
  try {
    localStorage.removeItem(localKey(orderId));
  } catch {
    /* ignore */
  }
}
function defaultFields(country?: string | null): OrderFields {
  let ref = "";
  try {
    ref = localStorage.getItem("st-ref") ?? "";
  } catch {
    /* ignore */
  }
  return { package: "full", express: false, country: country || guessCountry(), consent: false, referral_code_used: ref };
}

type SaveState = "idle" | "saving" | "saved" | "offline";

export default function Wizard() {
  const t = useT();
  const { orderId = null } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile, loading: authLoading } = useAuth();
  // Without a saved order (not signed in yet) only Step 1 is available.
  const step = orderId ? Math.min(9, Math.max(1, Number(params.get("step")) || 1)) : 1;

  const initialLocal = orderId ? null : readLocal(null);
  const [story, setStoryState] = useState<Story>(() => normaliseStory(initialLocal?.story ?? emptyStory()));
  const [fields, setFieldsState] = useState<OrderFields>(() => initialLocal?.fields ?? defaultFields());
  const [loaded, setLoaded] = useState(!orderId);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const storyRef = useRef(story);
  const fieldsRef = useRef(fields);
  const dirty = useRef(false);
  const timer = useRef<number>(0);
  storyRef.current = story;
  fieldsRef.current = fields;

  // ---- Load an existing draft ----
  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    setLoaded(false);
    supabase
      .from("orders")
      .select("id, status, story, package, express, country, consent, referral_code_used, updated_at")
      .eq("id", orderId)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (!alive) return;
        if (err || !data) {
          setError(err ? friendlyError(err) : t("We could not find this story."));
          setLoaded(true);
          return;
        }
        if (data.status !== "draft" && data.status !== "new") {
          navigate(`/order/${orderId}`, { replace: true });
          return;
        }
        const serverFields: OrderFields = {
          package: (data.package as OrderFields["package"]) ?? "full",
          express: data.express,
          country: data.country ?? defaultFields(profile?.country).country,
          consent: data.consent,
          referral_code_used: data.referral_code_used ?? defaultFields().referral_code_used,
        };
        const local = readLocal(orderId);
        // If this phone has newer unsaved changes (e.g. was offline), keep them.
        if (local && local.savedAt > new Date(data.updated_at).getTime() + 2000) {
          setStoryState(normaliseStory(local.story));
          setFieldsState(local.fields);
          dirty.current = true;
        } else {
          setStoryState(normaliseStory(data.story));
          setFieldsState(serverFields);
        }
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [orderId]);

  // ---- Saving ----
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    if (!orderId || !dirty.current) return true;
    setSaveState("saving");
    const f = fieldsRef.current;
    const { error: err } = await supabase
      .from("orders")
      .update({
        story: storyRef.current,
        package: f.package,
        express: f.express,
        country: f.country,
        consent: f.consent,
        referral_code_used: f.referral_code_used.trim() || null,
      })
      .eq("id", orderId);
    if (err) {
      setSaveState("offline");
      return false;
    }
    dirty.current = false;
    setSaveState("saved");
    return true;
  }, [orderId]);

  useEffect(() => {
    if (!loaded) return;
    writeLocal(orderId, { story, fields, savedAt: Date.now() });
    if (!orderId || !dirty.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 1200);
  }, [story, fields, loaded, orderId, flush]);

  // Save when the app goes to the background (phone locked, switched app).
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  const update = useCallback((action: SetStateAction<Story>) => {
    dirty.current = true;
    setError(null);
    setStoryState(action);
  }, []);

  const setFields = useCallback((patch: Partial<OrderFields>) => {
    dirty.current = true;
    setFieldsState((f) => ({ ...f, ...patch }));
    if (patch.package) {
      const length = patch.package === "short" ? "short" : "full";
      setStoryState((s) => (s.basics.length === length ? s : { ...s, basics: { ...s.basics, length } }));
    }
  }, []);

  // ---- Create the order in the database (needs an account) ----
  const createOrder = useCallback(
    async (goToStep: number) => {
      if (!user || creating) return;
      setCreating(true);
      setError(null);
      const f = fieldsRef.current;
      const { data, error: err } = await supabase
        .from("orders")
        .insert({
          user_id: user.id,
          story: storyRef.current,
          package: f.package,
          express: f.express,
          country: f.country,
          referral_code_used: f.referral_code_used.trim() || null,
        })
        .select("id")
        .single();
      setCreating(false);
      if (err || !data) {
        setError(friendlyError(err));
        return;
      }
      clearLocal(null);
      navigate(`/create/${data.id}?step=${goToStep}`, { replace: true });
    },
    [user, creating, navigate],
  );

  // Came back after signing up / confirming email with a story on this phone: continue automatically.
  useEffect(() => {
    if (orderId || !user || authLoading) return;
    setAuthOpen(false);
    if (storyRef.current.basics.name.trim() && missingBasics(storyRef.current).length === 0 && step === 1) {
      createOrder(2);
    }
  }, [user, orderId, authLoading]);

  const go = (n: number) => {
    setError(null);
    setParams({ step: String(n) });
    window.scrollTo(0, 0);
  };

  async function next() {
    if (step === 1) {
      const missing = missingBasics(story);
      if (missing.length) {
        setError(t("Please add {items}.", { items: missing.map((m) => t(m)).join(", ") }));
        return;
      }
      if (!user) {
        setAuthOpen(true);
        return;
      }
      if (!orderId) {
        await createOrder(2);
        return;
      }
    }
    await flush();
    go(step + 1);
  }

  const needAccount = useCallback(() => {
    if (!user) setAuthOpen(true);
    else if (!orderId) createOrder(step);
  }, [user, orderId, createOrder, step]);

  if (!loaded || authLoading) return <Spinner />;

  const info = STEPS[step - 1];
  const StepView = [StepBasics, StepLife, StepPeople, StepStruggles, StepQualities, StepMemories, StepMessage, StepGallery][step - 1];

  return (
    <MediaProvider orderId={orderId} userId={user?.id ?? null} onNeedAccount={needAccount}>
      <div className="wizard-top">
        <div className="container narrow">
          <div className="wizard-meta">
            <span>
              {t("Step {n} of {total}", { n: step, total: STEPS.length })} · <b>{t(info.title)}</b>
            </span>
            <SaveIndicator state={orderId ? saveState : "local"} />
          </div>
          <ProgressBar value={(step / STEPS.length) * 100} />
        </div>
      </div>

      <div className="container narrow page" style={{ paddingTop: 18 }}>
        <h1 style={{ fontSize: "1.7rem" }}>{t(info.title)}</h1>
        <MediaError />
        {step < 9 && StepView ? (
          <StepView story={story} update={update} />
        ) : orderId ? (
          <StepPayment orderId={orderId} story={story} fields={fields} setFields={setFields} flush={flush} />
        ) : (
          <Spinner />
        )}
        <ErrorBox error={error} />

        {step < 9 && (
          <div className="wizard-nav">
            {step > 1 && (
              <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>
                ← {t("Back")}
              </button>
            )}
            {info.optional && (
              <button type="button" className="btn btn-outline" onClick={() => flush().then(() => go(step + 1))}>
                {t("Skip")}
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={next} disabled={creating}>
              {creating ? <Spinner small /> : `${t("Next")} →`}
            </button>
          </div>
        )}
        {step === 9 && (
          <button type="button" className="btn btn-ghost" style={{ marginTop: 12 }} onClick={() => go(8)}>
            ← {t("Back")}
          </button>
        )}
        {orderId && (
          <p className="small muted center" style={{ marginTop: 14 }}>
            {t("Your story saves automatically. You can close this and continue later from")} <Link to="/account">{t("My songs")}</Link>.
          </p>
        )}
      </div>

      <Modal open={authOpen} onClose={() => setAuthOpen(false)} title={t("Save your story")}>
        <p className="muted">{t("Create a free account to save your story, add photos and voice notes, and get updates by email.")}</p>
        <AuthForm initialMode="signup" redirectPath="/create" onSignedIn={() => setAuthOpen(false)} />
      </Modal>
    </MediaProvider>
  );
}

function SaveIndicator({ state }: { state: SaveState | "local" }) {
  const t = useT();
  if (state === "saving") return <span className="save-state muted">{t("Saving…")}</span>;
  if (state === "saved") return <span className="save-state save-ok">✓ {t("Saved")}</span>;
  if (state === "offline") return <span className="save-state save-warn">{t("Saved on this phone")}</span>;
  if (state === "local") return <span className="save-state muted">{t("Saved on this phone")}</span>;
  return null;
}

function MediaError() {
  const media = useMedia();
  if (!media.error) return null;
  return (
    <div className="alert alert-error row-between" role="alert">
      <span>{media.error}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={media.clearError} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
