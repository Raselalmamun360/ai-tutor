import { X509Certificate } from "node:crypto";
import https from "node:https";
import tls from "node:tls";
import type { Db } from "./db.ts";

/**
 * The official list of textbooks for each school year, read from nctb.gov.bd and kept in the database.
 * Every year is stored separately, so older lists stay available after NCTB publishes a new one.
 */

export interface Book { name: string; nameEn: string; link: string; linkEn: string }
export interface ClassBooks { classNum: number; session: string; books: Book[] }
export type GetPage = (url: string) => Promise<string>;

// ── Reading the pages ────────────────────────────────────────────────────────

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim().normalize("NFC");
const digits = (s: string) => s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
const links = (html: string) => [...html.matchAll(/<a\b[^>]*?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
  .map((m) => ({ href: m[1].replace(/&amp;/g, "&"), text: digits(plain(m[2])) }));
const rows = (html: string) => [...html.matchAll(/<tr\b[\s\S]*?<\/tr>/g)]
  .map((r) => [...r[0].matchAll(/<t[dh]\b[\s\S]*?<\/t[dh]>/g)].map((c) => c[0]));
const has = (text: string, part: string) => text.includes(part.normalize("NFC"));

/** The newest "books for all levels" page linked from the menu. */
export function newestYear(home: string): { year: string; href: string } | null {
  const found = links(home).flatMap(({ href, text }) => {
    const year = text.match(/^(20\d\d) /)?.[1];
    return year && has(text, "শিক্ষাবর্ষের সকল স্তরের পাঠ্যপুস্তক") && href.length > 1 ? [{ year, href }] : [];
  });
  return found.sort((a, b) => b.year.localeCompare(a.year))[0] ?? null;
}

export const secondaryPage = (html: string) => links(html).find((l) => l.text.startsWith("মাধ্যমিক স্তর".normalize("NFC")))?.href ?? null;

/** Class pages for general schools; madrasah and technical columns are skipped. */
export function classPages(html: string): { classNum: number; session: string; href: string }[] {
  const table = rows(html), head = table.findIndex((r) => r.some((c) => plain(c) === "মাধ্যমিক স্তর".normalize("NFC")));
  if (head < 0) return [];
  const column = (name: string) => table[head].findIndex((c) => plain(c) === name.normalize("NFC"));
  const school = column("মাধ্যমিক স্তর"), college = column("উচ্চ মাধ্যমিক স্তর");
  const pages: { classNum: number; session: string; href: string }[] = [];
  for (const row of table.slice(head + 1)) {
    const link = links(row[school] ?? "")[0];
    const classNum = Number(link?.text.match(/^\d+/)?.[0]);
    if (link && classNum >= 6 && classNum <= 10) pages.push({ classNum, session: "", href: link.href });
    if (college < 0 || !row[college]) continue;
    // One link per session: the newest is for class 11, the one before it for class 12
    // The session may be written after the link, so read up to the next one
    const sessions = row[college].split(/(?=<a\b)/).flatMap((part) => {
      const session = digits(plain(part)).match(/20\d\d-\d\d/)?.[0], href = links(part)[0]?.href;
      return session && href ? [{ session, href }] : [];
    }).sort((a, b) => b.session.localeCompare(a.session));
    if (sessions.length) pages.push({ classNum: 11, ...sessions[0] }, { classNum: 12, ...(sessions[1] ?? sessions[0]) });
  }
  return pages;
}

export function parseBooks(html: string): Book[] {
  return rows(html).filter((r) => r.length >= 3 && /^\d+$/.test(digits(plain(r[0])))).map((r) => {
    const link = (cell?: string) => links(cell ?? "").find((l) => /^https?:\/\//.test(l.href))?.href ?? "";
    return { name: plain(r[1]), nameEn: r[3] ? plain(r[3]) : "", link: link(r[2]), linkEn: link(r[4]) };
  }).filter((b) => b.name);
}

/** Which of the class's books belong to a subject in the app. */
const TITLES: Record<string, RegExp> = Object.fromEntries(Object.entries({
  bangla: "চারুপাঠ|সপ্তবর্ণা|কণিকা|আনন্দপাঠ|সহপাঠ|সাহিত্য|^বাংলা .*ব্যাকরণ",
  english: "^English", math: "^গণিত", higher_math: "^উচ্চতর গণিত", ict: "^তথ্য ও যোগাযোগ", religion: "ধর্ম.*শিক্ষা|^ইসলাম",
  science: "^বিজ্ঞান", physics: "^পদার্থ", chemistry: "^রসায়ন", biology: "^জীববিজ্ঞান", bd_studies: "^বাংলাদেশ ও বিশ্বপরিচয়",
  agriculture: "^কৃষি", home_sci: "^গার্হস্থ্য", history: "ইতিহাস", geography: "^ভূগোল", economics: "^অর্থনীতি", civics: "^পৌরনীতি",
  accounting: "^হিসাববিজ্ঞান", business: "^ব্যবসায়", finance: "^ফিন্যান্স",
}).map(([id, re]) => [id, new RegExp(re.normalize("NFC"))]));

// ── Keeping the list ─────────────────────────────────────────────────────────

const CHECK_EVERY = 7 * 86_400_000;
const RETRY = 3600_000;

export function createBooks(deps: { db: Db; url: string; getPage: GetPage; now: () => number; pause: (ms: number) => Promise<void> }) {
  const { db, url, now } = deps;
  const last = db.prepare("SELECT max(fetched_at) AS at FROM nctb_books").get() as { at: number | null };
  let nextCheck = (last.at ?? -Infinity) + CHECK_EVERY;
  let running: Promise<number> | null = null;

  async function download(): Promise<number> {
    const page = async (href: string) => {
      const target = new URL(href, url);
      if (target.origin !== new URL(url).origin) throw new Error(`unexpected link to ${target.host}`);
      await deps.pause(1000);
      return deps.getPage(target.href);
    };
    const newest = newestYear(await page("/"));
    const secondary = newest && secondaryPage(await page(newest.href));
    if (!secondary) throw new Error("the textbook pages have changed");
    const classes: ClassBooks[] = [];
    for (const { href, classNum, session } of classPages(await page(secondary))) {
      const books = parseBooks(await page(href));
      if (books.length) classes.push({ classNum, session, books });
      else console.warn(`NCTB book list: no books found for class ${classNum}`);
    }
    if (!classes.length) throw new Error("no class lists found");
    db.exec("BEGIN");
    try {
      for (const c of classes) {
        db.prepare("DELETE FROM nctb_books WHERE year = ? AND class = ?").run(newest.year, c.classNum);
        c.books.forEach((b, i) => db.prepare("INSERT INTO nctb_books VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(newest.year, c.classNum, i + 1, c.session, b.name, b.nameEn, b.link, b.linkEn, now()));
      }
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    return classes.reduce((n, c) => n + c.books.length, 0);
  }

  /** Reads the lists again. Returns how many books were saved. The saved lists stay as they are when it fails. */
  const refresh = (): Promise<number> => running ??= download()
    .then((n) => { nextCheck = now() + CHECK_EVERY; return n; }, (e) => { nextCheck = now() + RETRY; throw e; })
    .finally(() => { running = null; });

  return {
    refresh,
    /** Checks NCTB in the background when the last check was a week ago. */
    refreshIfDue() {
      if (url && now() >= nextCheck) refresh().catch((e) => console.warn("NCTB book list:", e instanceof Error ? e.message : e));
    },
    /** The newest saved list for a subject. */
    find(classNum: number, subjectId: string): { year: string; books: string[] } | null {
      const cls = classNum === 10 ? 9 : classNum; // they share their books
      const saved = db.prepare(`SELECT year, session, name, name_en FROM nctb_books
        WHERE class = ? AND year = (SELECT max(year) FROM nctb_books WHERE class = ?) ORDER BY position`)
        .all(cls, cls) as { year: string; session: string; name: string; name_en: string }[];
      const books = saved.filter((b) => TITLES[subjectId]?.test(b.name));
      if (!books.length) return null;
      return { year: books[0].session || books[0].year, books: books.map((b) => b.name_en && b.name_en !== b.name ? `${b.name} (${b.name_en})` : b.name) };
    },
  };
}

// ── Connecting ───────────────────────────────────────────────────────────────

/** Certificates that nctb.gov.bd should send but does not. Each is still checked against the trusted roots. */
let missing: string[] = [];

const get = (url: string) => new Promise<string>((resolve, reject) => {
  https.get(url, { ca: [...tls.rootCertificates, ...missing], signal: AbortSignal.timeout(30_000) }, (res) => {
    if (res.statusCode !== 200) { res.resume(); return reject(new Error(`${new URL(url).host} returned ${res.statusCode}`)); }
    const parts: Buffer[] = [];
    res.on("data", (d) => parts.push(d)).on("end", () => resolve(Buffer.concat(parts).toString("utf8"))).on("error", reject);
  }).on("error", reject);
});

/** Asks the server for its certificate, without sending or trusting anything, and downloads the issuer it names. */
async function fetchIssuer(host: string): Promise<string> {
  const info = await new Promise<string>((resolve, reject) => {
    const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 15_000 }, () => {
      resolve(socket.getPeerX509Certificate()?.infoAccess ?? "");
      socket.destroy();
    }).on("error", reject).on("timeout", () => socket.destroy(new Error("timed out")));
  });
  const issuer = info.match(/CA Issuers - URI:(http:\/\/[a-z0-9.-]+\.[a-z]{2,}\/\S+)/i)?.[1];
  if (!issuer) throw new Error(`${host} does not name its certificate issuer`);
  const res = await fetch(issuer, { signal: AbortSignal.timeout(15_000) });
  return new X509Certificate(Buffer.from(await res.arrayBuffer())).toString();
}

export const getNctbPage: GetPage = async (url) => {
  try { return await get(url); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "UNABLE_TO_VERIFY_LEAF_SIGNATURE") throw e;
    missing = [await fetchIssuer(new URL(url).hostname)];
    return get(url);
  }
};
