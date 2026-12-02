import { BUSINESS } from "../lib/business";
import { SUPPORT_EMAIL } from "../lib/supabase";

// NOTE: This is a plain-English starting point, not legal advice.
// Please have it checked before launch (India: Digital Personal Data Protection Act, 2023;
// customers in Europe/UK: GDPR).

export default function Privacy() {
  return (
    <div className="container narrow page">
      <h1>Privacy policy</h1>
      <p className="muted small">Last updated: December 2026</p>

      <div className="card stack">
        <section>
          <h3>What we collect</h3>
          <ul>
            <li>Your name, email address and login details.</li>
            <li>The story you tell us about your loved one: text, voice notes, photos and video clips.</li>
            <li>Order details: package, country, and payment status. We never see or store your card or UPI details – payments are handled by Razorpay (India) and Stripe (other countries).</li>
          </ul>
        </section>
        <section>
          <h3>Why we use it</h3>
          <ul>
            <li>To write the lyrics and make your song and photo video.</li>
            <li>To email you about your order (confirmation, lyrics for approval, delivery).</li>
            <li>We never sell your data and never use your story for advertising.</li>
          </ul>
        </section>
        <section>
          <h3>Who can see your story</h3>
          <ul>
            <li>Only you and the StoryTune song team. Other customers cannot see it.</li>
            <li>To draft the lyrics, the story text and photo captions are sent to an AI service (Anthropic Claude). Voice notes may be turned into text by a speech-to-text service (OpenAI). These services process the data for us and do not publish it.</li>
            <li>Files are stored securely with Supabase (our database and storage provider).</li>
            <li>The share page for your finished song has a long private link. Anyone you send the link to can open it, so share it only with people you trust.</li>
          </ul>
        </section>
        <section>
          <h3>How long we keep it</h3>
          <ul>
            <li>Your raw story, photos, videos and voice notes are deleted automatically {BUSINESS.retentionDays} days after your song is delivered.</li>
            <li>We keep the final song, video and lyrics so you can play and download them later.</li>
            <li>Unfinished drafts that nobody opens for {BUSINESS.retentionDays} days are deleted.</li>
            <li>Payment records are kept as required by tax law.</li>
          </ul>
        </section>
        <section>
          <h3>Your choices</h3>
          <ul>
            <li>You can delete your story and photos at any time from the order page (“Delete my story &amp; photos”).</li>
            <li>To delete your account completely, email us at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</li>
            <li>Only share stories and photos of people who have agreed, or whom you have the right to share (you confirm this before paying).</li>
          </ul>
        </section>
        <section>
          <h3>Contact</h3>
          <p>
            Questions about privacy? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
        </section>
      </div>
    </div>
  );
}
