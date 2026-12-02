import { BUSINESS } from "../lib/business";
import { SUPPORT_EMAIL } from "../lib/supabase";

// NOTE: Plain-English starting point, not legal advice. Please review before launch,
// especially the refund rules and the music tool's commercial-use licence.

export default function Terms() {
  return (
    <div className="container narrow page">
      <h1>Terms of service</h1>
      <p className="muted small">Last updated: December 2026</p>

      <div className="card stack">
        <section>
          <h3>What you get</h3>
          <p>
            StoryTune makes a personalised song from the story you share. Depending on your package you receive a 1-minute song, a full song with a lyrics card, or a full song with a photo memory video. Songs are made by our team with the help of AI tools.
          </p>
        </section>
        <section>
          <h3>Lyrics approval and changes</h3>
          <ul>
            <li>We send you the lyrics to approve before making the song.</li>
            <li>One change to the lyrics is free. Further changes may cost extra.</li>
            <li>Once you approve the lyrics, we start making the song and the lyrics cannot be changed for free.</li>
          </ul>
        </section>
        <section>
          <h3>Delivery</h3>
          <ul>
            <li>Normal delivery: usually {BUSINESS.deliveryTime} after you approve the lyrics.</li>
            <li>Express: same day, for orders placed before {BUSINESS.expressCutoff} and lyrics approved the same day.</li>
            <li>We deliver by email and on your song page.</li>
          </ul>
        </section>
        <section>
          <h3>Refunds</h3>
          <ul>
            <li>Full refund if you cancel before we send you the lyrics.</li>
            <li>After lyrics are sent, we will work with you to fix any problem. If we cannot deliver your song, we refund you in full.</li>
            <li>Express fee is refunded if we miss the same-day delivery.</li>
            <li>Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> for any refund.</li>
          </ul>
        </section>
        <section>
          <h3>Your content</h3>
          <ul>
            <li>You confirm that you have permission to share the story and photos of the person the song is about.</li>
            <li>Do not upload anything illegal, hateful, or that you do not have the right to use.</li>
            <li>We may refuse orders that ask for hurtful, defamatory or copied content.</li>
          </ul>
        </section>
        <section>
          <h3>Using your song</h3>
          <ul>
            <li>Your song is original and made for personal use: play it at home and at events, and share it with family and friends and on social media.</li>
            <li>Every song is written fresh. We never copy existing songs or imitate famous singers.</li>
            <li>Selling the song or using it in paid advertising needs our written permission.</li>
          </ul>
        </section>
        <section>
          <h3>Contact</h3>
          <p>
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </p>
        </section>
      </div>
    </div>
  );
}
