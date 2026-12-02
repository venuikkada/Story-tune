// =====================================================================
// DEMO MODE ONLY – a pretend Supabase backend that runs in the browser.
// Lets anyone click through the whole app with no server, keys or payments.
// Data stays on this device (localStorage + IndexedDB). Nothing is sent anywhere.
// =====================================================================
import { PRICES, type Currency, type PackageId } from "../pricing";
import { DEMO_ADMIN_EMAIL, registerDemoUrl } from "./urls";



type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
interface DB {
  version: number;
  users: { id: string; email: string; full_name: string | null }[];
  profiles: Row[];
  orders: Row[];
  media: Row[];
  order_events: Row[];
  reviews: Row[];
  credits: Row[];
  nextOrderNo: number;
}

const DB_KEY = "st-demo-db";
const DB_VERSION = 1;
const now = () => new Date().toISOString();
const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
const token = (n = 18) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const refCode = () => "ST" + Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

// ---------------------------------------------------------------- storage (IndexedDB for files)
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("st-demo-files", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const memFiles = new Map<string, Blob>(); // fallback if IndexedDB is blocked
async function putFile(key: string, blob: Blob) {
  memFiles.set(key, blob);
  try {
    const d = await idb();
    await new Promise<void>((res, rej) => {
      const tx = d.transaction("files", "readwrite");
      tx.objectStore("files").put(blob, key);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    /* memory only */
  }
}
async function getFile(key: string): Promise<Blob | null> {
  if (memFiles.has(key)) return memFiles.get(key)!;
  try {
    const d = await idb();
    return await new Promise((res) => {
      const r = d.transaction("files").objectStore("files").get(key);
      r.onsuccess = () => res((r.result as Blob) ?? null);
      r.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}
async function delFile(key: string) {
  memFiles.delete(key);
  try {
    const d = await idb();
    d.transaction("files", "readwrite").objectStore("files").delete(key);
  } catch {
    /* ignore */
  }
}
const blobUrls = new Map<string, string>();
async function blobUrl(bucket: string, path: string): Promise<string | null> {
  const key = `${bucket}/${path}`;
  if (blobUrls.has(key)) return blobUrls.get(key)!;
  const blob = await getFile(key);
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  blobUrls.set(key, u);
  registerDemoUrl(key, u);
  return u;
}

// ---------------------------------------------------------------- database (localStorage)
let db: DB | null = null;
function load(): DB | null {
  try {
    const raw = localStorage.getItem(DB_KEY);
    const parsed = raw ? (JSON.parse(raw) as DB) : null;
    return parsed && parsed.version === DB_VERSION ? parsed : null;
  } catch {
    return null;
  }
}
function save() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* storage full – keep in memory */
  }
}

// ---------------------------------------------------------------- sample data (created on first visit)
async function makeImage(text: string, sub: string, c1: string, c2: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 900;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 1200, 900);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1200, 900);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(150 + i * 120, 700 - (i % 3) * 90, 60 + (i % 4) * 25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = "bold 84px Georgia, serif";
  ctx.fillText(text, 600, 430);
  ctx.font = "44px Georgia, serif";
  ctx.fillText(sub, 600, 510);
  return new Promise((res) => canvas.toBlob((b) => res(b!), "image/jpeg", 0.82));
}

/** A short, gentle demo tune (so the player has something to play). */
async function makeSong(): Promise<Blob> {
  const sr = 22050;
  const seconds = 18;
  const Ctx = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new Ctx(1, sr * seconds, sr);
  const master = ctx.createGain();
  master.gain.value = 0.25;
  master.connect(ctx.destination);
  const note = (freq: number, start: number, len: number, type: OscillatorType, vol: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, start + len);
    o.connect(g).connect(master);
    o.start(start);
    o.stop(start + len + 0.05);
  };
  const melody = [392, 440, 494, 587, 523, 494, 440, 392, 440, 494, 440, 392, 330, 349, 392, 392];
  const chords = [[196, 247, 294], [165, 196, 247], [131, 165, 196], [147, 185, 220]];
  for (let bar = 0; bar < 8; bar++) {
    const t = bar * 2.2;
    chords[bar % 4].forEach((f) => note(f, t, 2.1, "sine", 0.18));
    for (let i = 0; i < 4; i++) note(melody[(bar * 4 + i) % melody.length], t + i * 0.55, 0.5, "triangle", 0.5);
  }
  const buf = await ctx.startRendering();
  const data = buf.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  out.setUint32(4, 36 + data.length * 2, true);
  w(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, sr, true);
  out.setUint32(28, sr * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  w(36, "data");
  out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([out.buffer], { type: "audio/wav" });
}

const SAMPLE_LYRICS = (name: string, language: string) => ({
  title: "అమ్మ నీ చిరునవ్వు",
  title_romanised: "Amma Nee Chirunavvu",
  language,
  script_name: "Telugu script",
  native_text:
    "[Verse 1]\nగుంటూరు గాలిలో నీ పాట\nమామిడి చెట్టెక్కిన ఆ బాట\nబడిలో పిల్లలకు నువ్వే దీపం\nమా ఇంటికి నువ్వే ఆశా రూపం\n\n[Chorus]\nఅమ్మా లక్ష్మీ, నీవే మా వెలుగు\nనీ చిరునవ్వే మా ఇంటి పండుగ\n\n[Bridge]\nకష్టాలెన్నో ఎదురొచ్చినా\nనవ్వుతూ నిలిచావు అమ్మా\n\n[Final Chorus]\nఅమ్మా లక్ష్మీ, నీవే మా వెలుగు\nనీ చిరునవ్వే మా ఇంటి పండుగ",
  romanised_text:
    "[Verse 1]\nGuntur gaalilo nee paata\nMaamidi chettekkina aa baata\nBadilo pillalaku nuvve deepam\nMaa intiki nuvve aasha roopam\n\n[Chorus]\nAmmaa LUCK-shmee, neeve maa velugu\nNee chirunavve maa inti panduga\n\n[Bridge]\nKashtaalenno edurochhinaa\nNavvuthoo nilichaavu ammaa\n\n[Final Chorus]\nAmmaa LUCK-shmee, neeve maa velugu\nNee chirunavve maa inti panduga",
  sections: [],
  style_prompt: "Warm Telugu melody, 78 BPM, acoustic guitar, bansuri flute and soft tabla, emotional and hopeful, female lead vocal, Telugu lyrics",
  pronunciation_note: `${name}: LUCK-shmee DAY-vee`,
  details_used: ["Born near Guntur", "Climbed mango trees as a child", "Maths teacher for 32 years", "Smiles through every hardship"],
  notes_for_admin: "Demo sample lyrics.",
  model: "demo",
  version: 1,
  generated_at: now(),
});

async function seed(): Promise<DB> {
  const sampleCustomer = { id: uuid(), email: "priya@storytune.demo", full_name: "Priya" };
  const admin = { id: uuid(), email: DEMO_ADMIN_EMAIL, full_name: "StoryTune Admin" };
  const d: DB = {
    version: DB_VERSION,
    users: [sampleCustomer, admin],
    profiles: [
      { id: sampleCustomer.id, email: sampleCustomer.email, full_name: "Priya", role: "customer", referral_code: "STPRIYA8", country: "IN", created_at: now() },
      { id: admin.id, email: admin.email, full_name: "StoryTune Admin", role: "admin", referral_code: refCode(), country: "IN", created_at: now() },
    ],
    orders: [],
    media: [],
    order_events: [],
    reviews: [],
    credits: [],
    nextOrderNo: 1001,
  };

  const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
  const delivered = baseOrder(d, sampleCustomer.id, {
    status: "delivered",
    country: "IN",
    package: "video",
    express: false,
    consent: true,
    story: {
      basics: { name: "Lakshmi Devi", nickname: "Amma", pronunciation: "LUCK-shmee DAY-vee", relation: "Mother", occasion: "birthday", language: "Telugu", style: "melody", mood: "emotional", singer: "female", length: "full" },
      life: { birthplace: "A village near Guntur", childhood: "Climbed mango trees and was the fastest runner in the village.", career: "Taught maths for 32 years.", moments: [{ id: "m1", year: "1985", text: "Became a maths teacher" }] },
      people: [{ id: "p1", name: "Ravi", relation: "Husband", memory: "Scooter rides to Tirupati every summer." }],
      struggles: [{ id: "s1", hardship: "Lost her job in 2001", overcame: "Started a tuition centre at home", mention: "proud" }],
      qualities: [{ name: "Kind", example: "Feeds every stray dog on the street." }],
      memories: { food: "Gongura pickle", sayings: "Anni manchike – everything happens for good" },
      message: { feelings: ["Loved", "Proud"], message: "Amma, everything I am is because of you." },
      gallery: { order: [], favourites: [] },
    },
    amount_subtotal: 99900,
    amount_total: 99900,
    payment_provider: "razorpay",
    paid_at: ago(6),
    delivered_at: ago(2),
    approved_at: ago(4),
    created_at: ago(7),
    lyrics_status: "ready",
  });
  delivered.lyrics = SAMPLE_LYRICS("Lakshmi Devi", "Telugu");
  delivered.share_token = "sample-song-for-amma-lakshmi";
  d.orders.push(delivered);
  ["new", "paid", "lyrics_ready", "awaiting_approval", "making_song", "delivered"].forEach((s, i) =>
    d.order_events.push({ id: d.order_events.length + 1, order_id: delivered.id, status: s, created_at: ago(7 - i) }),
  );

  const making = baseOrder(d, sampleCustomer.id, {
    status: "making_song",
    country: "US",
    package: "full",
    express: true,
    consent: true,
    story: { basics: { name: "Rajesh Kumar", nickname: "Papa", relation: "Father", occasion: "retirement", language: "Hindi", style: "folk", mood: "inspiring", singer: "male", length: "full" }, life: { career: "35 years with Indian Railways", moments: [] }, people: [], struggles: [], qualities: [{ name: "Hardworking", example: "Never missed a single day of work." }], memories: {}, message: { feelings: ["Proud"], message: "" }, gallery: { order: [], favourites: [] } },
    amount_subtotal: 2600,
    amount_total: 2600,
    payment_provider: "stripe",
    paid_at: ago(0.2),
    approved_at: ago(0.05),
    created_at: ago(0.3),
    lyrics_status: "ready",
  });
  making.lyrics = { ...SAMPLE_LYRICS("Rajesh Kumar", "Hindi"), title: "Papa, Meri Shaan", title_romanised: "Papa, Meri Shaan", script_name: "Devanagari", native_text: "[Chorus]\nपापा, मेरी शान हो तुम\nहर सफ़र की पहचान हो तुम", romanised_text: "[Chorus]\nPapa, meri shaan ho tum\nHar safar ki pehchaan ho tum", style_prompt: "Uplifting Hindi folk, 96 BPM, dholak, harmonium and acoustic guitar, proud and warm, male vocal, Hindi lyrics" };
  d.orders.push(making);

  // sample photos + song
  const photos: [string, string, string, string, string][] = [
    ["Amma", "1985 · first day as a teacher", "#c9a24a", "#6e1423", "moment:m1"],
    ["Amma & Nanna", "Tirupati, 1992", "#2b6e8a", "#f4ebd9", "person:p1"],
    ["Our home", "Guntur", "#8c2a3a", "#e8d29a", "gallery"],
    ["The tuition centre", "2002", "#4a0d18", "#c9a24a", "struggle:s1"],
    ["Sunday lunch", "Gongura pickle day", "#a8822e", "#4a0d18", "memory:food"],
    ["60 years young", "2026", "#6e1423", "#e8d29a", "gallery"],
  ];
  for (const [title, sub, c1, c2, section] of photos) {
    const blob = await makeImage(title, sub, c1, c2);
    const id = uuid();
    const path = `${sampleCustomer.id}/${delivered.id}/photos/${id}.jpg`;
    await putFile(`story-media/${path}`, blob);
    d.media.push({ id, order_id: delivered.id, user_id: sampleCustomer.id, kind: "photo", section, path, thumb_path: null, caption: `${title} – ${sub}`, mime: "image/jpeg", size_bytes: blob.size, duration_sec: null, transcript: null, created_at: now() });
  }
  delivered.story.gallery.favourites = [d.media[0].id, d.media[5].id];
  try {
    const song = await makeSong();
    delivered.song_audio_path = `${delivered.id}/song-demo.wav`;
    await putFile(`songs/${delivered.song_audio_path}`, song);
  } catch {
    /* audio not supported – the page still works */
  }
  d.reviews.push({ id: uuid(), order_id: delivered.id, user_id: sampleCustomer.id, rating: 5, comment: "Amma cried happy tears. The whole family sang the chorus at her birthday!", display_name: "Priya", show_on_home: true, created_at: now() });
  return d;
}

function baseOrder(d: DB, userId: string, extra: Row): Row {
  return sync({
    id: uuid(),
    order_no: d.nextOrderNo++,
    user_id: userId,
    status: "draft",
    story: {},
    package: null,
    express: false,
    country: null,
    consent: false,
    referral_code_used: null,
    price_snapshot: null,
    amount_subtotal: null,
    discount_amount: 0,
    credit_applied: 0,
    amount_total: null,
    payment_provider: null,
    payment_order_id: null,
    payment_id: null,
    paid_at: null,
    lyrics: null,
    lyrics_status: "idle",
    lyrics_error: null,
    lyrics_generated_at: null,
    change_request: null,
    change_used: false,
    approved_at: null,
    song_audio_path: null,
    song_video_path: null,
    delivered_at: null,
    share_token: token(),
    story_deleted_at: null,
    admin_notes: null,
    created_at: now(),
    ...extra,
  });
}

function sync(o: Row): Row {
  const b = (o.story && o.story.basics) || {};
  o.person_name = (b.name || "").trim() || null;
  o.relation = (b.relation || "").trim() || null;
  o.occasion = b.occasion || null;
  o.occasion_date = b.occasionDate || null;
  o.song_language = (b.languageOther || b.language || "").trim() || null;
  o.music_style = b.style || null;
  o.currency = o.country === "IN" ? "INR" : "USD";
  o.referral_code_used = o.referral_code_used ? String(o.referral_code_used).trim().toUpperCase() || null : null;
  o.updated_at = now();
  return o;
}

function setStatus(o: Row, status: string) {
  if (o.status === status) return;
  o.status = status;
  db!.order_events.push({ id: db!.order_events.length + 1, order_id: o.id, status, created_at: now() });
}

let ready: Promise<void> | null = null;
function init(): Promise<void> {
  ready ??= (async () => {
    db = load();
    if (!db) {
      db = await seed();
      save();
    }
  })();
  return ready;
}

// ---------------------------------------------------------------- demo "AI" lyrics
function demoLyrics(o: Row, version: number, instructions?: string) {
  const s = o.story || {};
  const b = s.basics || {};
  const name = b.nickname || b.name || "you";
  const place = s.life?.birthplace || "a little town";
  const child = (s.life?.childhood || "you chased the sun all day").replace(/\.$/, "");
  const q = s.qualities?.[0];
  const person = s.people?.[0];
  const food = s.memories?.food;
  const moment = s.life?.moments?.[0];
  const lines = {
    v1: [`Born in ${place}, with a heart so wide,`, `${child.charAt(0).toUpperCase() + child.slice(1)},`, `${moment ? `${moment.year ? moment.year + ", " : ""}${moment.text.toLowerCase()}` : "every step you took"},`, "you made our world feel right."],
    ch: [`Oh ${name}, ${name}, you're our song,`, "the light that kept us going strong,", "in every memory, every day,", `${name}, you show the way.`],
    v2: [q ? `${q.name} in all you do – ${String(q.example || "").replace(/\.$/, "").toLowerCase() || "always there for us"},` : "Kind in all you do,", person ? `with ${person.name} beside you, side by side,` : "with family close beside you,", food ? `${food} on the table, laughter in the air,` : "laughter in the kitchen, love everywhere,", "home was anywhere you were."],
    br: ["When the hard days came, you didn't fall,", "you smiled and stood up through it all."],
  };
  const sections = [
    ["verse", "Verse 1", lines.v1],
    ["chorus", "Chorus", lines.ch],
    ["verse", "Verse 2", lines.v2],
    ["chorus", "Chorus", lines.ch],
    ["bridge", "Bridge", lines.br],
    ["chorus", "Final Chorus", lines.ch],
  ] as const;
  const text = sections.map(([, label, l]) => `[${label}]\n${l.join("\n")}`).join("\n\n");
  const language = b.languageOther || b.language || "English";
  return {
    title: `${name}, Our Song`,
    title_romanised: `${name}, Our Song`,
    language,
    script_name: "Latin",
    native_text: text,
    romanised_text: text,
    sections: sections.map(([kind, label, l]) => ({ kind, label, native: l.join("\n"), romanised: l.join("\n"), photo_ids: [] })),
    style_prompt: `${b.style === "custom" ? b.styleCustom : b.style || "melody"} song, ${b.mood || "emotional"} mood, ${b.mood === "happy" || b.mood === "funny" ? 110 : 80} BPM, acoustic guitar, soft strings and light percussion, ${b.singer === "male" ? "male" : b.singer === "duet" ? "male and female duet" : "female"} vocal, ${language} lyrics`,
    pronunciation_note: b.pronunciation ? `${b.name}: ${b.pronunciation}` : "",
    details_used: [place, child, q?.name, person?.name, food].filter(Boolean),
    notes_for_admin: `DEMO: sample lyrics in English. The live app's AI writes them in ${language}, in its own script, plus English letters.${instructions ? ` Your notes: “${instructions}”` : ""}${o.change_request ? ` Customer change request: “${o.change_request}”` : ""}`,
    model: "demo",
    version,
    generated_at: now(),
  };
}

function writeLyricsLater(o: Row, instructions?: string, ms = 2500) {
  o.lyrics_status = "generating";
  save();
  setTimeout(() => {
    o.lyrics = demoLyrics(o, (o.lyrics?.version ?? 0) + 1, instructions);
    o.lyrics_status = "ready";
    o.lyrics_generated_at = now();
    if (o.status === "paid" || o.status === "awaiting_approval") setStatus(o, "lyrics_ready");
    save();
  }, ms);
}

// ---------------------------------------------------------------- HTTP helpers
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
const err = (message: string, status = 400, code = "DEMO") => json({ message, error: message, code, msg: message }, status);

function userFromHeaders(h: Headers) {
  const t = (h.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t.startsWith("demo.")) return null;
  return db!.users.find((u) => u.id === t.slice(5)) ?? null;
}
const isAdmin = (uid?: string | null) => !!uid && db!.profiles.some((p) => p.id === uid && p.role === "admin");

function session(u: { id: string; email: string; full_name: string | null }) {
  return {
    access_token: `demo.${u.id}`,
    token_type: "bearer",
    expires_in: 60 * 60 * 24 * 30,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    refresh_token: `demo-refresh.${u.id}`,
    user: authUser(u),
  };
}
const authUser = (u: { id: string; email: string; full_name: string | null }) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  email_confirmed_at: now(),
  app_metadata: { provider: "email" },
  user_metadata: { full_name: u.full_name },
  identities: [],
  created_at: now(),
});

async function bodyOf(init?: RequestInit): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const b = init?.body;
  if (!b) return null;
  if (typeof b === "string") {
    try {
      return JSON.parse(b);
    } catch {
      return b;
    }
  }
  return b;
}

