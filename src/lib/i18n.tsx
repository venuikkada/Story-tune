// Simple translations: the English sentence itself is the key.
//   t("Start your song")  ->  shows the translation if one exists, else English.
// To add a language: run `node scripts/extract-strings.mjs`, translate the
// generated JSON, save it as src/locales/<code>.json, then set ready: true below.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface AppLanguage {
  code: string;
  label: string;
  dir: "ltr" | "rtl";
  ready: boolean;
}

export const APP_LANGUAGES: AppLanguage[] = [
  { code: "en", label: "English", dir: "ltr", ready: true },
  { code: "hi", label: "हिन्दी", dir: "ltr", ready: false },
  { code: "te", label: "తెలుగు", dir: "ltr", ready: false },
  { code: "es", label: "Español", dir: "ltr", ready: false },
  { code: "ar", label: "العربية", dir: "rtl", ready: false },
];

type Dictionary = Record<string, string>;

// Lazy-load each language file only when chosen (keeps the app small on cheap phones).
const loaders: Record<string, () => Promise<Dictionary>> = Object.fromEntries(
  Object.entries(import.meta.glob<{ default: Dictionary }>("../locales/*.json")).map(([path, load]) => [
    path.replace(/^.*\/(\w+)\.json$/, "$1"),
    async () => (await load()).default,
  ]),
);

interface I18n {
  lang: string;
  setLang: (code: string) => void;
  t: (text: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18n>({ lang: "en", setLang: () => {}, t: (s) => s });

function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

function savedLanguage(): string {
  try {
    const saved = localStorage.getItem("st-lang");
    if (saved && APP_LANGUAGES.some((l) => l.code === saved && l.ready)) return saved;
  } catch {
    /* storage blocked */
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState(savedLanguage);
  const [dict, setDict] = useState<Dictionary>({});

  useEffect(() => {
    const info = APP_LANGUAGES.find((l) => l.code === lang) ?? APP_LANGUAGES[0];
    document.documentElement.lang = info.code;
    document.documentElement.dir = info.dir;
    if (lang === "en" || !loaders[lang]) {
      setDict({});
      return;
    }
    let alive = true;
    loaders[lang]().then((d) => alive && setDict(d)).catch(() => alive && setDict({}));
    return () => {
      alive = false;
    };
  }, [lang]);

  const setLang = useCallback((code: string) => {
    setLangState(code);
    try {
      localStorage.setItem("st-lang", code);
    } catch {
      /* ignore */
    }
  }, []);

  const t = useCallback((text: string, vars?: Record<string, string | number>) => fill(dict[text] || text, vars), [dict]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}

export function useT() {
  return useContext(I18nContext).t;
}
