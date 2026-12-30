import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { openDb } from "../src/db.ts";
import { buildIndex, matchSection, parseOutline } from "../src/lessons.ts";

const BASE = "https://porashona.bd/book/class-9/physics/section-3/bol/lesson";
const line = (n: string, title: string, slug: string) => `${n}. ${title} — \`${slug}\` — ${BASE}/${slug}`;
const OUTLINE = ["**বল** (অধ্যায় ৩)", "নবম-দশম শ্রেণি › পদার্থবিজ্ঞান", "",
  line("১", "ভূমিকা", "intro"), line("২", "৩.১: জড়তা এবং বলের ধারণা", "jorota"),
  line("৩", "৩.৬: নিউটনের দ্বিতীয় গতি সূত্র", "ditiyo"), line("৪", "৩.৮: নিউটনের তৃতীয় গতি সূত্র", "tritiyo"),
  line("৫", "৩.৯: ঘর্ষণ বল", "ghorshon"), line("৬", "নমুনা প্রশ্ন", "mcq")].join("\n");
const CHAPTER = { key: "class-9/physics/section-3/bol", title: "অধ্যায় ৩: বল" };
const LESSON = `**বল**\n\n--- ৩.৯: ঘর্ষণ বল (${BASE}/ghorshon) ---\nঘর্ষণ গতির বিরুদ্ধে কাজ করে।\n\n(অ্যানিমেশন, খেলা আর ছবিসহ পুরো পাঠ: ${BASE}/ghorshon)`;

const index = buildIndex(parseOutline(OUTLINE, CHAPTER));
const find = (q: string) => matchSection(index, q)?.part ?? null;

test("questions find their section despite filler words, endings and spelling", () => {
  assert.equal(find("নিউটনের দ্বিতীয় সূত্রটা একটু উদাহরণ দিয়ে বুঝিয়ে দাও"), "ditiyo");
  assert.equal(find("নিউটনের তৃতিয় সুত্র কী?"), "tritiyo");
  assert.equal(find("ঘর্ষন কাকে বলে"), "ghorshon");
  assert.equal(find("ঘর্ষণ বুঝিয়ে বল"), "ghorshon");
});

test("naming a chapter opens its first real section", () => assert.equal(find("বল কাকে বলে"), "jorota"));

test("unrelated messages find nothing", () => {
  for (const q of ["ধন্যবাদ স্যার", "আজকে আবহাওয়া কেমন", "hello", "২ + ৩ = ?", "ক্রিকেট খেলা কবে"]) assert.equal(find(q), null, q);
});

function setup(
  lessons: (tool: string, args: Record<string, string>) => string | Response,
  { db = openDb(":memory:"), now = Date.now, page = (_path: string): string => { throw new Error("offline"); } } = {},
) {
  const asked: { tool: string; args: Record<string, string> }[] = [];
  const prompts: string[] = [];
  const config = loadConfig({
    MASTER_KEY: randomBytes(32).toString("base64"), ADMIN_TOKEN: "x".repeat(24), PUBLIC_URL: "https://api.test", LESSONS_URL: "https://lessons.test/mcp", NCTB_URL: "https://nctb.test",
  });
  const app = createApp({
    config, db, now, pause: async () => {}, getPage: async (url) => page(new URL(url).pathname),
    fetch: (async (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      if (url !== "https://lessons.test/mcp") {
        prompts.push(body.messages[0].content);
        return Response.json({ choices: [{ message: { content: "ok" } }] });
      }
      const { name, arguments: args } = body.params;
      asked.push({ tool: name, args });
      const r = lessons(name, args);
      return r instanceof Response ? r : Response.json({ result: { content: [{ type: "text", text: r }] } });
    }) as typeof fetch,
  });
  const post = async (path: string, token: string, data: unknown) =>
    (await app.request(path, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(data) })).json();
  const chat = async (classNum: number, ...texts: string[]) => {
    await post("/admin/api/keys", "x".repeat(24), { provider: "groq", key: "k" });
    const { token } = await post("/v1/devices", "", {}) as { token: string };
    return post("/v1/chat", token, { classNum, subjectId: "physics", messages: texts.map((content, i) => ({ role: i % 2 ? "assistant" : "user", content })) }) as
      Promise<{ reply: string }>;
  };
  const admin = async (path: string, method = "GET") => {
    const r = await app.request(`/admin/api/${path}`, { method, headers: { Authorization: `Bearer ${"x".repeat(24)}` } });
    return { status: r.status, json: await r.json() as any };
  };
  return { asked, prompts, chat, admin, db };
}
const site = (tool: string, args: Record<string, string>) =>
  tool === "list_books" ? "### পদার্থবিজ্ঞান (`physics`)\n- অধ্যায় ৩: বল — `class-9/physics/section-3/bol`\n- অধ্যায় ১: সেট — `class-9/math/section-1/set`" : args.part ? LESSON : OUTLINE;

