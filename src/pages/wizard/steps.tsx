import { useRef, type Dispatch, type SetStateAction } from "react";
import { Field } from "../../components/Field";
import { LanguagePicker } from "../../components/LanguagePicker";
import { useMedia } from "../../components/MediaContext";
import { PhotoPicker } from "../../components/PhotoPicker";
import { ChipGroup } from "../../components/ui";
import { VoiceNotes } from "../../components/VoiceNotes";
import { useT } from "../../lib/i18n";
import { LIMITS, type MediaItem } from "../../lib/media";
import {
  FEELINGS,
  LENGTHS,
  MEMORY_FIELDS,
  MOODS,
  newId,
  OCCASIONS,
  QUALITIES,
  RELATIONS,
  SINGERS,
  STYLES,
  type Mention,
  type Story,
} from "../../lib/story";

export interface StepProps {
  story: Story;
  update: Dispatch<SetStateAction<Story>>;
}

function useSetters(update: StepProps["update"]) {
  return {
    basics: <K extends keyof Story["basics"]>(k: K, v: Story["basics"][K]) => update((s) => ({ ...s, basics: { ...s.basics, [k]: v } })),
    life: <K extends keyof Story["life"]>(k: K, v: Story["life"][K]) => update((s) => ({ ...s, life: { ...s.life, [k]: v } })),
  };
}

function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={onClick} aria-label={label}>
      🗑 {label}
    </button>
  );
}

