// Prices in paise (INR) or cents (USD).
// KEEP IN SYNC with src/lib/pricing.ts (that file only shows prices; this one charges them).

export type Currency = "INR" | "USD";
export type PackageId = "short" | "full" | "video";

export const PRICES: Record<Currency, Record<PackageId | "express", number>> = {
  INR: { short: 29900, full: 59900, video: 99900, express: 20000 },
  USD: { short: 900, full: 1900, video: 2900, express: 700 },
};

export const PACKAGE_NAMES: Record<PackageId, string> = {
  short: "Short song (1 min audio)",
  full: "Full song + lyrics card",
  video: "Full song + photo memory video",
};

/** Smallest amount the payment gateways accept. */
export const MIN_CHARGE: Record<Currency, number> = { INR: 100, USD: 50 };

export const REFERRAL_DISCOUNT = 0.1; // friend gets 10% off
export const REFERRAL_REWARD = 0.1; // referrer gets 10% credit

export function currencyForCountry(country: string | null | undefined): Currency {
  return country === "IN" ? "INR" : "USD";
}

export function isPackage(p: unknown): p is PackageId {
  return p === "short" || p === "full" || p === "video";
}

export function formatMoney(amountMinor: number, currency: Currency): string {
  const major = amountMinor / 100;
  const digits = Number.isInteger(major) ? 0 : 2;
  const opts = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  return currency === "INR" ? "₹" + major.toLocaleString("en-IN", opts) : "$" + major.toLocaleString("en-US", opts);
}

/** A share of an amount, rounded to whole rupees (INR) or cents (USD). */
export function shareOf(amountMinor: number, fraction: number, currency: Currency): number {
  const raw = amountMinor * fraction;
  return currency === "INR" ? Math.round(raw / 100) * 100 : Math.round(raw);
}