test("the lesson goes to the AI only, and the question stays here", async () => {
  const s = setup(site);
  const r = await s.chat(10, "আমার নাম রহিম, ঘর্ষণ বল কী?");
  assert.ok(!JSON.stringify(r).includes("porashona"));
  assert.ok(!s.prompts[0].includes("porashona"));
  assert.match(s.prompts[0], /<<<LESSON\nঘর্ষণ গতির বিরুদ্ধে কাজ করে।\nLESSON>>>/);
  assert.ok(!JSON.stringify(s.asked).includes("রহিম"));
  assert.deepEqual(s.asked[0].args, { class: 9 }, "class 10 uses the class 9 book");
  await s.chat(9, "ঘর্ষণ কী");
  assert.equal(s.asked.length, 3, "titles and lesson text are reused");
});

test("a follow-up without a topic keeps the lesson; a new topic does not", async () => {
  const s = setup(site);
  await s.chat(9, "ঘর্ষণ বল কী", "...", "আরেকটা উদাহরণ দাও");
  assert.match(s.prompts[0], /<<<LESSON/);
  await s.chat(9, "ঘর্ষণ বল কী", "...", "সালোকসংশ্লেষণ বোঝাও");
  assert.doesNotMatch(s.prompts[1], /<<<LESSON/);
});

test("explaining quiz mistakes again keeps the lesson of the original question", async () => {
  const s = setup(site);
  await s.chat(9, "ঘর্ষণ বল কী", "...", "কুইজে এগুলো আমার ভুল হয়েছে:\n- বরফে হাঁটা কঠিন কেন?\nএই অংশটা আবার সহজ করে, নতুন উদাহরণ দিয়ে বুঝিয়ে দাও।");
  assert.match(s.prompts[0], /<<<LESSON/);
});

test("answers still work when the lesson site is down or strange", async () => {
  for (const broken of [() => new Response("", { status: 500 }), () => new Response("", { status: 429 }), () => "nonsense", () => { throw new TypeError("network"); }]) {
    const r = await setup(broken).chat(9, "ঘর্ষণ বল কী");
    assert.equal(r.reply, "ok");
  }
});

const at = (date: string) => () => Date.parse(`${date}T06:00:00Z`);

test("lessons are saved for the year: reused after a restart, fetched again next year, old copy kept", async () => {
  const first = setup(site, { now: at("2026-12-30") });
  await first.chat(9, "ঘর্ষণ বল কী");
  const { db } = first;

  const restarted = setup(site, { db, now: at("2026-12-31") });
  await restarted.chat(9, "ঘর্ষণ বল কী");
  assert.equal(restarted.asked.length, 0, "nothing is downloaded twice");
  assert.match(restarted.prompts[0], /<<<LESSON/);

  const down = setup(() => new Response("", { status: 500 }), { db, now: at("2027-01-01") });
  await down.chat(9, "ঘর্ষণ বল কী");
  assert.match(down.prompts[0], /<<<LESSON/, "last year's copy is used while the site is down");

  const changed = setup((tool, args) => args.part ? LESSON.replace("গতির বিরুদ্ধে", "নতুন বইয়ে গতির বিরুদ্ধে") : site(tool, args), { db, now: at("2027-01-02") });
  await changed.chat(9, "ঘর্ষণ বল কী");
  assert.match(changed.prompts[0], /নতুন বইয়ে/);
  const { lessons } = (await changed.admin("library")).json;
  assert.deepEqual(lessons.map((l: any) => [l.year, l.uses]), [["2027", 1], ["2026", 2]]);
  const old = await changed.admin(`library/lesson?year=2026&key=${encodeURIComponent(lessons[1].key)}`);
  assert.doesNotMatch(old.json.text, /নতুন বইয়ে/);
  assert.equal((await changed.admin("library/lesson?year=2020&key=x")).status, 404);
});