// ---------------------------------------------------------------- PostgREST-like tables
function filter(rows: Row[], params: URLSearchParams): Row[] {
  let out = rows;
  params.forEach((raw, key) => {
    if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(key)) return;
    const [op, ...rest] = raw.split(".");
    const val = rest.join(".");
    out = out.filter((r) => {
      const v = r[key];
      switch (op) {
        case "eq":
          return String(v) === val;
        case "neq":
          return String(v) !== val;
        case "gte":
          return v != null && String(v) >= val;
        case "lte":
          return v != null && String(v) <= val;
        case "lt":
          return v != null && String(v) < val;
        case "gt":
          return v != null && String(v) > val;
        case "in":
          return val.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/"/g, "")).includes(String(v));
        case "is":
          return val === "null" ? v == null : String(v) === val;
        case "not":
          return rest[0] === "is" && rest[1] === "null" ? v != null : true;
        case "ilike":
          return String(v ?? "").toLowerCase().includes(decodeURIComponent(val).replace(/[%*]/g, "").toLowerCase());
        default:
          return true;
      }
    });
  });
  const order = params.get("order");
  if (order) {
    for (const part of order.split(",").reverse()) {
      const [col, dir] = part.split(".");
      out = [...out].sort((a, b) => {
        const x = a[col] ?? "";
        const y = b[col] ?? "";
        const c = typeof x === "boolean" || typeof y === "boolean" ? Number(x) - Number(y) : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
        return dir === "desc" ? -c : c;
      });
    }
  }
  const offset = Number(params.get("offset") || 0);
  const limit = params.get("limit") ? Number(params.get("limit")) : undefined;
  return out.slice(offset, limit !== undefined ? offset + limit : undefined);
}

