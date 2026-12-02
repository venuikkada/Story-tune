// Emails are sent with Resend (https://resend.com). Free plan: 3,000 emails/month.
// If RESEND_API_KEY is not set, emails are skipped and only logged.

import { siteUrl } from "./http.ts";
import { formatMoney, PACKAGE_NAMES, type Currency, type PackageId } from "./pricing.ts";
import type { OrderRow } from "./db.ts";

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendEmail(to: string | string[] | null | undefined, subject: string, html: string): Promise<void> {
  const recipients = (Array.isArray(to) ? to : [to]).filter((x): x is string => !!x);
  if (recipients.length === 0) return;
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.log(`[email skipped – no RESEND_API_KEY] to=${recipients.join(",")} subject=${subject}`);
    return;
  }
  const from = Deno.env.get("EMAIL_FROM") ?? "StoryTune <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: recipients, subject, html }),
  });
  if (!res.ok) {
    console.error("Email failed:", res.status, await res.text());
  }
}

export function adminEmail(): string | null {
  return Deno.env.get("ADMIN_EMAIL") || null;
}

function layout(title: string, body: string, button?: { label: string; url: string }): string {
  const btn = button
    ? `<p style="text-align:center;margin:28px 0"><a href="${esc(button.url)}" style="background:#6E1423;color:#FBF6EC;text-decoration:none;padding:14px 26px;border-radius:999px;font-weight:bold;display:inline-block">${esc(button.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#F4EBD9;font-family:Georgia,'Times New Roman',serif;color:#2B1A17">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F4EBD9;padding:24px 12px"><tr><td align="center">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FBF6EC;border-radius:18px;overflow:hidden;border:1px solid #E8D29A">
    <tr><td style="background:#4A0D18;padding:22px;text-align:center">
      <div style="color:#E8D29A;font-size:26px;letter-spacing:1px">♪ StoryTune</div>
      <div style="color:#F4EBD9;font-size:13px;margin-top:4px;font-family:Arial,sans-serif">Songs made from your memories</div>
    </td></tr>
    <tr><td style="padding:28px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6">
      <h1 style="font-family:Georgia,serif;color:#6E1423;font-size:24px;margin:0 0 16px">${esc(title)}</h1>
      ${body}
      ${btn}
    </td></tr>
    <tr><td style="background:#F4EBD9;padding:16px;text-align:center;font-family:Arial,sans-serif;font-size:12px;color:#7A6A64">
      StoryTune · <a href="${siteUrl()}" style="color:#6E1423">${esc(siteUrl().replace(/^https?:\/\//, ""))}</a><br/>
      Created by Venu Brushwood
    </td></tr>
  </table></td></tr></table></body></html>`;
}

function orderLabel(o: OrderRow): string {
  return `#${o.order_no}`;
}

function packageLine(o: OrderRow): string {
  const pkg = o.package ? PACKAGE_NAMES[o.package as PackageId] : "";
  const total = o.amount_total != null && o.currency ? formatMoney(o.amount_total, o.currency as Currency) : "";
  return `${esc(pkg)}${o.express ? " + Express same-day" : ""}${total ? ` — <b>${esc(total)}</b>` : ""}`;
}

