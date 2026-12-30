import { dhakaDay, type Db } from "./db.ts";

/**
 * Finds the textbook lesson behind a question, using porashona.bd's public read-only MCP server.
 * Matching happens here against a saved list of section titles, so the question itself is never
 * sent there: porashona.bd only sees which lesson was opened, from this server's address.
 *
 * Nothing is downloaded until a question needs it. Titles and lessons are then saved for the school
 * year, because the books change: a new year starts afresh, and the old copies stay in the database.
 */

export interface Lesson { title: string; text: string }
interface Section { chapter: string; part: string; chapterTitle: string; title: string; book: string }

/** Our subject ids to porashona.bd book codes. The first book wins a tie. */
const BOOKS: Record<string, string[]> = {
  bangla: ["bangla-literature", "bangla-grammar", "bangla-supplementary"],
  english: ["english-grammar", "english"],
  math: ["math", "math-en"],
  higher_math: ["higher-math", "higher-math-en"],
  ict: ["ict", "ict-en"],
  science: ["science", "science-en"],
  physics: ["physics", "physics-en", "physics-1", "physics-2"],
  chemistry: ["chemistry", "chemistry-en", "chemistry-1", "chemistry-2"],
  biology: ["biology", "biology-en"],
  bd_studies: ["bgs", "bgs-en"],
  agriculture: ["agriculture", "agriculture-en"],
  home_sci: ["home-science"],
  history: ["history"],
  geography: ["geography"],
  economics: ["economics"],
  accounting: ["accounting"],
  business: ["business-entrepreneurship"],
  finance: ["finance-banking"],
  civics: ["civics"],
};

/** Classes 9 and 10 share their books, and so do 11 and 12. */
const bookClass = (classNum: number) => classNum === 10 ? 9 : classNum === 12 ? 11 : classNum;

// ── Matching ─────────────────────────────────────────────────────────────────

const words = (s: string) => new Set(s.split(/\s+/).filter(Boolean).map(fold));
const SUFFIXES = ["গুলোর", "গুলো", "গুলি", "সমূহ", "দের", "টির", "টার", "য়ের", "টা", "টি", "কে", "তে", "ের", "র", "ে"].map(foldLetters);