function visible(table: string, uid: string | null): Row[] {
  const rows = (db as unknown as Record<string, Row[]>)[table];
  if (isAdmin(uid)) return rows;
  if (table === "reviews") return rows.filter((r) => r.show_on_home || r.user_id === uid);
  if (!uid) return [];
  if (table === "profiles") return rows.filter((r) => r.id === uid);
  if (table === "order_events") return rows.filter((e) => db!.orders.some((o) => o.id === e.order_id && o.user_id === uid));
  return rows.filter((r) => r.user_id === uid);
}

function decorate(table: string, row: Row, select: string): Row {
  if (table === "orders" && select.includes("profiles(")) {
    const p = db!.profiles.find((x) => x.id === row.user_id);
    return { ...row, profiles: p ? { email: p.email, full_name: p.full_name } : null };
  }
  return row;
}

const CUSTOMER_ORDER_FIELDS = ["story", "package", "express", "country", "consent", "referral_code_used"];

async function rest(method: string, table: string, url: URL, headers: Headers, init?: RequestInit): Promise<Response> {
  const uid = userFromHeaders(headers)?.id ?? null;
  const admin = isAdmin(uid);
  const single = (headers.get("Accept") || "").includes("vnd.pgrst.object");
  const wantRows = (headers.get("Prefer") || "").includes("return=representation");
  const select = url.searchParams.get("select") || "*";
  const all = (db as unknown as Record<string, Row[]>)[table];
  if (!all) return err(`Unknown table ${table}`, 404);

  if (method === "GET" || method === "HEAD") {
    const rows = filter(visible(table, uid), url.searchParams).map((r) => decorate(table, r, select));
    if (single) return rows.length === 1 ? json(rows[0]) : json({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `${rows.length} rows`, hint: null }, 406);
    return json(rows, 200, { "Content-Range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` });
  }

  const body = await bodyOf(init);
  if (method === "POST") {
    if (!uid) return err("Not signed in", 401);
    const list: Row[] = Array.isArray(body) ? body : [body];
    const created: Row[] = [];
    for (const input of list) {
      if (table === "orders") {
        const picked = Object.fromEntries(Object.entries(input).filter(([k]) => CUSTOMER_ORDER_FIELDS.includes(k) || k === "id"));
        created.push(baseOrder(db!, uid, picked));
      } else if (table === "media") {
        const order = db!.orders.find((o) => o.id === input.order_id && (o.user_id === uid || admin));
        if (!order || !["draft", "new"].includes(order.status)) return err("This order can no longer be changed (row-level security)", 403);
        const same = db!.media.filter((m) => m.order_id === order.id && m.kind === input.kind);
        if (input.kind === "photo" && same.length >= 60) return err("PHOTO_LIMIT: You can add up to 60 photos in total.");
        if (input.kind === "photo" && input.section !== "gallery" && same.filter((m) => m.section === input.section).length >= 5)
          return err("SECTION_PHOTO_LIMIT: You can add up to 5 photos here.");
        if (input.kind === "video" && same.length >= 5) return err("VIDEO_LIMIT: You can add up to 5 video clips.");
        created.push({ id: uuid(), caption: null, transcript: null, thumb_path: null, duration_sec: null, created_at: now(), ...input, user_id: uid });
      } else if (table === "reviews") {
        created.push({ id: uuid(), created_at: now(), ...input, user_id: uid, show_on_home: false });
      } else {
        created.push({ id: uuid(), created_at: now(), ...input });
      }
    }
    all.push(...created);
    save();
    return json(single ? created[0] : created, 201);
  }

  if (method === "PATCH") {
    const rows = filter(visible(table, uid), url.searchParams);
    for (const r of rows) {
      if (table === "orders" && !admin) {
        if (!["draft", "new"].includes(r.status)) continue;
        for (const k of CUSTOMER_ORDER_FIELDS) if (k in body) r[k] = body[k];
      } else if (table === "media" && !admin) {
        if ("caption" in body) r.caption = body.caption;
      } else if (table === "reviews" && !admin) {
        Object.assign(r, { ...body, show_on_home: r.show_on_home });
      } else {
        const prev = r.status;
        Object.assign(r, body);
        if (table === "orders" && body.status && body.status !== prev) {
          r.status = prev;
          setStatus(r, body.status);
        }
      }
      if (table === "orders") sync(r);
    }
    save();
    return wantRows ? json(single ? rows[0] : rows) : json(null, 204);
  }

  if (method === "DELETE") {
    const rows = filter(visible(table, uid), url.searchParams).filter((r) => admin || table !== "orders" || r.status === "draft");
    (db as unknown as Record<string, Row[]>)[table] = all.filter((r) => !rows.includes(r));
    save();
    return json(null, 204);
  }
  return err("Method not allowed", 405);
}

// ---------------------------------------------------------------- RPC
async function rpc(fn: string, headers: Headers, init?: RequestInit): Promise<Response> {
  const uid = userFromHeaders(headers)?.id ?? null;
  const body = (await bodyOf(init)) || {};
  const ist = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const today = ist(now());
  switch (fn) {
    case "my_credit_balance": {
      const sums: Record<string, number> = {};
      db!.credits.filter((c) => c.user_id === uid).forEach((c) => (sums[c.currency] = (sums[c.currency] || 0) + c.amount));
      return json(Object.entries(sums).filter(([, v]) => v > 0).map(([currency, balance]) => ({ currency, balance })));
    }
    case "check_referral_code":
      return json(db!.profiles.some((p) => p.referral_code === String(body.code || "").trim().toUpperCase() && p.id !== uid));
    case "admin_stats": {
      if (!isAdmin(uid)) return err("Only admin can see stats", 403);
      const paid = db!.orders.filter((o) => o.paid_at && o.status !== "cancelled");
      const month = paid.filter((o) => ist(o.paid_at).slice(0, 7) === today.slice(0, 7));
      const pending = db!.orders.filter((o) => ["paid", "lyrics_ready", "awaiting_approval", "making_song"].includes(o.status));
      const langs: Record<string, number> = {};
      paid.forEach((o) => o.song_language && (langs[o.song_language] = (langs[o.song_language] || 0) + 1));
      const byStatus: Record<string, number> = {};
      db!.orders.filter((o) => o.status !== "draft").forEach((o) => (byStatus[o.status] = (byStatus[o.status] || 0) + 1));
      const revenue: Record<string, number> = {};
      month.forEach((o) => (revenue[o.currency] = (revenue[o.currency] || 0) + (o.amount_total || 0)));
      return json({
        orders_today: paid.filter((o) => ist(o.paid_at) === today).length,
        orders_month: month.length,
        revenue_month: revenue,
        pending: pending.length,
        express_pending: pending.filter((o) => o.express).length,
        awaiting_payment: db!.orders.filter((o) => o.status === "new").length,
        by_status: byStatus,
        top_languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([language, count]) => ({ language, count })),
      });
    }
    case "admin_filter_options": {
      const real = db!.orders.filter((o) => o.status !== "draft");
      return json({
        languages: [...new Set(real.map((o) => o.song_language).filter(Boolean))],
        countries: [...new Set(real.map((o) => o.country).filter(Boolean))],
      });
    }
  }
  return err(`Unknown function ${fn}`, 404);
}

// ---------------------------------------------------------------- Storage
async function storage(method: string, path: string, init?: RequestInit): Promise<Response> {
  const p = decodeURIComponent(path);
  if (method === "POST" && p.startsWith("/object/sign/")) {
    const body = (await bodyOf(init)) || {};
    const rest = p.slice("/object/sign/".length);
    if (Array.isArray(body.paths)) {
      const out = [];
      for (const fp of body.paths as string[]) {
        await blobUrl(rest, fp);
        out.push({ path: fp, error: null, signedURL: `/object/sign/${rest}/${fp}?token=demo` });
      }
      return json(out);
    }
    const [bucket, ...parts] = rest.split("/");
    await blobUrl(bucket, parts.join("/"));
    return json({ signedURL: `/object/sign/${rest}?token=demo` });
  }
  if (method === "POST" && p.startsWith("/object/")) {
    const key = p.slice("/object/".length);
    let blob: Blob | null = null;
    const b = init?.body;
    if (b instanceof FormData) {
      b.forEach((v) => {
        if (v instanceof Blob) blob = v;
      });
    } else if (b instanceof Blob) blob = b;
    if (!blob) return err("No file", 400);
    await putFile(key, blob);
    return json({ Key: key, Id: uuid() });
  }
  if (method === "DELETE" && p.startsWith("/object/")) {
    const bucket = p.slice("/object/".length);
    const body = (await bodyOf(init)) || {};
    for (const prefix of (body.prefixes as string[]) || []) await delFile(`${bucket}/${prefix}`);
    return json([]);
  }
  return err("Not found", 404);
}

// ---------------------------------------------------------------- Server functions
function priceOrder(o: Row, useCredit: boolean, uid: string) {
  const currency: Currency = o.country === "IN" ? "INR" : "USD";
  const pkg = o.package as PackageId;
  const subtotal = PRICES[currency][pkg] + (o.express ? PRICES[currency].express : 0);
  let discount = 0;
  let referral: string | null = null;
  const firstOrder = !db!.orders.some((x) => x.user_id === uid && x.paid_at);
  if (o.referral_code_used && firstOrder && db!.profiles.some((p) => p.referral_code === o.referral_code_used && p.id !== uid)) {
    const raw = subtotal * 0.1;
    discount = currency === "INR" ? Math.round(raw / 100) * 100 : Math.round(raw);
    referral = o.referral_code_used;
  }
  let credit = 0;
  if (useCredit) {
    const bal = db!.credits.filter((c) => c.user_id === uid && c.currency === currency).reduce((s, c) => s + c.amount, 0);
    credit = Math.max(0, Math.min(bal, subtotal - discount));
  }
  return { currency, subtotal, discount, credit, total: subtotal - discount - credit, referral };
}

async function shareData(o: Row) {
  const photos: { url: string; caption: string | null }[] = [];
  if (!o.story_deleted_at) {
    const rank = new Map<string, number>();
    const push = (id: string) => !rank.has(id) && rank.set(id, rank.size);
    (o.story?.gallery?.favourites ?? []).forEach(push);
    (o.story?.gallery?.order ?? []).forEach(push);
    const skip = new Set((o.story?.struggles ?? []).filter((s: Row) => s.mention === "skip").map((s: Row) => `struggle:${s.id}`));
    const list = db!.media
      .filter((m) => m.order_id === o.id && m.kind === "photo" && !skip.has(m.section))
      .sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999) || a.created_at.localeCompare(b.created_at))
      .slice(0, 40);
    for (const m of list) {
      const u = await blobUrl("story-media", m.path);
      if (u) photos.push({ url: u, caption: m.caption });
    }
  }
  const audio = o.song_audio_path ? await blobUrl("songs", o.song_audio_path) : null;
  const video = o.song_video_path ? await blobUrl("songs", o.song_video_path) : null;
  return {
    person_name: o.person_name,
    package: o.package,
    occasion: o.occasion === "other" ? o.story?.basics?.occasionOther ?? null : o.occasion,
    language: o.song_language,
    title: o.lyrics?.title ?? null,
    title_romanised: o.lyrics?.title_romanised ?? null,
    native_text: o.lyrics?.native_text ?? "",
    romanised_text: o.lyrics?.romanised_text ?? "",
    audio_url: audio,
    video_url: video,
    audio_download_url: audio,
    video_download_url: video,
    photos,
    delivered_at: o.delivered_at,
  };
}

