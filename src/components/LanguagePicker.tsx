import { useMemo, useState } from "react";
import { searchLanguages, SONG_LANGUAGES } from "../lib/languages";
import { useT } from "../lib/i18n";

/** Searchable list of world languages, plus "Other" to type any language. */
export function LanguagePicker({
  value,
  other,
  onChange,
}: {
  value: string;
  other: string;
  onChange: (language: string, other: string) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(!value && !other);
  const [typingOther, setTypingOther] = useState(Boolean(other));
  const results = useMemo(() => {
    const r = searchLanguages(query);
    return query ? r.slice(0, 60) : r.filter((l) => l.popular).concat(r.filter((l) => !l.popular));
  }, [query]);

  if (!open && (value || other)) {
    const chosen = SONG_LANGUAGES.find((l) => l.name === value);
    return (
      <div className="selected-lang">
        <div>
          <b>{other || value}</b> {chosen?.native && <span className="lang-native">· {chosen.native}</span>}
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>
          {t("Change")}
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        className="input"
        type="search"
        placeholder={t("Search any language… e.g. Telugu, Spanish, తెలుగు")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t("Search song language")}
      />
      <div className="lang-list" role="listbox" aria-label={t("Song language")}>
        {results.map((l) => (
          <button
            type="button"
            key={l.name}
            role="option"
            aria-selected={value === l.name}
            className="lang-option"
            onClick={() => {
              onChange(l.name, "");
              setTypingOther(false);
              setOpen(false);
              setQuery("");
            }}
          >
            <span>{l.name}</span>
            {l.native && <span className="lang-native">{l.native}</span>}
          </button>
        ))}
        {results.length === 0 && <div className="lang-option muted">{t("No match – use “Other” below.")}</div>}
        <button type="button" className="lang-option" onClick={() => setTypingOther(true)}>
          <b>{t("Other – type a language")}</b>
          <span>✍️</span>
        </button>
      </div>
      {typingOther && (
        <div className="row" style={{ marginTop: 10 }}>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder={t("e.g. Banjara, Kutchi, Lingala")}
            defaultValue={other || query}
            maxLength={60}
            id="language-other"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const el = document.getElementById("language-other") as HTMLInputElement | null;
              const v = el?.value.trim() ?? "";
              if (v) {
                onChange("", v);
                setOpen(false);
              }
            }}
          >
            {t("Use")}
          </button>
        </div>
      )}
    </div>
  );
}
