// The story the customer tells, step by step. Saved as JSON on the order.
// KEEP IN SYNC with the Story type in supabase/functions/_shared/db.ts.

export type Mention = "proud" | "gentle" | "skip";

export interface Story {
  basics: {
    name: string;
    nickname: string;
    pronunciation: string;
    relation: string;
    occasion: string;
    occasionOther: string;
    occasionDate: string;
    language: string;
    languageOther: string;
    style: string;
    styleCustom: string;
    mood: string;
    singer: string;
    length: string;
  };
  life: {
    birthplace: string;
    childhood: string;
    family: string;
    education: string;
    career: string;
    moments: { id: string; year: string; text: string }[];
  };
  people: { id: string; name: string; relation: string; memory: string }[];
  struggles: { id: string; hardship: string; overcame: string; mention: Mention }[];
  qualities: { name: string; example: string }[];
  memories: Record<string, string>;
  message: { feelings: string[]; feelOther: string; message: string };
  gallery: { order: string[]; favourites: string[] };
}

export function emptyStory(): Story {
  return {
    basics: {
      name: "",
      nickname: "",
      pronunciation: "",
      relation: "",
      occasion: "",
      occasionOther: "",
      occasionDate: "",
      language: "",
      languageOther: "",
      style: "",
      styleCustom: "",
      mood: "",
      singer: "",
      length: "full",
    },
    life: { birthplace: "", childhood: "", family: "", education: "", career: "", moments: [] },
    people: [],
    struggles: [],
    qualities: [],
    memories: {},
    message: { feelings: [], feelOther: "", message: "" },
    gallery: { order: [], favourites: [] },
  };
}

/** Fills in any missing fields (older drafts, partial data). */
export function normaliseStory(raw: unknown): Story {
  const base = emptyStory();
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<Story>;
  return {
    basics: { ...base.basics, ...(s.basics ?? {}) },
    life: { ...base.life, ...(s.life ?? {}), moments: s.life?.moments ?? [] },
    people: s.people ?? [],
    struggles: s.struggles ?? [],
    qualities: s.qualities ?? [],
    memories: { ...(s.memories ?? {}) },
    message: { ...base.message, ...(s.message ?? {}) },
    gallery: { order: s.gallery?.order ?? [], favourites: s.gallery?.favourites ?? [] },
  };
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

export const OCCASIONS = [
  { id: "birthday", label: "Birthday", emoji: "🎂" },
  { id: "anniversary", label: "Anniversary", emoji: "💞" },
  { id: "wedding", label: "Wedding", emoji: "💍" },
  { id: "retirement", label: "Retirement", emoji: "🌅" },
  { id: "memorial", label: "Memorial", emoji: "🕊️" },
  { id: "thank-you", label: "Thank you", emoji: "🙏" },
  { id: "other", label: "Other", emoji: "✨" },
];

export const STYLES = [
  { id: "pop", label: "Pop" },
  { id: "melody", label: "Melody" },
  { id: "folk", label: "Folk" },
  { id: "dance", label: "Dance" },
  { id: "devotional", label: "Devotional" },
  { id: "rap", label: "Rap" },
  { id: "classical", label: "Classical" },
  { id: "country", label: "Country" },
  { id: "rock", label: "Rock" },
  { id: "custom", label: "Something else" },
];

export const MOODS = [
  { id: "emotional", label: "Emotional", emoji: "🥹" },
  { id: "happy", label: "Happy", emoji: "😊" },
  { id: "funny", label: "Funny", emoji: "😂" },
  { id: "inspiring", label: "Inspiring", emoji: "🌟" },
];

export const SINGERS = [
  { id: "male", label: "Male voice" },
  { id: "female", label: "Female voice" },
  { id: "duet", label: "Duet" },
];

export const LENGTHS = [
  { id: "short", label: "1 minute" },
  { id: "full", label: "Full song" },
];

export const RELATIONS = [
  "Mother",
  "Father",
  "Wife",
  "Husband",
  "Daughter",
  "Son",
  "Grandmother",
  "Grandfather",
  "Sister",
  "Brother",
  "Best friend",
  "Girlfriend",
  "Boyfriend",
  "Teacher",
  "Boss",
  "Colleague",
];

export const QUALITIES = ["Kind", "Funny", "Hardworking", "Caring", "Honest", "Brave", "Helpful", "Patient"];

export const MEMORY_FIELDS: { key: string; label: string; example: string }[] = [
  { key: "places", label: "Favourite places", example: "e.g. The temple near our old house, Marina beach at sunset" },
  { key: "trips", label: "Trips you took together", example: "e.g. Our first train journey to Ooty in 1998" },
  { key: "food", label: "Favourite food", example: "e.g. Her gongura pickle that everyone fights over" },
  { key: "sayings", label: "Things they always say", example: "e.g. “Anni manchike” – everything happens for good" },
  { key: "habits", label: "Habits", example: "e.g. Wakes up at 5 AM and waters every plant" },
  { key: "jokes", label: "Inside jokes", example: "e.g. The day he locked himself out in a towel" },
  { key: "dreams", label: "Dreams for the future", example: "e.g. To see the Himalayas, to hold a grandchild" },
];

export const FEELINGS = ["Loved", "Proud", "Happy", "Thankful", "Emotional", "Inspired", "Young again", "Remembered"];

export const STEPS = [
  { n: 1, title: "Basics", optional: false },
  { n: 2, title: "Life story", optional: true },
  { n: 3, title: "People", optional: true },
  { n: 4, title: "Struggles & victories", optional: true },
  { n: 5, title: "Good qualities", optional: true },
  { n: 6, title: "Special memories", optional: true },
  { n: 7, title: "Your message", optional: true },
  { n: 8, title: "Photo gallery", optional: true },
  { n: 9, title: "Package & payment", optional: false },
];

export function labelFor(list: { id: string; label: string }[], id: string): string {
  return list.find((x) => x.id === id)?.label ?? id;
}

/** What is still missing in Step 1 (returns list of friendly messages). */
export function missingBasics(s: Story): string[] {
  const out: string[] = [];
  if (!s.basics.name.trim()) out.push("their name");
  if (!s.basics.relation.trim()) out.push("how they are related to you");
  if (!s.basics.occasion) out.push("the occasion");
  if (!s.basics.language && !s.basics.languageOther.trim()) out.push("the song language");
  return out;
}
