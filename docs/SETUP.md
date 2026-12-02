# StoryTune – setup guide (simple steps)

This guide takes you from zero to a live StoryTune website. Follow the steps in order.
Time needed: about 2–3 hours the first time.

> **Golden rule:** secret keys (Anthropic, Razorpay secret, Stripe secret, Resend,
> Supabase service role) go ONLY into Supabase "function secrets" (Step 5).
> Never put them in the `.env` file, the code, or GitHub.

---

## 0. Accounts you need

| What | Why | Cost to start |
|---|---|---|
| [Supabase](https://supabase.com) | Login, database, photo storage, server functions | Free (upgrade to Pro ≈ $25/month when you have customers – photos fill the free 1 GB fast) |
| [Anthropic Console](https://console.anthropic.com) | AI that writes the lyrics (Claude) | Pay as you go, roughly ₹10–20 per song |
| [Razorpay](https://razorpay.com) | Payments in India (UPI, cards, net banking) | About 2% per payment |
| [Stripe](https://stripe.com) | Payments from other countries | About 3% + 30¢ per payment |
| [Resend](https://resend.com) | Sends order emails | Free up to 3,000 emails/month |
| [Vercel](https://vercel.com) or [Netlify](https://netlify.com) | Hosts the website | Free |
| A domain, e.g. `storytune.in` | Your web address | ≈ ₹800/year |
| (optional) [OpenAI](https://platform.openai.com) | Turns voice notes into text for the AI | A few paise per minute of audio |
| (optional) Google Cloud | "Continue with Google" button | Free |

Prices change – always check the provider's current pricing page.

---

## 1. Create the Supabase project

1. Supabase → **New project**. Region: **Mumbai (ap-south-1)** for fast loading in India.
2. Save the database password somewhere safe.
3. Go to **Project Settings → API**. Copy:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **anon / publishable key** (safe for the app)

## 2. Create the database

Easiest way (no tools needed):

1. Supabase → **SQL Editor → New query**.
2. Open `supabase/migrations/20261202000000_storytune_init.sql` from this project, copy everything, paste, press **Run**.
3. You should see "Success". This creates all tables, privacy rules and the two private storage buckets (`story-media`, `songs`).

(Developer way: `npx supabase link --project-ref YOUR-REF` then `npx supabase db push`.)

## 3. Login settings

Supabase → **Authentication**:

1. **URL Configuration**
   - Site URL: `https://your-domain.com`
   - Redirect URLs: add `https://your-domain.com/**` and `http://localhost:5173/**`
2. **Sign In / Providers → Email**: turn ON "Confirm email".
3. **Emails → SMTP Settings**: turn on custom SMTP using Resend
   (host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key).
   *Important:* Supabase's built-in email only sends a few emails per hour – real customers
   will not get their confirmation link without this.
4. **Emails → Templates**: paste `supabase/templates/confirm.html` into "Confirm signup"
   and `supabase/templates/recovery.html` into "Reset password".

**Google login (optional):** Authentication → Providers → Google → follow Supabase's
instructions to create a Google OAuth client, then set `VITE_GOOGLE_LOGIN=true` in Step 9.

## 4. Email sending (Resend)

1. Resend → **Domains** → add your domain and add the DNS records it shows (10 minutes).
2. Resend → **API Keys** → create a key. You will use it in Step 5.

## 5. Server functions and secret keys

Install the Supabase tool once (needs Node.js 20+ on your computer):

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
```

Set the secrets (replace every value):

```bash
npx supabase secrets set \
  SITE_URL=https://your-domain.com \
  ADMIN_EMAIL=you@your-domain.com \
  EMAIL_FROM="StoryTune <songs@your-domain.com>" \
  RESEND_API_KEY=re_xxx \
  ANTHROPIC_API_KEY=sk-ant-xxx \
  RAZORPAY_KEY_ID=rzp_live_xxx \
  RAZORPAY_KEY_SECRET=xxx \
  RAZORPAY_WEBHOOK_SECRET=make-up-a-long-random-text \
  STRIPE_SECRET_KEY=sk_live_xxx \
  STRIPE_WEBHOOK_SECRET=whsec_xxx \
  CRON_SECRET=make-up-another-long-random-text
```

Optional secrets:

| Secret | What it does |
|---|---|
| `OPENAI_API_KEY` | Voice notes are turned into text so the AI can use them. Without it, you listen to voice notes yourself in the admin page. |
| `AI_MODEL` | Default `claude-opus-5-5`. |
| `AI_EFFORT` | Default `medium` (good quality, finishes well inside the time limit). |

Deploy all functions:

```bash
npx supabase functions deploy --no-verify-jwt
```

(`--no-verify-jwt` is correct here: each function checks who is calling by itself,
and the payment webhooks must be reachable by Razorpay and Stripe.)

## 6. Payment webhooks

These tell StoryTune when a payment succeeds, even if the customer closes the app.

**Razorpay** (Dashboard → Account & Settings → Webhooks → Add):
- URL: `https://YOUR-PROJECT-REF.supabase.co/functions/v1/razorpay-webhook`
- Secret: the same text you used for `RAZORPAY_WEBHOOK_SECRET`
- Events: `payment.captured`, `order.paid`
- Also check **Payment capture** is set to *Automatic*.

**Stripe** (Developers → Webhooks → Add endpoint):
- URL: `https://YOUR-PROJECT-REF.supabase.co/functions/v1/stripe-webhook`
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`
- Copy the "Signing secret" (`whsec_…`) into `STRIPE_WEBHOOK_SECRET` (Step 5) and deploy again.

Start with **test mode** keys in both, test everything, then switch to live keys.

## 7. Make yourself the admin

1. Open the website and sign up with your own email.
2. Supabase → SQL Editor → run:

```sql
update public.profiles set role = 'admin' where email = 'you@your-domain.com';
```

3. Sign out and in again. You will see **Admin** in the top menu.

## 8. Automatic 90-day privacy clean-up

1. Supabase → **Database → Extensions** → turn on `pg_cron` and `pg_net`.
2. Open `supabase/cron.sql`, replace `YOUR-PROJECT-REF` and `YOUR-CRON-SECRET`, run it in the SQL Editor.

Every night at 3 AM (India time) it deletes stories and photos 90 days after delivery
(songs and videos are kept) and removes drafts nobody touched for 90 days.

## 9. Put the website online

**On your computer (to try it):**

```bash
npm install
cp .env.example .env      # then fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev               # open http://localhost:5173
```

**Live on Vercel (free):**
1. Push this project to GitHub.
2. Vercel → Add New Project → pick the repository.
3. Add environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
   `VITE_SUPPORT_EMAIL`, and `VITE_GOOGLE_LOGIN` (true/false).
4. Deploy, then connect your domain in Vercel → Settings → Domains.

(Netlify works too – the `public/_redirects` file is already there.)

## 10. Test before you launch

Use test keys and go through one full order:

- [ ] Sign up → confirmation email arrives → link opens the app
- [ ] Forgot password email works
- [ ] Fill all 9 steps on a cheap Android phone, add photos and a voice note
- [ ] Close the browser mid-way → reopen → draft is still there
- [ ] Pay with India selected (Razorpay test UPI `success@razorpay`)
- [ ] Pay with USA selected (Stripe test card `4242 4242 4242 4242`, any future date, any CVC)
- [ ] You get the "New order" email; lyrics appear in Admin within 1–2 minutes
- [ ] Send lyrics for approval → customer email → request a change → regenerate → approve
- [ ] Upload an MP3 (and MP4) → Mark delivered → customer gets the song email
- [ ] Open the share link in a private window; WhatsApp share works
- [ ] "Delete my story & photos" works

---

## Your daily admin routine

1. **Email "New paid order"** arrives → open it → Admin order page.
2. **Read the AI lyrics.** Fix anything, press *Save*. Not happy? *Regenerate* with notes.
3. Press **Send lyrics for approval** → the customer gets an email.
4. When the customer **approves** (you get an email), make the song:
   - *Copy style prompt* and *Copy lyrics* → paste into your music tool.
   - For video packages: *Download all photos* (zip has photos in order, favourites marked,
     and a suggested photo order per song section) → make the video in CapCut / Canva.
5. **Upload MP3 / MP4** → **Mark delivered & email**. Done.

Express orders show ⚡ and are always at the top of the dashboard work queue.

> ⚠️ Check your music tool's licence. Many AI music tools only allow commercial use
> (selling songs) on their paid plans. Make sure your plan allows it.

---

## Turning it into an Android app (later)

The app is already a mobile-first single-page app, so wrapping it is quick with Capacitor:

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init StoryTune in.storytune.app --web-dir dist
npm run build && npx cap add android && npx cap open android
```

Things to handle at that time:
- Google login inside an app needs the native Google sign-in plugin (Google blocks login in web views).
- Payment: Razorpay has an Android SDK; Play Store rules for digital goods should be checked
  (a personalised song made by a person is usually treated as a service, but confirm before release).
- Microphone permission for voice notes.

## Adding app languages (Hindi, Telugu, Spanish, Arabic)

See `src/locales/README.md`. One command creates the list of sentences to translate.