async function deleteStory(o: Row) {
  for (const m of db!.media.filter((x) => x.order_id === o.id)) {
    await delFile(`story-media/${m.path}`);
    if (m.thumb_path) await delFile(`story-media/${m.thumb_path}`);
  }
  db!.media = db!.media.filter((x) => x.order_id !== o.id);
  if (o.status === "draft") {
    db!.orders = db!.orders.filter((x) => x.id !== o.id);
  } else {
    o.story = { basics: o.story?.basics ?? {} };
    o.story_deleted_at = now();
  }
  save();
}

async function fn(name: string, headers: Headers, init?: RequestInit): Promise<Response> {
  const uid = userFromHeaders(headers)?.id ?? null;
  const body = (await bodyOf(init)) || {};
  const order = body.order_id ? db!.orders.find((o) => o.id === body.order_id) : null;
  const own = order && (order.user_id === uid || isAdmin(uid));

  switch (name) {
    case "share": {
      const o = db!.orders.find((x) => x.share_token === body.token && x.status === "delivered");
      return o ? json(await shareData(o)) : json({ error: "Song not found." }, 404);
    }
    case "transcribe-voice":
      return json({ skipped: true });
    case "create-payment": {
      if (!uid || !own || !order) return json({ error: "Order not found." }, 404);
      if (!["draft", "new"].includes(order.status)) return json({ error: "This order is already paid." }, 400);
      if (!order.package) return json({ error: "Please choose a package." }, 400);
      if (!order.consent) return json({ error: "Please tick the permission box." }, 400);
      const p = priceOrder(order, !!body.use_credit, uid);
      Object.assign(order, {
        price_snapshot: { package: order.package, express: order.express, currency: p.currency, subtotal: p.subtotal, discount: p.discount, credit: p.credit, total: p.total },
        amount_subtotal: p.subtotal,
        discount_amount: p.discount,
        credit_applied: p.credit,
        amount_total: p.total,
        referral_code_used: p.referral,
        payment_provider: p.currency === "INR" ? "razorpay" : "stripe",
        payment_id: "demo_" + token(6),
        paid_at: now(),
      });
      setStatus(order, "new");
      setStatus(order, "paid");
      if (p.credit) db!.credits.push({ id: db!.credits.length + 1, user_id: uid, amount: -p.credit, currency: p.currency, reason: `Used on order #${order.order_no}`, order_id: order.id, created_at: now() });
      if (p.referral) {
        const ref = db!.profiles.find((x) => x.referral_code === p.referral);
        const raw = (p.subtotal - p.discount) * 0.1;
        if (ref) db!.credits.push({ id: db!.credits.length + 1, user_id: ref.id, amount: p.currency === "INR" ? Math.round(raw / 100) * 100 : Math.round(raw), currency: p.currency, reason: `Referral reward (#${order.order_no})`, order_id: order.id, created_at: now() });
      }
      writeLyricsLater(order, undefined, 3000);
      save();
      return json({ provider: "credit", paid: true });
    }
    case "order-action": {
      if (!own || !order) return json({ error: "Order not found." }, 404);
      if (body.action === "approve_lyrics") {
        if (order.status !== "awaiting_approval") return json({ error: "These lyrics are not waiting for approval." }, 400);
        order.approved_at = now();
        setStatus(order, "making_song");
      } else if (body.action === "request_change") {
        if (order.change_used) return json({ error: "You have already used your free change." }, 400);
        order.change_request = String(body.note || "").slice(0, 2000);
        order.change_used = true;
        setStatus(order, "lyrics_ready");
      } else if (body.action === "delete_story") {
        await deleteStory(order);
      }
      save();
      return json({ ok: true });
    }
    case "admin-action": {
      if (!isAdmin(uid) || !order) return json({ error: "Admin only." }, 403);
      if (body.action === "send_for_approval") {
        if (!order.lyrics?.native_text) return json({ error: "Write or generate the lyrics first." }, 400);
        setStatus(order, "awaiting_approval");
      } else if (body.action === "deliver") {
        if (!order.song_audio_path && !order.song_video_path) return json({ error: "Upload the final MP3 or MP4 first." }, 400);
        order.delivered_at = now();
        setStatus(order, "delivered");
      } else if (body.action === "set_status") {
        setStatus(order, body.status);
      }
      save();
      return json({ ok: true });
    }
    case "generate-lyrics": {
      if (!isAdmin(uid) || !order) return json({ error: "Admin only." }, 403);
      writeLyricsLater(order, body.instructions);
      return json({ ok: true, lyrics_status: "generating" });
    }
    case "verify-razorpay":
      return json({ ok: true });
  }
  return json({ error: `Unknown function ${name}` }, 404);
}

