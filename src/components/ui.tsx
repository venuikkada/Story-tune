import { useEffect, type ReactNode } from "react";

export function Spinner({ small }: { small?: boolean }) {
  return <div className={small ? "spinner spinner-sm" : "spinner"} role="status" aria-label="Loading" />;
}

export function ErrorBox({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return (
    <div className="alert alert-error" role="alert">
      {error}
    </div>
  );
}

export function Modal({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        {title && (
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>{title}</h3>
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  big,
  label,
}: {
  options: { id: T; label: string; emoji?: string }[];
  value: T | "";
  onChange: (v: T) => void;
  big?: boolean;
  label?: string;
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={big ? "chip chip-big" : "chip"}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
        >
          {o.emoji && <span className="emoji" aria-hidden>{o.emoji}</span>}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <span className={`badge badge-${status}`}>{label}</span>;
}

export function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <div className="stars" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={n <= value ? "on" : ""}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          aria-checked={n === value}
          role="radio"
          onClick={() => onChange?.(n)}
          disabled={!onChange}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="30" fill="#6E1423" stroke="#E8D29A" strokeWidth="3" />
      <path d="M26 44a6 6 0 1 1-4-5.6V18l20-4v22a6 6 0 1 1-4-5.6V20.5l-12 2.4z" fill="#E8D29A" />
    </svg>
  );
}

/** Loads an external script once (used for Razorpay checkout). */
export function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment page. Check your internet and try again."));
    document.body.appendChild(s);
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
