import { NavLink } from "react-router";

export function AdminNav() {
  return (
    <div className="admin-tabs">
      <NavLink end to="/admin" className={({ isActive }) => `btn btn-sm ${isActive ? "btn-primary" : "btn-outline"}`}>
        Dashboard
      </NavLink>
      <NavLink end to="/admin/orders" className={({ isActive }) => `btn btn-sm ${isActive ? "btn-primary" : "btn-outline"}`}>
        Orders
      </NavLink>
    </div>
  );
}

export const PACKAGE_SHORT: Record<string, string> = {
  short: "Short (1 min)",
  full: "Full + lyrics card",
  video: "Full + video",
};

export function money(amount: number | null | undefined, currency: string | null | undefined): string {
  if (amount == null || !currency) return "—";
  const major = amount / 100;
  return currency === "INR" ? `₹${major.toLocaleString("en-IN")}` : `$${major.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}
