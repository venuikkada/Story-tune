# StoryTune 🎵

**Personalised AI song gifts in any language in the world.**
A customer tells the life story of someone they love (with photos and voice notes),
AI drafts the lyrics, the admin makes the song and delivers it with a beautiful share page.

*Created by Venu Brushwood.*

---

## What's inside

**Customer**
- Sign up with email + password (email confirmation), forgot password, optional Google login
- 9-step story form with progress bar, auto-save (also works offline on the phone), “Skip” on optional steps, an example under every box
- Voice note on every text box, photos on every memory step (up to 60 photos + 5 video clips of 30 s), compressed on the phone to save data
- Searchable list of 250+ world languages + “Other”
- Prices in ₹ (India, Razorpay: UPI/cards) or $ (other countries, Stripe)
- Track order, approve lyrics or request one free change
- Song page: player, lyrics (native script + English letters), photo slideshow, download, share to WhatsApp / Instagram / email, review, referral code (friend gets 10% off, you get 10% credit)
- Private share page for the loved one with a “Make one at StoryTune” banner
- Delete story & photos any time; auto-delete 90 days after delivery

**Admin**
- Dashboard: orders today, revenue this month (₹ and $), pending orders, top languages, work queue (express first)
- Order list with status tabs and filters (language, package, country, date, search)
- Full story with all photos, videos, voice notes (+ transcripts)
- Edit lyrics, Regenerate with notes, Copy lyrics, Copy style prompt, suggested photo order
- Download all photos as a zip, upload final MP3/MP4, send for approval, mark delivered (auto emails)

**AI lyrics (server only)** – Claude writes verse/chorus/verse/chorus/bridge/chorus lyrics in the
chosen language and script plus a romanised version, puts the name (phonetic spelling) in every
chorus, strictly leaves out anything marked “do not mention”, never copies songs or names singers,
and writes a music-style prompt and a photo plan. The API key never reaches the browser.

## Tech

- **App:** React 19 + TypeScript + Vite, plain CSS (small and fast on cheap Android phones), lazy-loaded pages, installable (PWA manifest), ready to wrap as an APK with Capacitor
- **Backend:** Supabase – Auth, Postgres with row-level security, private Storage, Edge Functions (Deno)
- **Payments:** Razorpay (India) and Stripe Checkout (rest of the world), verified on the server with signatures and webhooks
- **AI:** Anthropic Claude (lyrics), optional OpenAI speech-to-text (voice notes)
- **Email:** Resend

## Folders

```
src/
  pages/            Home, auth, wizard (9 steps), account, order, song, share, admin, privacy, terms
  components/       Layout, photo picker, voice notes, language picker, song player…
  lib/              Supabase client, auth, translations, prices, languages, story model, uploads
  locales/          App translations (add Hindi, Telugu, Spanish, Arabic here)
supabase/
  migrations/       Database tables, privacy rules, storage buckets (run once)
  functions/        Server functions: payments, webhooks, AI lyrics, emails, share page, clean-up
  templates/        Branded signup / reset-password emails
  cron.sql          Nightly 90-day privacy clean-up job
docs/SETUP.md       Step-by-step setup and daily admin routine
```

## Quick start

```bash
npm install
cp .env.example .env    # add your Supabase URL and anon key
npm run dev
```

Full setup (database, secrets, payments, emails, going live): **[docs/SETUP.md](docs/SETUP.md)**

## Not in this first version (by design)

Automatic song generation, app store release, live chat.