// ---------------------------------------------------------------- Auth
async function auth(_method: string, url: URL, headers: Headers, init?: RequestInit): Promise<Response> {
  const p = url.pathname.replace("/auth/v1", "");
  const body = (await bodyOf(init)) || {};
  if (p === "/token") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "refresh_token") {
      const id = String(body.refresh_token || "").replace("demo-refresh.", "");
      const u = db!.users.find((x) => x.id === id);
      return u ? json(session(u)) : json({ error: "invalid_grant", error_description: "Invalid Refresh Token", msg: "Invalid Refresh Token" }, 400);
    }
    const email = String(body.email || "").trim().toLowerCase();
    let u = db!.users.find((x) => x.email === email);
    if (!u) {
      // Demo: any email signs straight in.
      u = { id: uuid(), email, full_name: null };
      db!.users.push(u);
      db!.profiles.push({ id: u.id, email, full_name: null, role: "customer", referral_code: refCode(), country: null, created_at: now() });
      save();
    }
    return json(session(u));
  }
  if (p === "/signup") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email.includes("@")) return json({ msg: "Please enter a valid email.", error_code: "validation_failed" }, 400);
    let u = db!.users.find((x) => x.email === email);
    if (!u) {
      u = { id: uuid(), email, full_name: body.data?.full_name || null };
      db!.users.push(u);
      db!.profiles.push({ id: u.id, email, full_name: u.full_name, role: "customer", referral_code: refCode(), country: null, created_at: now() });
      save();
    }
    return json(session(u));
  }
  if (p === "/user") {
    const u = userFromHeaders(headers);
    if (!u) return json({ msg: "Not signed in" }, 401);
    return json(authUser(u));
  }
  if (p === "/logout") return json(null, 204);
  if (p === "/recover" || p === "/resend" || p === "/otp") return json({});
  return json({ msg: "Not available in demo mode" }, 400);
}

