// Prices shown in the app. The server (supabase/functions/_shared/pricing.ts)
// is what actually charges – KEEP BOTH FILES THE SAME.
// Amounts are in paise (INR) or cents (USD).

export type Currency = "INR" | "USD";
export type PackageId = "short" | "full" | "video";

export const PRICES: Record<Currency, Record<PackageId | "express", number>> = {
  INR: { short: 29900, full: 59900, video: 99900, express: 20000 },
  USD: { short: 900, full: 1900, video: 2900, express: 700 },
};

export const PACKAGES: { id: PackageId; name: string; detail: string; includes: string[]; popular?: boolean }[] = [
  {
    id: "short",
    name: "Short song",
    detail: "1 minute audio",
    includes: ["1-minute personalised song (MP3)", "Lyrics in native script + English letters", "Private share page"],
  },
  {
    id: "full",
    name: "Full song + lyrics card",
    detail: "3–4 minute song",
    includes: ["Full personalised song (MP3)", "Beautiful lyrics card", "Private share page"],
    popular: true,
  },
  {
    id: "video",
    name: "Full song + photo memory video",
    detail: "Song + video with your photos",
    includes: ["Full personalised song (MP3)", "Photo memory video (MP4)", "Lyrics card + share page"],
  },
];

export const REFERRAL_PERCENT = 10;

export function currencyForCountry(country: string | null | undefined): Currency {
  return country === "IN" ? "INR" : "USD";
}

export function formatMoney(amountMinor: number, currency: Currency): string {
  const major = amountMinor / 100;
  const digits = Number.isInteger(major) ? 0 : 2;
  const opts = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  return currency === "INR" ? "₹" + major.toLocaleString("en-IN", opts) : "$" + major.toLocaleString("en-US", opts);
}

/** Percentage of an amount, rounded to whole rupees (INR) or cents (USD). */
export function percentOf(amountMinor: number, percent: number, currency: Currency): number {
  const raw = (amountMinor * percent) / 100;
  return currency === "INR" ? Math.round(raw / 100) * 100 : Math.round(raw);
}

export function priceFor(pkg: PackageId, express: boolean, currency: Currency): number {
  return PRICES[currency][pkg] + (express ? PRICES[currency].express : 0);
}
