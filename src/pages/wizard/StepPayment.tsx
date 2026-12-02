import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ErrorBox, loadScript, Spinner } from "../../components/ui";
import { callFunction, friendlyError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { allCountries } from "../../lib/countries";
import { useT } from "../../lib/i18n";
import { currencyForCountry, formatMoney, PACKAGES, percentOf, priceFor, PRICES, REFERRAL_PERCENT, type PackageId } from "../../lib/pricing";
import { missingBasics, type Story } from "../../lib/story";
import { DEMO, supabase } from "../../lib/supabase";
import { BUSINESS } from "../../lib/business";

export interface OrderFields {
  package: PackageId;
  express: boolean;
  country: string;
  consent: boolean;
  referral_code_used: string;
}

type PaymentStart =
  | { provider: "credit"; paid: true }
  | { provider: "stripe"; url: string }
  | { provider: "razorpay"; key_id: string; razorpay_order_id: string; amount: number; currency: string; description: string; email?: string };

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, cb: (r: unknown) => void) => void };
  }
}

export function StepPayment({
  orderId,
  story,
  fields,
  setFields,
  flush,
}: {
  orderId: string;
  story: Story;
  fields: OrderFields;
  setFields: (f: Partial<OrderFields>) => void;
  flush: () => Promise<boolean>;
}) {
  const t = useT();
  const navigate = useNavigate();
  const { user } = useAuth();
  const currency = currencyForCountry(fields.country);
  const [credit, setCredit] = useState(0);
  const [useCredit, setUseCredit] = useState(false);
  const [refState, setRefState] = useState<"idle" | "checking" | "ok" | "bad">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc("my_credit_balance").then(({ data }) => {
      const row = ((data as { currency: string; balance: number }[]) ?? []).find((r) => r.currency === currency);
      setCredit(row ? Number(row.balance) : 0);
    });
  }, [currency]);

  // Check the referral code when it changes
  useEffect(() => {
    const code = fields.referral_code_used.trim();
    if (!code) {
      setRefState("idle");
      return;
    }
    setRefState("checking");
    const id = window.setTimeout(async () => {
      const { data } = await supabase.rpc("check_referral_code", { code });
      setRefState(data ? "ok" : "bad");
    }, 500);
    return () => window.clearTimeout(id);
  }, [fields.referral_code_used]);

  const subtotal = priceFor(fields.package, fields.express, currency);
  const discount = refState === "ok" ? percentOf(subtotal, REFERRAL_PERCENT, currency) : 0;
  const creditUsed = useCredit ? Math.min(credit, subtotal - discount) : 0;
  const total = subtotal - discount - creditUsed;
  const missing = missingBasics(story);

  async function pay() {
    setError(null);
    if (missing.length) {
      setError(t("Please go back to Step 1 and add {items}.", { items: missing.map((m) => t(m)).join(", ") }));
      return;
    }
    if (!fields.consent) {
      setError(t("Please tick the permission box."));
      return;
    }
    setBusy(true);
    try {
      const saved = await flush();
      if (!saved) throw new Error(t("Could not save your story. Please check your internet and try again."));
      const start = await callFunction<PaymentStart>("create-payment", { order_id: orderId, use_credit: useCredit });
      if (start.provider === "credit") {
        navigate(`/order/${orderId}?paid=1`);
        return;
      }
      if (start.provider === "stripe") {
        window.location.href = start.url;
        return;
      }
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      if (!window.Razorpay) throw new Error(t("Could not load the payment page. Please try again."));
      const rzp = new window.Razorpay({
        key: start.key_id,
        amount: start.amount,
        currency: start.currency,
        order_id: start.razorpay_order_id,
        name: "StoryTune",
        description: start.description,
        prefill: { email: start.email ?? user?.email ?? "" },
        theme: { color: "#6E1423" },
        handler: async (resp: RazorpayResponse) => {
          setBusy(true);
          try {
            await callFunction("verify-razorpay", { order_id: orderId, ...resp });
            navigate(`/order/${orderId}?paid=1`);
          } catch (e) {
            setError(friendlyError(e));
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", () => {
        setError(t("Payment failed. No money was taken – please try again or use another method."));
        setBusy(false);
      });
      rzp.open();
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="step-intro">{t("Choose your package. You only pay once.")}</p>

      <div className="field">
        <label htmlFor="country">{t("Your country")}</label>
        <select id="country" className="select" value={fields.country} onChange={(e) => setFields({ country: e.target.value })}>
          {allCountries().map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.name}
            </option>
          ))}
        </select>
        <div className="hint">
          {currency === "INR" ? t("Pay in rupees with UPI, cards or net banking (Razorpay).") : t("Pay in US dollars by card (Stripe).")}
        </div>
      </div>

      <div role="radiogroup" aria-label={t("Package")}>
        {PACKAGES.map((p) => (
          <div
            key={p.id}
            className="package"
            role="radio"
            tabIndex={0}
            aria-checked={fields.package === p.id}
            onClick={() => setFields({ package: p.id })}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setFields({ package: p.id })}
          >
            {p.popular && <span className="badge badge-gold ribbon">{t("Most loved")}</span>}
            <div className="row-between">
              <div>
                <b>{t(p.name)}</b>
                <div className="small muted">{t(p.detail)}</div>
              </div>
              <div className="package-price">{formatMoney(PRICES[currency][p.id], currency)}</div>
            </div>
            <ul>
              {p.includes.map((x) => (
                <li key={x}>{t(x)}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <label className="checkbox" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={fields.express} onChange={(e) => setFields({ express: e.target.checked })} />
        <span>
          <b>
            ⚡ {t("Express same-day")} (+{formatMoney(PRICES[currency].express, currency)})
          </b>
          <br />
          <span className="small muted">{t("Delivered the same day for orders before {time}, once you approve the lyrics. Normal delivery: {days}.", { time: BUSINESS.expressCutoff, days: BUSINESS.deliveryTime })}</span>
        </span>
      </label>

      <div className="field">
        <label htmlFor="ref">
          {t("Friend's referral code")} <span className="optional-tag">({t("optional")})</span>
        </label>
        <input id="ref" className="input" value={fields.referral_code_used} maxLength={20} onChange={(e) => setFields({ referral_code_used: e.target.value.toUpperCase() })} placeholder="ST7KQ2MX" />
        {refState === "ok" && <div className="hint" style={{ color: "var(--ok)", fontStyle: "normal" }}>✓ {t("{p}% off applied (first order only)", { p: REFERRAL_PERCENT })}</div>}
        {refState === "bad" && <div className="hint" style={{ color: "var(--danger)", fontStyle: "normal" }}>{t("This code is not valid.")}</div>}
      </div>

      {credit > 0 && (
        <label className="checkbox" style={{ marginBottom: 14 }}>
          <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
          <span>
            {t("Use my credit")} <b>({formatMoney(credit, currency)})</b>
          </span>
        </label>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="summary-line">
          <span>{t(PACKAGES.find((p) => p.id === fields.package)!.name)}</span>
          <span>{formatMoney(PRICES[currency][fields.package], currency)}</span>
        </div>
        {fields.express && (
          <div className="summary-line">
            <span>{t("Express same-day")}</span>
            <span>{formatMoney(PRICES[currency].express, currency)}</span>
          </div>
        )}
        {discount > 0 && (
          <div className="summary-line" style={{ color: "var(--ok)" }}>
            <span>{t("Referral discount")}</span>
            <span>−{formatMoney(discount, currency)}</span>
          </div>
        )}
        {creditUsed > 0 && (
          <div className="summary-line" style={{ color: "var(--ok)" }}>
            <span>{t("Credit")}</span>
            <span>−{formatMoney(creditUsed, currency)}</span>
          </div>
        )}
        <div className="summary-line summary-total">
          <span>{t("Total")}</span>
          <span>{formatMoney(total, currency)}</span>
        </div>
        <div className="small muted">{t("Final price is confirmed on the payment page.")}</div>
      </div>

      <label className="checkbox" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={fields.consent} onChange={(e) => setFields({ consent: e.target.checked })} />
        <span>{t("I have permission to share this person's story and photos.")}</span>
      </label>

      {DEMO && <div className="alert alert-info small">Demo: tapping Pay does not charge anything. In the live app this opens Razorpay (India) or Stripe.</div>}
      <ErrorBox error={error} />
      <button type="button" className="btn btn-gold btn-block" onClick={pay} disabled={busy || !fields.consent}>
        {busy ? <Spinner small /> : total > 0 ? t("Pay {amount} securely", { amount: formatMoney(total, currency) }) : t("Place my order")}
      </button>
      <p className="small muted center" style={{ marginTop: 10 }}>
        🔒 {t("Secure payment. You will read and approve the lyrics before we make the song.")}
      </p>
    </div>
  );
}