// ---------------------------------------------------------------- Step 1
export function StepBasics({ story, update }: StepProps) {
  const t = useT();
  const set = useSetters(update).basics;
  const b = story.basics;
  const who = b.name.trim() || t("they");
  return (
    <div>
      <p className="step-intro">{t("Let's start with the basics. Only the first few questions are needed.")}</p>
      <Field id="name" label={t("Who is this song for?")} value={b.name} onChange={(v) => set("name", v)} example={t("e.g. Lakshmi Devi")} maxLength={80} />
      <Field id="nickname" label={t("What do you call them?")} optional value={b.nickname} onChange={(v) => set("nickname", v)} example={t("e.g. Amma, Nanna, Chinnu, Babe")} maxLength={60} />
      <Field
        id="pronunciation"
        label={t("How do you say the name?")}
        optional
        value={b.pronunciation}
        onChange={(v) => set("pronunciation", v)}
        example={t("Write it the way it sounds, e.g. LUCK-shmee DAY-vee. Or record it below.")}
        voiceKey="basics.pronunciation"
        maxLength={120}
      />
      <Field
        id="relation"
        label={t("{name} is your…", { name: who })}
        value={b.relation}
        onChange={(v) => set("relation", v)}
        example={t("e.g. Mother, Husband, Best friend")}
        list="relations"
        maxLength={60}
      />
      <datalist id="relations">
        {RELATIONS.map((r) => (
          <option key={r} value={t(r)} />
        ))}
      </datalist>

      <div className="field">
        <div className="label">{t("What is the occasion?")}</div>
        <ChipGroup big options={OCCASIONS.map((o) => ({ ...o, label: t(o.label) }))} value={b.occasion} onChange={(v) => set("occasion", v)} label={t("Occasion")} />
        {b.occasion === "other" && (
          <input className="input" style={{ marginTop: 10 }} placeholder={t("e.g. Graduation, New baby, Get well soon")} value={b.occasionOther} maxLength={80} onChange={(e) => set("occasionOther", e.target.value)} />
        )}
      </div>
      <Field id="occasionDate" type="date" label={t("Occasion date")} optional value={b.occasionDate} onChange={(v) => set("occasionDate", v)} example={t("So we can deliver in time.")} />

      <div className="field">
        <div className="label">{t("Song language")}</div>
        <LanguagePicker value={b.language} other={b.languageOther} onChange={(l, o) => update((s) => ({ ...s, basics: { ...s.basics, language: l, languageOther: o } }))} />
        <div className="hint">{t("Lyrics come in the language's own script, plus English letters so anyone can sing along.")}</div>
      </div>

      <div className="field">
        <div className="label">
          {t("Music style")} <span className="optional-tag">({t("optional")})</span>
        </div>
        <ChipGroup options={STYLES.map((o) => ({ ...o, label: t(o.label) }))} value={b.style} onChange={(v) => set("style", v)} />
        {b.style === "custom" && (
          <input className="input" style={{ marginTop: 10 }} placeholder={t("e.g. Old Telugu film melody, Sufi, Ghazal, Lo-fi")} value={b.styleCustom} maxLength={120} onChange={(e) => set("styleCustom", e.target.value)} />
        )}
      </div>
      <div className="field">
        <div className="label">
          {t("Mood")} <span className="optional-tag">({t("optional")})</span>
        </div>
        <ChipGroup big options={MOODS.map((o) => ({ ...o, label: t(o.label) }))} value={b.mood} onChange={(v) => set("mood", v)} />
      </div>
      <div className="field">
        <div className="label">
          {t("Singer")} <span className="optional-tag">({t("optional")})</span>
        </div>
        <ChipGroup options={SINGERS.map((o) => ({ ...o, label: t(o.label) }))} value={b.singer} onChange={(v) => set("singer", v)} />
      </div>
      <div className="field">
        <div className="label">{t("Song length")}</div>
        <ChipGroup options={LENGTHS.map((o) => ({ ...o, label: t(o.label) }))} value={b.length} onChange={(v) => set("length", v)} />
        <div className="hint">{t("You can change this when you choose your package.")}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Step 2
export function StepLife({ story, update }: StepProps) {
  const t = useT();
  const media = useMedia();
  const set = useSetters(update).life;
  const l = story.life;
  const setMoment = (id: string, k: "year" | "text", v: string) =>
    update((s) => ({ ...s, life: { ...s.life, moments: s.life.moments.map((m) => (m.id === id ? { ...m, [k]: v } : m)) } }));

  return (
    <div>
      <p className="step-intro">{t("Tell us about their life. Write a little or a lot – or just record a voice note. Skip anything you like.")}</p>
      <Field id="birthplace" label={t("Where were they born?")} optional value={l.birthplace} onChange={(v) => set("birthplace", v)} example={t("e.g. A small village near Guntur, Andhra Pradesh")} voiceKey="life.birthplace" />
      <Field id="childhood" multiline label={t("What was their childhood like?")} optional value={l.childhood} onChange={(v) => set("childhood", v)} example={t("e.g. Climbed mango trees, walked 3 km to school, was the naughtiest of 6 children")} voiceKey="life.childhood" />
      <Field id="family" multiline label={t("Parents and family")} optional value={l.family} onChange={(v) => set("family", v)} example={t("e.g. Her father was a farmer, her mother sang folk songs while cooking")} voiceKey="life.family" />
      <Field id="education" multiline label={t("School and college")} optional value={l.education} onChange={(v) => set("education", v)} example={t("e.g. First girl in her village to finish college")} voiceKey="life.education" />
      <Field id="career" multiline label={t("Work or career")} optional value={l.career} onChange={(v) => set("career", v)} example={t("e.g. Taught maths for 32 years; students still visit her")} voiceKey="life.career" />

      <h3 style={{ marginTop: 24 }}>{t("Big life moments")}</h3>
      <p className="muted small">{t("Weddings, babies, first job, moving cities – add as many as you like, with up to 5 photos each.")}</p>
      {l.moments.map((m, i) => (
        <div className="entry" key={m.id}>
          <div className="entry-head">
            <span>
              {t("Moment")} {i + 1}
            </span>
            <RemoveButton
              label={t("Remove")}
              onClick={async () => {
                if (!window.confirm(t("Remove this moment and its photos?"))) return;
                await media.removeSection(`moment:${m.id}`);
                update((s) => ({ ...s, life: { ...s.life, moments: s.life.moments.filter((x) => x.id !== m.id) } }));
              }}
            />
          </div>
          <Field id={`m-year-${m.id}`} label={t("Year")} optional type="text" value={m.year} onChange={(v) => setMoment(m.id, "year", v.replace(/[^0-9s'–-]/g, "").slice(0, 9))} placeholder="1998" />
          <Field id={`m-text-${m.id}`} multiline label={t("What happened?")} value={m.text} onChange={(v) => setMoment(m.id, "text", v)} example={t("e.g. Our wedding at the Tirupati temple – it rained all day and we laughed")} voiceKey={`moment:${m.id}`} />
          <PhotoPicker section={`moment:${m.id}`} />
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-block" onClick={() => update((s) => ({ ...s, life: { ...s.life, moments: [...s.life.moments, { id: newId(), year: "", text: "" }] } }))}>
        + {t("Add a life moment")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Step 3
export function StepPeople({ story, update }: StepProps) {
  const t = useT();
  const media = useMedia();
  const setPerson = (id: string, k: "name" | "relation" | "memory", v: string) =>
    update((s) => ({ ...s, people: s.people.map((p) => (p.id === id ? { ...p, [k]: v } : p)) }));
  return (
    <div>
      <p className="step-intro">{t("Who are the special people in their life? Friends, children, grandchildren, a best friend from school…")}</p>
      {story.people.map((p, i) => (
        <div className="entry" key={p.id}>
          <div className="entry-head">
            <span>{p.name || `${t("Person")} ${i + 1}`}</span>
            <RemoveButton
              label={t("Remove")}
              onClick={async () => {
                if (!window.confirm(t("Remove this person and their photos?"))) return;
                await media.removeSection(`person:${p.id}`);
                update((s) => ({ ...s, people: s.people.filter((x) => x.id !== p.id) }));
              }}
            />
          </div>
          <div className="grid-2">
            <Field id={`p-name-${p.id}`} label={t("Name")} value={p.name} onChange={(v) => setPerson(p.id, "name", v)} example={t("e.g. Ravi")} maxLength={80} />
            <Field id={`p-rel-${p.id}`} label={t("Relation")} value={p.relation} onChange={(v) => setPerson(p.id, "relation", v)} example={t("e.g. Grandson, College friend")} maxLength={60} />
          </div>
          <Field id={`p-mem-${p.id}`} multiline label={t("One memory of them together")} optional value={p.memory} onChange={(v) => setPerson(p.id, "memory", v)} example={t("e.g. Every Sunday they made dosas together and argued about cricket")} voiceKey={`person:${p.id}`} />
          <PhotoPicker section={`person:${p.id}`} label={t("Photos together")} />
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-block" onClick={() => update((s) => ({ ...s, people: [...s.people, { id: newId(), name: "", relation: "", memory: "" }] }))}>
        + {t("Add a person")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Step 4
const MENTIONS: { id: Mention; label: string }[] = [
  { id: "proud", label: "Mention proudly" },
  { id: "gentle", label: "Mention gently" },
  { id: "skip", label: "Do not mention" },
];

export function StepStruggles({ story, update }: StepProps) {
  const t = useT();
  const media = useMedia();
  const setItem = (id: string, k: "hardship" | "overcame" | "mention", v: string) =>
    update((s) => ({ ...s, struggles: s.struggles.map((x) => (x.id === id ? { ...x, [k]: v } : x)) }));
  return (
    <div>
      <p className="step-intro">{t("Every life has hard times. What did they face, and how did they get through it? You decide what goes in the song.")}</p>
      <div className="alert alert-info small">{t("“Do not mention” means it will never appear in the song. It only helps our songwriter understand them.")}</div>
      {story.struggles.map((st, i) => (
        <div className="entry" key={st.id}>
          <div className="entry-head">
            <span>
              {t("Struggle")} {i + 1}
            </span>
            <RemoveButton
              label={t("Remove")}
              onClick={async () => {
                if (!window.confirm(t("Remove this and its photos?"))) return;
                await media.removeSection(`struggle:${st.id}`);
                update((s) => ({ ...s, struggles: s.struggles.filter((x) => x.id !== st.id) }));
              }}
            />
          </div>
          <Field id={`s-h-${st.id}`} multiline label={t("What hardship did they face?")} value={st.hardship} onChange={(v) => setItem(st.id, "hardship", v)} example={t("e.g. Lost his job in 2008 with two small kids at home")} voiceKey={`struggle:${st.id}`} />
          <Field id={`s-o-${st.id}`} multiline label={t("How did they overcome it?")} value={st.overcame} onChange={(v) => setItem(st.id, "overcame", v)} example={t("e.g. Started a small tea stall that became the busiest in town")} />
          <div className="field">
            <div className="label">{t("In the song…")}</div>
            <ChipGroup options={MENTIONS.map((m) => ({ ...m, label: t(m.label) }))} value={st.mention} onChange={(v) => setItem(st.id, "mention", v)} />
          </div>
          <PhotoPicker section={`struggle:${st.id}`} label={t("Photos (optional)")} />
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-block" onClick={() => update((s) => ({ ...s, struggles: [...s.struggles, { id: newId(), hardship: "", overcame: "", mention: "gentle" }] }))}>
        + {t("Add a struggle or victory")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Step 5
export function StepQualities({ story, update }: StepProps) {
  const t = useT();
  const custom = useRef<HTMLInputElement>(null);
  const selected = new Set(story.qualities.map((q) => q.name));
  const toggle = (name: string) =>
    update((s) =>
      s.qualities.some((q) => q.name === name)
        ? { ...s, qualities: s.qualities.filter((q) => q.name !== name) }
        : { ...s, qualities: [...s.qualities, { name, example: "" }] },
    );
  const addCustom = () => {
    const v = custom.current?.value.trim();
    if (v && !selected.has(v)) toggle(v.slice(0, 40));
    if (custom.current) custom.current.value = "";
  };
  const extra = story.qualities.filter((q) => !QUALITIES.includes(q.name)).map((q) => q.name);
  return (
    <div>
      <p className="step-intro">{t("Tap the words that describe them best. Then give one real example for each – examples make the best lyrics.")}</p>
      <div className="chips" style={{ marginBottom: 12 }}>
        {[...QUALITIES, ...extra].map((q) => (
          <button key={q} type="button" className="chip" aria-pressed={selected.has(q)} onClick={() => toggle(q)}>
            {selected.has(q) ? "✓ " : ""}
            {t(q)}
          </button>
        ))}
      </div>
      <div className="row" style={{ marginBottom: 20 }}>
        <input ref={custom} className="input" style={{ flex: 1 }} placeholder={t("Add your own, e.g. Generous")} maxLength={40} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())} />
        <button type="button" className="btn btn-outline" onClick={addCustom}>
          {t("Add")}
        </button>
      </div>
      {story.qualities.map((q) => (
        <Field
          key={q.name}
          id={`q-${q.name}`}
          multiline
          label={t("{quality} – one real example", { quality: t(q.name) })}
          value={q.example}
          onChange={(v) => update((s) => ({ ...s, qualities: s.qualities.map((x) => (x.name === q.name ? { ...x, example: v } : x)) }))}
          example={t("e.g. She gives her lunch to the watchman every day and says she isn't hungry")}
          voiceKey={`quality:${q.name}`}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Step 6
export function StepMemories({ story, update }: StepProps) {
  const t = useT();
  return (
    <div>
      <p className="step-intro">{t("The little things make a song feel like them. Fill in any you like.")}</p>
      {MEMORY_FIELDS.map((f) => (
        <div className="entry" key={f.key}>
          <Field
            id={`mem-${f.key}`}
            multiline
            label={t(f.label)}
            optional
            value={story.memories[f.key] ?? ""}
            onChange={(v) => update((s) => ({ ...s, memories: { ...s.memories, [f.key]: v } }))}
            example={t(f.example)}
            voiceKey={`memories.${f.key}`}
          />
          <PhotoPicker section={`memory:${f.key}`} />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Step 7
export function StepMessage({ story, update }: StepProps) {
  const t = useT();
  const m = story.message;
  const name = story.basics.nickname || story.basics.name || t("them");
  const toggle = (f: string) =>
    update((s) => ({
      ...s,
      message: { ...s.message, feelings: s.message.feelings.includes(f) ? s.message.feelings.filter((x) => x !== f) : [...s.message.feelings, f] },
    }));
  return (
    <div>
      <p className="step-intro">{t("This is the heart of the song.")}</p>
      <div className="field">
        <div className="label">{t("What do you want {name} to feel when they hear it?", { name })}</div>
        <div className="chips">
          {FEELINGS.map((f) => (
            <button key={f} type="button" className="chip" aria-pressed={m.feelings.includes(f)} onClick={() => toggle(f)}>
              {m.feelings.includes(f) ? "✓ " : ""}
              {t(f)}
            </button>
          ))}
        </div>
        <input className="input" style={{ marginTop: 10 }} placeholder={t("Something else? e.g. That we will always be there")} value={m.feelOther} maxLength={200} onChange={(e) => update((s) => ({ ...s, message: { ...s.message, feelOther: e.target.value } }))} />
      </div>
      <Field
        id="message"
        multiline
        label={t("Your message to {name}, in your own words", { name })}
        optional
        value={m.message}
        onChange={(v) => update((s) => ({ ...s, message: { ...s.message, message: v } }))}
        example={t("e.g. Amma, everything I am is because of you. Thank you for every sacrifice you never talked about.")}
        voiceKey="message.message"
      />
    </div>
  );
}

// ---------------------------------------------------------------- Step 8
export function orderedPhotos(items: MediaItem[], story: Story): MediaItem[] {
  const order = story.gallery.order;
  return items
    .filter((m) => m.kind === "photo")
    .sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      return (ia === -1 ? 1e6 : ia) - (ib === -1 ? 1e6 : ib) || a.created_at.localeCompare(b.created_at);
    });
}

export function StepGallery({ story, update }: StepProps) {
  const t = useT();
  const media = useMedia();
  const videoInput = useRef<HTMLInputElement>(null);
  const photos = orderedPhotos(media.items, story);
  const videos = media.items.filter((m) => m.kind === "video");
  const favourites = new Set(story.gallery.favourites);
  const uploadingVideos = media.pending["videos"] ?? 0;

  const move = (index: number, dir: -1 | 1) => {
    const ids = photos.map((p) => p.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    update((s) => ({ ...s, gallery: { ...s.gallery, order: ids } }));
  };
  const toggleFav = (id: string) =>
    update((s) => ({
      ...s,
      gallery: { ...s.gallery, favourites: s.gallery.favourites.includes(id) ? s.gallery.favourites.filter((x) => x !== id) : [...s.gallery.favourites, id] },
    }));

  return (
    <div>
      <p className="step-intro">{t("Here are all your photos. Put them in order, tap ★ on your favourites for the video, and add more if you like.")}</p>
      <div className="row-between small muted" style={{ marginBottom: 10 }}>
        <span>
          📷 {media.photoCount} / {LIMITS.photosTotal} {t("photos")}
        </span>
        <span>
          ★ {favourites.size} {t("favourites")}
        </span>
      </div>
      <div className="thumbs" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
        {photos.map((p, i) => (
          <div className="photo-cell" key={p.id}>
            <div className="thumb">
              <img src={p.thumbUrl} alt={p.caption ?? ""} loading="lazy" />
              <button type="button" className="thumb-star" aria-pressed={favourites.has(p.id)} aria-label={t("Favourite")} onClick={() => toggleFav(p.id)}>
                ★
              </button>
              <button type="button" className="thumb-remove" aria-label={t("Remove photo")} onClick={() => media.remove(p)}>
                ×
              </button>
            </div>
            <input className="thumb-caption" placeholder={t("Caption (optional)")} value={p.caption ?? ""} maxLength={300} onChange={(e) => media.setCaption(p.id, e.target.value)} />
            <div className="order-btns">
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move earlier")}>
                ◀
              </button>
              <span className="small muted" style={{ alignSelf: "center" }}>
                {i + 1}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === photos.length - 1} onClick={() => move(i, 1)} aria-label={t("Move later")}>
                ▶
              </button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14 }}>
        <PhotoPicker section="gallery" max={LIMITS.photosTotal} label={t("Add more photos")} />
      </div>

      <h3 style={{ marginTop: 24 }}>{t("Video clips")}</h3>
      <p className="muted small">{t("Up to {n} short clips of {s} seconds each – a laugh, a dance, a blessing.", { n: LIMITS.videos, s: LIMITS.videoSeconds })}</p>
      <div className="thumbs" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
        {videos.map((v) => (
          <div className="thumb" key={v.id}>
            <video src={v.url} preload="metadata" controls playsInline />
            <button type="button" className="thumb-remove" aria-label={t("Remove video")} onClick={() => media.remove(v)}>
              ×
            </button>
          </div>
        ))}
        {Array.from({ length: uploadingVideos }).map((_, i) => (
          <div className="thumb uploading" key={i}>
            {t("Uploading…")}
          </div>
        ))}
        {videos.length + uploadingVideos < LIMITS.videos && (
          <button type="button" className="add-tile" onClick={() => media.requireAccount() && videoInput.current?.click()}>
            <span className="plus">🎬</span>
            {t("Add video")}
          </button>
        )}
      </div>
      <input
        ref={videoInput}
        type="file"
        accept="video/*"
        hidden
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) media.addVideos(files);
        }}
      />
      <VoiceHint />
    </div>
  );
}

function VoiceHint() {
  const t = useT();
  return (
    <div className="card-soft small" style={{ marginTop: 22 }}>
      <b>{t("Anything else?")}</b> {t("Record a voice note with anything we missed.")}
      <VoiceNotes voiceKey="gallery.notes" />
    </div>
  );
}