export const emails = {
  paidCustomer(o: OrderRow) {
    return {
      subject: `We've received your story for ${o.person_name ?? "your loved one"} (${orderLabel(o)})`,
      html: layout(
        "Thank you! Your song has begun ♪",
        `<p>We have received your payment and the story of <b>${esc(o.person_name)}</b>.</p>
         <p>Order ${orderLabel(o)}: ${packageLine(o)}</p>
         <p>Next, we write the lyrics in <b>${esc(o.song_language)}</b>. We will email you to approve them before we make the song.</p>`,
        { label: "Track my order", url: `${siteUrl()}/order/${o.id}` },
      ),
    };
  },

  newOrderAdmin(o: OrderRow, customerEmail: string | null) {
    return {
      subject: `New paid order ${orderLabel(o)} – ${o.song_language ?? ""}${o.express ? " – EXPRESS" : ""}`,
      html: layout(
        `New order ${orderLabel(o)}`,
        `<p>Song for <b>${esc(o.person_name)}</b> · ${esc(o.occasion)} · ${esc(o.song_language)} · ${esc(o.country)}</p>
         <p>${packageLine(o)}</p><p>Customer: ${esc(customerEmail)}</p>
         <p>The AI is writing the lyrics now. They will be ready for your review in a minute or two.</p>`,
        { label: "Open in admin", url: `${siteUrl()}/admin/orders/${o.id}` },
      ),
    };
  },

  lyricsFailedAdmin(o: OrderRow, reason: string) {
    return {
      subject: `Lyrics could not be generated for ${orderLabel(o)}`,
      html: layout(
        "Lyrics need your attention",
        `<p>The AI could not write lyrics for order ${orderLabel(o)} (${esc(o.person_name)}).</p>
         <p>Reason: ${esc(reason)}</p><p>Open the order and press <b>Regenerate</b>, or write the lyrics yourself.</p>`,
        { label: "Open order", url: `${siteUrl()}/admin/orders/${o.id}` },
      ),
    };
  },

  lyricsForApproval(o: OrderRow) {
    const canChange = !o.change_used;
    return {
      subject: `Your lyrics for ${o.person_name ?? "your song"} are ready – please approve`,
      html: layout(
        "Your lyrics are ready ✍️",
        `<p>We have written the lyrics for <b>${esc(o.person_name)}</b>'s song${o.lyrics?.title ? `: <b>“${esc(o.lyrics.title)}”</b>` : ""}.</p>
         <p>Please read them and tap <b>Approve</b> so we can start making the song.</p>
         ${canChange ? "<p>Want something changed? You can ask for <b>one free change</b>.</p>" : ""}`,
        { label: "Read & approve lyrics", url: `${siteUrl()}/order/${o.id}` },
      ),
    };
  },

  changeRequestedAdmin(o: OrderRow, note: string) {
    return {
      subject: `Change requested for ${orderLabel(o)}`,
      html: layout(
        "Customer asked for a change",
        `<p>Order ${orderLabel(o)} (${esc(o.person_name)}):</p>
         <blockquote style="border-left:4px solid #C9A24A;margin:0;padding:8px 14px;background:#F4EBD9">${esc(note)}</blockquote>`,
        { label: "Open order", url: `${siteUrl()}/admin/orders/${o.id}` },
      ),
    };
  },

  approvedAdmin(o: OrderRow) {
    return {
      subject: `Lyrics approved for ${orderLabel(o)} – make the song${o.express ? " (EXPRESS)" : ""}`,
      html: layout(
        "Lyrics approved 🎉",
        `<p>The customer approved the lyrics for ${orderLabel(o)} (${esc(o.person_name)}). Time to make the song.</p>`,
        { label: "Open order", url: `${siteUrl()}/admin/orders/${o.id}` },
      ),
    };
  },

  deliveredCustomer(o: OrderRow) {
    const shareUrl = `${siteUrl()}/s/${o.share_token}`;
    return {
      subject: `Your song for ${o.person_name ?? "your loved one"} is ready! 🎶`,
      html: layout(
        "Your song is ready 🎶",
        `<p>The song for <b>${esc(o.person_name)}</b> is ready to play, download and share.</p>
         <p>Send this special link to ${esc(o.person_name)} — it has the song, lyrics and your memory photos:</p>
         <p style="background:#F4EBD9;padding:10px 14px;border-radius:10px;word-break:break-all"><a href="${esc(shareUrl)}" style="color:#6E1423">${esc(shareUrl)}</a></p>
         <p>We'd love to hear how they reacted. You can leave a review on your song page.</p>`,
        { label: "Open my song", url: `${siteUrl()}/song/${o.id}` },
      ),
    };
  },
};