const link = (href: string, text: string) => `<a class="x" href="${href}"><strong>${text}</strong></a>`;
const cells = (...c: string[]) => `<tr>${c.map((x) => `<td><p>${x}</p></td>`).join("")}</tr>`;
const nctb = (year: string, physics: string) => (path: string) => ({
  "/": link("#", "নতুন বছরের পাঠ্যপুস্তক") + link("/old", "২০২৫ শিক্ষাবর্ষের সকল স্তরের পাঠ্যপুস্তক") + link("/new", `${year} শিক্ষাবর্ষের সকল স্তরের পাঠ্যপুস্তক`),
  "/new": link("/menu", "মাধ্যমিক") + link("/primary", "প্রাথমিক স্তর") + link("/secondary", "মাধ্যমিক স্তর"),
  "/secondary": `<table>${cells("মাধ্যমিক স্তর", "দাখিল স্তর", "উচ্চ মাধ্যমিক স্তর")}${
    cells(link("/c9", "৯ম-১০ম শ্রেণি"), link("/dakhil", "৯ম-১০ম শ্রেণি"), `${link("/hsc-old", "উচ্চ মাধ্যমিক শ্রেণি")} (২০২৫-২৬ শিক্ষাবর্ষ) ${link("/hsc-new", "উচ্চ মাধ্যমিক শ্রেণি (২০২৬-২৭ শিক্ষাবর্ষ)")}`)}</table>`,
  "/c9": `<table>${cells("ক্রমিক", "নাম", "লিংক", "নাম", "লিংক")}${cells("১", physics, link("https://drive.test/a", "১"), "Physics", link("javascript:x", "১"))}${cells("২", "গণিত", "", "Mathematics", "")}</table>`,
  "/hsc-old": `<table>${cells("১", "সহপাঠ", "")}</table>`,
  "/hsc-new": `<table>${cells("১", "সাহিত্যপাঠ", "")}</table>`,
} as Record<string, string>)[path] ?? "";

test("NCTB book lists are kept per year and survive a changed site", async () => {
  const s = setup(site, { page: nctb("২০২৬", "পদার্থবিজ্ঞান"), now: at("2026-12-30") });
  assert.deepEqual((await s.admin("library/refresh", "POST")).json, { books: 4 });
  const { books } = (await s.admin("library")).json;
  assert.deepEqual(books.map((b: any) => [b.year, b.class, b.session, b.name, b.link, b.link_en]), [
    ["2026", 9, "", "পদার্থবিজ্ঞান", "https://drive.test/a", ""], ["2026", 9, "", "গণিত", "", ""],
    ["2026", 11, "2026-27", "সাহিত্যপাঠ", "", ""], ["2026", 12, "2025-26", "সহপাঠ", "", ""]].map((r) => r.map((x) => typeof x === "string" ? x.normalize("NFC") : x)));

  const broken = setup(site, { db: s.db, page: () => "<html>new design</html>" });
  assert.equal((await broken.admin("library/refresh", "POST")).status, 502);
  assert.equal((await broken.admin("library")).json.books.length, 4);

  const next = setup(site, { db: s.db, page: nctb("২০২৭", "নতুন পদার্থবিজ্ঞান"), now: at("2027-01-05") });
  await next.admin("library/refresh", "POST");
  assert.equal((await next.admin("library")).json.books.length, 8, "both years are kept");
});

test("this year's books and chapters go to the AI only when the question is about them", async () => {
  const s = setup(site, { page: nctb("২০২৬", "পদার্থবিজ্ঞান") });
  await s.admin("library/refresh", "POST");
  await s.chat(10, "এই বছরের বইয়ে কী কী অধ্যায় আছে?");
  assert.match(s.prompts[0], /2026: /);
  assert.ok(s.prompts[0].includes("পদার্থবিজ্ঞান (Physics)".normalize("NFC")));
  assert.match(s.prompts[0], /Chapters:\n.*বল/);
  for (const q of ["ঘর্ষণ বল কী", "নদী বইছে কেন"]) await s.chat(9, q);
  for (const p of s.prompts.slice(1)) assert.doesNotMatch(p, /Chapters:/);
  for (const p of s.prompts) assert.doesNotMatch(p, /nctb\.|https?:/);
});