/** Merges letters that students often mix up. */
function foldLetters(s: string): string {
  return s.normalize("NFC").toLowerCase()
    .replace(/[\u200c\u200d'’`]/g, "")
    .replace(/ী/g, "ি").replace(/ূ/g, "ু").replace(/ণ/g, "ন").replace(/[শষ]/g, "স")
    .replace(/য\u09bc|য়/g, "য়").replace(/ড\u09bc|ড়|ঢ\u09bc|ঢ়/g, "র").replace(/ৎ/g, "ত").replace(/ঙ্গ|ঙ/g, "ং");
}

/** Common spellings that differ from the textbook's. */
const ALIASES: [RegExp, string][] = [[/^ওহম/, "ওম"]];

function fold(word: string): string {
  let w = foldLetters(word);
  for (const [from, to] of ALIASES) w = w.replace(from, to);
  for (const s of SUFFIXES) if (w.endsWith(s) && w.length - s.length >= 3) { w = w.slice(0, -s.length); break; }
  if (/^[a-z]+$/.test(w) && w.length > 4) w = w.replace(/(ies|es|s)$/, "");
  return w;
}

/** Words that say what the student wants, not what it is about. */
const STOP = words(`কী কি কে কাকে বলে বলো বলুন বুঝিয়ে বোঝাও বুঝাও বুঝি বুঝতে পারছি না দাও দিন দেও করো করুন করে কর করতে
  করব হয় হলো হল হবে আছে এবং ও বা এর এই সেই একটা একটি একটু কিছু আমি আমাকে আমার তুমি তোমার আপনি সহজ সহজে ভাষায় ভাবে
  কেন কীভাবে কিভাবে কখন কোথায় কোন কত উদাহরণ উদাহরণসহ সহ দিয়ে থেকে জন্য মধ্যে সম্পর্কে নিয়ে বিষয়ে ব্যাখ্যা বর্ণনা আলোচনা
  সংজ্ঞা লেখো লিখো লিখ লেখ বের নির্ণয় সমাধান প্রশ্ন উত্তর অধ্যায় পাঠ বই আরও আরো আবার ঠিক ভালো স্যার প্লিজ মানে অর্থ যে যা
  আরেকটা আরেকটি আরেকবার অন্য আগের আগেরটা পরের এটা ওটা এখন এবার বুঝলাম বুঝিনি বুঝেছি হ্যাঁ জি ওকে ধন্যবাদ শুরু শেষ বড় ছোট করে
  yes ok okay thanks thank more again another next understand not
  তা তার তাহলে আর তো টা গুরুত্বপূর্ণ পার্থক্য ভূমিকা অনুশীলন সারসংক্ষেপ নজরে এক সূত্র
  what is are the a an of in on to and or how why when where who which do does did explain define describe tell me about give
  example examples with please can you i my for from between difference write solve find this that it be introduction summary`);

/** "বল" is both "force" and "say". After these words, or closing a longer request, it means "say". */
const SAY = new RegExp("(বুঝিয়ে|করে|একটু|সহজে|ভাবে|ভাষায়|আমাকে|নিয়ে|সম্পর্কে)\\s+বল(?=[\\s?।.!]|$)".normalize("NFC"), "gu");

const tokens = (s: string): string[] =>
  [...new Set(s.normalize("NFC").replace(SAY, "$1").split(/[^\p{L}\p{M}\p{N}\u200c\u200d'’]+/u).filter((w) => /\p{L}/u.test(w)).map(fold))]
    .filter((w) => w.length > 1 && !STOP.has(w));

const similar = (a: string, b: string): number => {
  if (a === b) return 1;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short) ? 0.8 : 0;
};

export interface Index { sections: Section[]; own: string[][]; chapter: string[][]; rarity: Map<string, number> }

export function buildIndex(sections: Section[]): Index {
  const own = sections.map((s) => tokens(s.title));
  const chapter = sections.map((s) => tokens(s.chapterTitle));
  const seen = new Map<string, number>();
  sections.forEach((_, i) => { for (const w of new Set([...own[i], ...chapter[i]])) seen.set(w, (seen.get(w) ?? 0) + 1); });
  const rarity = new Map([...seen].map(([w, n]) => [w, Math.log(1 + sections.length / n)]));
  return { sections, own, chapter, rarity };
}

const MIN_COVERAGE = 0.52;

/** The best matching section, or null when nothing matches well enough to rely on. */
export function matchSection(index: Index, question: string): Section | null {
  const asked = tokens(question).slice(0, 40);
  if (!asked.length) return null;
  const unknown = Math.log(1 + index.sections.length);
  const weights = asked.map((q) => {
    let best = 0;
    for (const [w, r] of index.rarity) if (similar(q, w)) best = Math.max(best, r);
    return best || unknown * 0.5; // words that no title contains count against a match, but less
  });
  const total = weights.reduce((a, b) => a + b, 0);

  // "What is force?" names a whole chapter: open it at its first real section,
  // unless a section has exactly that title
  const names = (title: string[]) => title.length > 0
    && asked.every((q) => title.some((w) => similar(q, w))) && title.every((w) => asked.some((q) => similar(q, w)));
  if (!index.own.some(names)) {
    const first = index.sections.findIndex((s, i) => s.part !== "intro" && names(index.chapter[i]));
    if (first >= 0) return index.sections[first];
  }

  let winner: Section | null = null, top = 0;
  index.sections.forEach((section, i) => {
    let matched = 0, inTitle = 0;
    asked.forEach((q, k) => {
      const t = Math.max(0, ...index.own[i].map((w) => similar(q, w)));
      const c = Math.max(0, ...index.chapter[i].map((w) => similar(q, w)));
      matched += weights[k] * Math.max(t, c * 0.75);
      if (t) inTitle++;
    });
    const coverage = matched / total;
    if (coverage < MIN_COVERAGE) return;
    const focus = index.own[i].length ? inTitle / index.own[i].length : 0;
    const score = coverage + focus * 0.25;
    if (score > top + 1e-9) { top = score; winner = section; }
  });
  return winner;
}

// ── porashona.bd ─────────────────────────────────────────────────────────────

const REFRESH = 30 * 86_400_000; // corrections made during the year
const RETRY = 600_000;
const PACE_MS = 1000; // half their limit of 120 requests a minute, leaving room for reading lessons
const MAX_TEXT = 6000;
const PATIENCE_MS = 2500; // an answer never waits longer than this for the textbook
const SITE = "https://porashona.bd/";

class Busy extends Error {}

export function parseChapters(text: string, books: string[]): { key: string; title: string }[] {
  return [...text.matchAll(/^- (.+?) — `(class-\d+\/([^/`]+)\/[^`]+)`$/gm)]
    .filter((m) => books.includes(m[3])).map((m) => ({ title: m[1], key: m[2] }));
}

export function parseOutline(text: string, chapter: { key: string; title: string }): Section[] {
  const book = text.match(/^.+ › (.+)$/m)?.[1] ?? "";
  return [...text.matchAll(/^[০-৯\d]+\. (.+) — `([\w-]+)` — (https:\/\/\S+)$/gm)]
    .filter((m) => m[2] !== "mcq" && m[3].startsWith(SITE))
    .map((m) => ({ chapter: chapter.key, part: m[2], chapterTitle: chapter.title, title: m[1], book }));
}

export function parseLesson(text: string): string {
  return text.replace(/^[\s\S]*?\n--- .+ ---\n/, "").replace(/\n\(অ্যানিমেশন, [^\n]*\)\s*$/, "").trim().slice(0, MAX_TEXT);
}

const titleOf = (s: Section) => `${s.book} › ${s.chapterTitle} › ${s.title}`;

export function createLessons(deps: { db: Db; url: string; fetch: typeof fetch; now: () => number; pause?: (ms: number) => Promise<void> }) {
  const { db, url, now } = deps;
  const indexes = new Map<string, { index: Index; at: number }>();
  const building = new Map<string, Promise<Index | null>>();
  const failedAt = new Map<string, number>();
  let queue: Promise<unknown> = Promise.resolve();
  const pause = deps.pause ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms).unref(); }));

  async function call(name: string, args: object): Promise<string> {
    const res = await deps.fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429) throw new Busy("porashona.bd asked us to slow down");
    if (!res.ok) throw new Error(`porashona.bd returned ${res.status}`);
    const raw = await res.text();
    const json = raw.startsWith("{") ? raw : raw.split("\n").find((l) => l.startsWith("data:"))?.slice(5) ?? "{}";
    const { result } = JSON.parse(json) as { result?: { isError?: boolean; content?: { text?: string }[] } };
    if (!result || result.isError) throw new Error(`porashona.bd ${name} failed`);
    return (result.content ?? []).map((c) => c.text ?? "").join("\n");
  }

  async function download(cls: number, books: string[]): Promise<Section[]> {
    const chapters = parseChapters(await call("list_books", { class: cls }), books);
    const sections: Section[] = [];
    for (const c of chapters) {
      await pause(PACE_MS);
      const outline = () => call("get_lesson", { chapter: c.key });
      const text = await outline().catch(async (e) => {
        if (!(e instanceof Busy)) throw e;
        await pause(60_000);
        return outline();
      });
      sections.push(...parseOutline(text, c));
    }
    const order = (s: Section) => books.indexOf(s.chapter.split("/")[1]);
    return sections.sort((a, b) => order(a) - order(b));
  }

  const year = () => dhakaDay(now()).slice(0, 4);

  /** Section titles for one subject. An old copy, even last year's, is used when the site is down. */
  async function load(cls: number, subjectId: string): Promise<Index | null> {
    const key = `${year()}/${cls}/${subjectId}`;
    const ready = indexes.get(key);
    if (ready && now() - ready.at < REFRESH) return ready.index;
    const running = building.get(key);
    if (running) return ready?.index ?? running;

    const row = db.prepare("SELECT key, data, fetched_at FROM lesson_index WHERE key LIKE ? ORDER BY key DESC LIMIT 1").get(`____/${cls}/${subjectId.replaceAll("_", "\\_")}`) as { key: string; data: string; fetched_at: number } | undefined;
    const saved = row && buildIndex(JSON.parse(row.data));
    if (row && row.key === key && now() - row.fetched_at < REFRESH) { indexes.set(key, { index: saved!, at: row.fetched_at }); return saved!; }
    if (now() - (failedAt.get(key) ?? -Infinity) < RETRY) return saved ?? null;

    // One subject at a time, so the pace holds across all of them
    const task = queue.then(() => download(cls, BOOKS[subjectId])).then((sections) => {
      db.prepare("INSERT INTO lesson_index VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at")
        .run(key, JSON.stringify(sections), now());
      const index = buildIndex(sections);
      indexes.set(key, { index, at: now() });
      return index;
    }).catch((e) => {
      console.warn(`lesson index ${key}:`, e instanceof Error ? e.message : e);
      failedAt.set(key, now());
      return saved ?? null;
    }).finally(() => building.delete(key));
    building.set(key, task);
    queue = task;
    return saved ?? task;
  }

  async function read(s: Section, cls: number): Promise<string> {
    const key = `${s.chapter}#${s.part}`, current = year();
    const download = async () => {
      const text = parseLesson(await call("get_lesson", { chapter: s.chapter, part: s.part }));
      if (text) {
        db.prepare(`INSERT INTO lesson_texts VALUES (?, ?, ?, ?, ?, ?, 1, ?) ON CONFLICT (year, key) DO UPDATE SET
          title = excluded.title, text = excluded.text, fetched_at = excluded.fetched_at`)
          .run(current, key, cls, titleOf(s), text, now(), now());
      }
      return text;
    };
    const saved = db.prepare("SELECT year, text, fetched_at FROM lesson_texts WHERE key = ? ORDER BY year DESC LIMIT 1")
      .get(key) as { year: string; text: string; fetched_at: number } | undefined;
    if (saved?.year !== current) return download().catch((e) => { if (saved) return saved.text; throw e; });
    db.prepare("UPDATE lesson_texts SET uses = uses + 1, last_used_at = ? WHERE year = ? AND key = ?").run(now(), current, key);
    if (now() - saved.fetched_at >= REFRESH && now() - (failedAt.get(key) ?? -Infinity) >= RETRY) {
      failedAt.set(key, now()); // also keeps two students from refreshing it at once
      download().catch(() => {});
    }
    return saved.text;
  }

  async function search(classNum: number, subjectId: string, questions: string[]): Promise<Lesson | null> {
    const index = await load(bookClass(classNum), subjectId);
    if (!index) return null;
    // "Give another example" has no topic of its own: fall back to the question before it
    for (const q of questions) {
      const s = matchSection(index, q);
      if (s) {
        const text = await read(s, bookClass(classNum));
        return text ? { title: titleOf(s), text } : null;
      }
      if (tokens(q).length) return null; // a new topic we have no lesson for
    }
    return null;
  }

  /** Never throws and never holds up an answer for long. */
  async function patiently<T>(classNum: number, subjectId: string, work: () => Promise<T | null>): Promise<T | null> {
    if (!url || !Object.hasOwn(BOOKS, subjectId)) return null;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<null>((r) => { timer = setTimeout(() => r(null), PATIENCE_MS); });
    const found = work().catch((e) => {
      console.warn("lesson lookup:", e instanceof Error ? e.message : e);
      return null;
    });
    try { return await Promise.race([found, timeout]); } finally { clearTimeout(timer); }
  }

  return {
    /** `questions`: newest first. */
    findLesson: (classNum: number, subjectId: string, questions: string[]) =>
      patiently(classNum, subjectId, () => search(classNum, subjectId, questions)),
    /** Chapter titles of the subject's Bangla books, as "book: chapter". */
    findChapters: (classNum: number, subjectId: string) => patiently(classNum, subjectId, async () => {
      const index = await load(bookClass(classNum), subjectId);
      const sections = index?.sections.filter((s) => !s.chapter.split("/")[1].endsWith("-en")) ?? [];
      const books = new Map<string, Set<string>>();
      for (const s of sections) books.set(s.book, (books.get(s.book) ?? new Set()).add(s.chapterTitle));
      return books.size ? [...books].map(([book, chapters]) => `${book}: ${[...chapters].join("; ")}`) : null;
    }),
  };
}