// ---------------------------------------------------------------- entry point
export async function handle(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  await init_();
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  const path = url.pathname;
  await new Promise((r) => setTimeout(r, 120)); // feel like a real network
  try {
    if (path.startsWith("/auth/v1")) return await auth(method, url, headers, init);
    if (path.startsWith("/rest/v1/rpc/")) return await rpc(path.slice("/rest/v1/rpc/".length), headers, init);
    if (path.startsWith("/rest/v1/")) return await rest(method, path.slice("/rest/v1/".length), url, headers, init);
    if (path.startsWith("/storage/v1")) return await storage(method, path.slice("/storage/v1".length), init);
    if (path.startsWith("/functions/v1/")) return await fn(path.slice("/functions/v1/".length), headers, init);
  } catch (e) {
    console.error("[demo backend]", e);
    return err(String(e), 500);
  }
  return err("Not found", 404);
}
const init_ = init;

/** Wipes the demo data on this device and starts fresh. */
export async function resetDemo() {
  try {
    localStorage.removeItem(DB_KEY);
    Object.keys(localStorage)
      .filter((k) => k.startsWith("st-draft-") || k.startsWith("sb-"))
      .forEach((k) => localStorage.removeItem(k));
    indexedDB.deleteDatabase("st-demo-files");
  } catch {
    /* ignore */
  }
}
