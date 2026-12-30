import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { streamSSE } from "hono/streaming";
import type { Config } from "./config.ts";
import { encrypt, randomToken, safeEqual, sha256 } from "./crypto.ts";
import { dhakaDay, getUsage, releaseUsage, reserveUsage, type Db, type Device, type User } from "./db.ts";
import { createBooks, getNctbPage, type GetPage } from "./nctb.ts";
import { createLessons } from "./lessons.ts";
import { fetchPorioProfile } from "./porio.ts";
import { asksAboutSyllabus, buildSystemPrompt, SUBJECTS } from "./prompt.ts";
import { isQuizFollowUp, markMessages, parseMark, parseQuiz, quizMessages } from "./quiz.ts";
import { complete, getRoutes, PROVIDERS, splitRoute, type Message, type Routes } from "./providers.ts";

type Env = { Variables: { device: Device; user: User | null } };

const APP_REDIRECT = "aitutorbd://auth";
const MAX_QUESTION = 4000;
const MAX_CONTEXT = 24_000;
const TEN_MINUTES = 600_000;
const DAY = 86_400_000;
const adminFile = (name: string) => readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");

export interface Deps { config: Config; db: Db; fetch?: typeof fetch; now?: () => number; pause?: (ms: number) => Promise<void>; getPage?: GetPage }

export function createApp({ config, db, fetch: fetchFn = fetch, now = Date.now, pause, getPage = getNctbPage }: Deps) {
  const app = new Hono<Env>();
  const { findLesson, findChapters } = createLessons({ db, url: config.lessonsUrl, fetch: fetchFn, now, pause });
  const nctb = createBooks({ db, url: config.nctbUrl, getPage, now, pause: pause ?? ((ms) => new Promise((r) => { setTimeout(r, ms).unref(); })) });
  const err = (c: Context, status: 400 | 401 | 403 | 404 | 429 | 502 | 503, code: string) =>
    c.json({ error: code }, status);

  // ── Rate limiting (in memory: run a single instance) ───────────────────────
  const windows = new Map<string, { count: number; resetAt: number }>();
  const allow = (key: string, limit: number, windowMs: number) => {
    const t = now();
    if (windows.size > 50_000) for (const [k, w] of windows) if (w.resetAt <= t) windows.delete(k);
    const w = windows.get(key);
    if (!w || w.resetAt <= t) { windows.set(key, { count: 1, resetAt: t + windowMs }); return true; }
    return ++w.count <= limit;
  };
  const clientIp = (c: Context) => {
    if (config.clientIpHeader) return c.req.header(config.clientIpHeader) ?? "unknown";
    try { return getConnInfo(c).remote.address ?? "unknown"; } catch { return "unknown"; }
  };

  app.use(async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header("Cache-Control", "no-store");
    c.header("Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  });
  app.use(bodyLimit({ maxSize: 128 * 1024 }));
  app.onError((e, c) => { console.error(e); return c.json({ error: "internal" }, 500); });
  app.get("/healthz", (c) => { db.prepare("SELECT 1").get(); return c.json({ ok: true }); });

  const body = async (c: Context): Promise<Record<string, unknown>> => {
    const b: unknown = await c.req.json().catch(() => null);
    return b && typeof b === "object" && !Array.isArray(b) ? b as Record<string, unknown> : {};
  };

  // ── Devices: every install gets a token, with no sign-in ───────────────────
  app.post("/v1/devices", (c) => {
    if (!allow(`dev:${clientIp(c)}`, config.devicesPerIpPerHour, 3600_000)) return err(c, 429, "rate_limited");
    const token = randomToken();
    db.prepare("INSERT INTO devices (id, token_hash, created_at) VALUES (?, ?, ?)")
      .run(randomUUID(), sha256(token), now());
    return c.json({ token }, 201);
  });

  app.use("/v1/*", async (c, next) => {
    if (c.req.path === "/v1/devices") return next();
    const token = c.req.header("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
    const device = token && db.prepare("SELECT id, user_id FROM devices WHERE token_hash = ?")
      .get(sha256(token)) as Device | undefined;
    if (!device) return err(c, 401, "invalid_token");
    const user = device.user_id
      ? db.prepare("SELECT * FROM users WHERE id = ?").get(device.user_id) as unknown as User : null;
    c.set("device", device);
    c.set("user", user);
    await next();
  });

  const entitlement = (device: Device, user: User | null) => {
    const paid = !!user && user.plan_expires_at > now();
    return paid
      ? { tier: "paid" as const, subject: `user:${user.id}`, limit: config.paidDaily }
      : { tier: "free" as const, subject: `device:${device.id}`, limit: config.freeDaily };
  };

  app.get("/v1/me", (c) => {
    const user = c.get("user");
    const e = entitlement(c.get("device"), user);
    const used = getUsage(db, e.subject, dhakaDay(now()));
    return c.json({
      plan: e.tier, dailyLimit: e.limit, remaining: Math.max(e.limit - used, 0),
      signInEnabled: !!config.porio,
      user: user && { name: user.name, email: user.email, planExpiresAt: user.plan_expires_at || null },
    });
  });

  const validSubject = (classNum: unknown, subjectId: unknown) =>
    Number.isInteger(classNum) && (classNum as number) >= 6 && (classNum as number) <= 12
    && typeof subjectId === "string" && Object.hasOwn(SUBJECTS, subjectId);

  // ── Chat ───────────────────────────────────────────────────────────────────
  app.post("/v1/chat", async (c) => {
    const user = c.get("user");
    if (user?.blocked) return err(c, 403, "blocked");
    const { classNum, subjectId, messages, stream } = await body(c);
    if (typeof classNum !== "number" || typeof subjectId !== "string" || !validSubject(classNum, subjectId)
      || !Array.isArray(messages) || !messages.length) return err(c, 400, "bad_request");
    const valid = messages.every((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"));
    const last = messages.at(-1);
    if (!valid || last.role !== "user" || !last.content.trim()) return err(c, 400, "bad_request");
    if (last.content.length > MAX_QUESTION) return err(c, 400, "too_long");

    // Newest messages that fit
    const history: Message[] = [];
    let size = 0;
    for (const m of messages.slice(-11).reverse()) {
      size += m.content.length;
      if (size > MAX_CONTEXT) break;
      history.unshift({ role: m.role, content: m.content });
    }

    const day = dhakaDay(now());
    const e = entitlement(c.get("device"), user);
    const used = reserveUsage(db, e.subject, day, e.limit);
    if (used === null) return err(c, 429, "quota_exceeded");
    if (e.tier === "free" && reserveUsage(db, "global:free", day, config.freeGlobalDaily) === null) {
      releaseUsage(db, e.subject, day);
      return err(c, 503, "free_capacity_reached");
    }

    const refund = () => {
      releaseUsage(db, e.subject, day);
      if (e.tier === "free") releaseUsage(db, "global:free", day);
    };
    const deps = { config, db, fetch: fetchFn, now };
    const questions = history.filter((m) => m.role === "user" && !isQuizFollowUp(m.content)).map((m) => m.content).reverse().slice(0, 3);
    nctb.refreshIfDue();
    const [lesson, chapters] = await Promise.all([
      findLesson(classNum, subjectId, questions),
      asksAboutSyllabus(last.content) ? findChapters(classNum, subjectId) : null,
    ]);
    const syllabus = asksAboutSyllabus(last.content) ? { books: nctb.find(classNum, subjectId), chapters } : null;
    const prompt: Message[] = [{ role: "system", content: buildSystemPrompt(classNum, subjectId, lesson, syllabus) }, ...history];

    if (stream === true) {
      c.header("X-Accel-Buffering", "no");
      return streamSSE(c, async (sse) => {
        const gone = new AbortController();
        sse.onAbort(() => gone.abort());
        const send = (data: object) => sse.writeSSE({ data: JSON.stringify(data) });
        const reply = await complete(deps, e.tier, prompt, { onDelta: (delta) => send({ delta }), signal: gone.signal })
          .catch((error) => { console.error(error); return null; });
        if (gone.signal.aborted) return; // stopped by the student: still counts as a message
        if (reply === null) { refund(); await send({ error: "ai_unavailable" }); }
        else await send({ done: true, remaining: e.limit - used });
      });
    }

    let reply: string | null;
    try {
      reply = await complete(deps, e.tier, prompt);
    } catch (error) { refund(); throw error; }
    if (reply === null) { refund(); return err(c, 502, "ai_unavailable"); }
    return c.json({ reply, remaining: e.limit - used });
  });

  /**
   * Asks the AI for JSON, counted under `counter` instead of as a message. Refunded when it fails.
   * Returns the parsed reply, or the error response to send.
   */
  async function askJson<T extends object>(
    c: Context<Env>, counter: string, times: number, prompt: () => Message[] | Promise<Message[]>, parse: (text: string) => T | null,
  ): Promise<T | Response> {
    const day = dhakaDay(now());
    const e = entitlement(c.get("device"), c.get("user"));
    const subject = `${counter}:${e.subject}`;
    if (reserveUsage(db, subject, day, e.limit * times) === null) return err(c, 429, "quota_exceeded");
    if (e.tier === "free" && reserveUsage(db, "global:free", day, config.freeGlobalDaily) === null) {
      releaseUsage(db, subject, day);
      return err(c, 503, "free_capacity_reached");
    }
    let result: T | null = null;
    try {
      const messages = await prompt();
      // Models sometimes return broken JSON: one more try
      for (let i = 0; i < 2 && !result; i++) {
        const reply = await complete({ config, db, fetch: fetchFn, now }, e.tier, messages);
        if (reply === null) break;
        result = parse(reply);
      }
    } finally {
      if (!result) {
        releaseUsage(db, subject, day);
        if (e.tier === "free") releaseUsage(db, "global:free", day);
      }
    }
    return result ?? err(c, 502, "ai_unavailable");
  }

  /** A short quiz on one explanation. Has its own daily count, so checking yourself never costs a message. */
  app.post("/v1/quiz", async (c) => {
    if (c.get("user")?.blocked) return err(c, 403, "blocked");
    const { classNum, subjectId, question, answer } = await body(c);
    if (!validSubject(classNum, subjectId) || typeof question !== "string" || typeof answer !== "string" || !answer.trim())
      return err(c, 400, "bad_request");
    const cls = classNum as number, subject = subjectId as string, asked = question.slice(0, MAX_QUESTION);
    const quiz = await askJson(c, "quiz", 1, async () =>
      quizMessages(cls, subject, asked, answer.slice(0, 12_000), await findLesson(cls, subject, [asked])), parseQuiz);
    return quiz instanceof Response ? quiz : c.json({ questions: quiz });
  });

  /** Marks one typed quiz answer. A quiz has up to 5 questions, so there are 5 checks for each quiz. */
  app.post("/v1/quiz/check", async (c) => {
    if (c.get("user")?.blocked) return err(c, 403, "blocked");
    const { classNum, subjectId, question, expected, answer } = await body(c);
    const text = (s: unknown, max: number): s is string => typeof s === "string" && !!s.trim() && s.length <= max;
    if (!validSubject(classNum, subjectId) || !text(question, 2000) || !text(expected, 2000) || !text(answer, 1000))
      return err(c, 400, "bad_request");
    const mark = await askJson(c, "check", 5, () =>
      markMessages(classNum as number, subjectId as string, question, expected, answer), parseMark);
    return mark instanceof Response ? mark : c.json(mark);
  });

  // ── Porio sign-in. PKCE on both legs: app to us, and us to Porio ───────────
  const redirectUri = `${config.publicUrl}/auth/porio/callback`;
  const appPage = (c: Context, params: Record<string, string>) => {
    const link = `${APP_REDIRECT}?${new URLSearchParams(params)}`.replaceAll("&", "&amp;");
    return c.html(`<!doctype html><html lang="bn"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=${link}">
<title>AI Tutor</title><body style="font:18px sans-serif;text-align:center;padding:20vh 20px">
<p><a href="${link}" style="background:#6750a4;color:#fff;padding:14px 24px;border-radius:24px;text-decoration:none">অ্যাপে ফিরে যান</a></p>`);
  };

  app.get("/auth/porio/start", (c) => {
    if (!config.porio) return err(c, 503, "signin_disabled");
    if (!allow(`auth:${clientIp(c)}`, 60, TEN_MINUTES)) return err(c, 429, "rate_limited");
    const challenge = c.req.query("code_challenge") ?? "";
    if (!/^[\w-]{43}$/.test(challenge)) return err(c, 400, "bad_request");
    const state = randomToken(), verifier = randomToken();
    db.prepare("DELETE FROM oauth_states WHERE expires_at <= ?").run(now());
    db.prepare("INSERT INTO oauth_states VALUES (?, ?, ?, ?)")
      .run(sha256(state), verifier, challenge, now() + TEN_MINUTES);
    const url = new URL(config.porio.authorizeUrl);
    for (const [k, v] of Object.entries({
      response_type: "code", client_id: config.porio.clientId, redirect_uri: redirectUri,
      scope: "openid", state, code_challenge: sha256(verifier), code_challenge_method: "S256",
    })) url.searchParams.set(k, v);
    return c.redirect(url.toString());
  });

  app.get("/auth/porio/callback", async (c) => {
    if (!config.porio) return err(c, 503, "signin_disabled");
    const row = db.prepare("DELETE FROM oauth_states WHERE state_hash = ? AND expires_at > ? RETURNING *")
      .get(sha256(c.req.query("state") ?? ""), now()) as { porio_verifier: string; app_challenge: string } | undefined;
    const code = c.req.query("code");
    if (!row || !code) return appPage(c, { error: "cancelled" });
    try {
      const p = await fetchPorioProfile(config.porio, redirectUri, code, row.porio_verifier, fetchFn);
      const user = db.prepare(`
        INSERT INTO users (id, porio_sub, name, email, created_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (porio_sub) DO UPDATE SET name = excluded.name, email = excluded.email RETURNING id`)
        .get(randomUUID(), p.sub, p.name, p.email, now()) as { id: string };
      const loginCode = randomToken();
      db.prepare("DELETE FROM login_codes WHERE expires_at <= ?").run(now());
      db.prepare("INSERT INTO login_codes VALUES (?, ?, ?, ?)")
        .run(sha256(loginCode), user.id, row.app_challenge, now() + 120_000);
      return appPage(c, { code: loginCode });
    } catch (e) {
      console.error("Porio sign-in failed:", e instanceof Error ? e.message : e);
      return appPage(c, { error: "failed" });
    }
  });

  app.post("/v1/auth/exchange", async (c) => {
    const { code, codeVerifier } = await body(c);
    if (typeof code !== "string" || typeof codeVerifier !== "string") return err(c, 400, "bad_request");
    const row = db.prepare("DELETE FROM login_codes WHERE code_hash = ? AND expires_at > ? RETURNING *")
      .get(sha256(code), now()) as { user_id: string; app_challenge: string } | undefined;
    if (!row || !safeEqual(sha256(codeVerifier), row.app_challenge)) return err(c, 400, "invalid_code");
    db.prepare("UPDATE devices SET user_id = ? WHERE id = ?").run(row.user_id, c.get("device").id);
    return c.json({ ok: true });
  });

  app.post("/v1/auth/signout", (c) => {
    db.prepare("UPDATE devices SET user_id = NULL WHERE id = ?").run(c.get("device").id);
    return c.json({ ok: true });
  });

  // ── Admin ──────────────────────────────────────────────────────────────────
  app.get("/admin", (c) => c.html(adminFile("admin.html")));
  app.get("/admin.js", (c) => c.body(adminFile("admin.js"), 200, { "Content-Type": "text/javascript; charset=utf-8" }));

  app.use("/admin/api/*", async (c, next) => {
    const token = c.req.header("Authorization")?.replace(/^Bearer /, "") ?? "";
    if (!safeEqual(token, config.adminToken)) {
      return allow(`admin:${clientIp(c)}`, 20, TEN_MINUTES) ? err(c, 401, "invalid_token") : err(c, 429, "rate_limited");
    }
    await next();
  });

  app.get("/admin/api/overview", (c) => {
    const day = dhakaDay(now());
    const count = (sql: string, ...args: (string | number)[]) => (db.prepare(sql).get(...args) as { n: number }).n;
    return c.json({
      devices: count("SELECT count(*) n FROM devices"),
      users: count("SELECT count(*) n FROM users"),
      subscribers: count("SELECT count(*) n FROM users WHERE plan_expires_at > ?", now()),
      freeToday: getUsage(db, "global:free", day), freeCap: config.freeGlobalDaily,
      paidToday: count("SELECT coalesce(sum(count), 0) n FROM usage WHERE day = ? AND subject LIKE 'user:%'", day),
      signInEnabled: !!config.porio, providers: PROVIDERS, routes: getRoutes(db),
      keys: db.prepare(`SELECT id, provider, label, last4, enabled, cooldown_until, last_used_at, last_error
        FROM provider_keys ORDER BY provider, id`).all(),
    });
  });

  app.post("/admin/api/keys", async (c) => {
    const { provider, label, key } = await body(c);
    if (!PROVIDERS.includes(provider as never) || typeof key !== "string" || !/^[\x21-\x7e]+$/.test(key.trim()))
      return err(c, 400, "bad_request");
    const secret = key.trim();
    db.prepare("INSERT INTO provider_keys (provider, label, secret_enc, last4, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(provider as string, String(label ?? "").slice(0, 60), encrypt(config.masterKey, secret),
        secret.length >= 12 ? secret.slice(-4) : "", now());
    return c.json({ ok: true }, 201);
  });

  app.patch("/admin/api/keys/:id", async (c) => {
    const { enabled } = await body(c);
    if (typeof enabled !== "boolean") return err(c, 400, "bad_request");
    const r = db.prepare("UPDATE provider_keys SET enabled = ?, cooldown_until = 0, last_error = '' WHERE id = ?")
      .run(enabled ? 1 : 0, c.req.param("id"));
    return r.changes ? c.json({ ok: true }) : err(c, 404, "not_found");
  });

  app.delete("/admin/api/keys/:id", (c) => {
    const r = db.prepare("DELETE FROM provider_keys WHERE id = ?").run(c.req.param("id"));
    return r.changes ? c.json({ ok: true }) : err(c, 404, "not_found");
  });

  app.put("/admin/api/routes", async (c) => {
    const b = await body(c);
    const ok = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= 10
      && v.every((r) => typeof r === "string" && PROVIDERS.includes(splitRoute(r)[0] as never) && splitRoute(r)[1]);
    if (!ok(b.free) || !ok(b.paid)) return err(c, 400, "bad_request");
    const routes: Routes = { free: b.free, paid: b.paid };
    db.prepare("INSERT INTO settings VALUES ('routes', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
      .run(JSON.stringify(routes));
    return c.json({ ok: true });
  });

  // Everything saved from NCTB and the textbook lessons, kept per school year
  app.get("/admin/api/library", (c) => c.json({
    books: db.prepare("SELECT year, class, session, name, name_en, link, link_en FROM nctb_books ORDER BY year DESC, class, position").all(),
    lessons: db.prepare("SELECT year, key, class, title, fetched_at, uses FROM lesson_texts ORDER BY year DESC, last_used_at DESC LIMIT 500").all(),
  }));
  app.get("/admin/api/library/lesson", (c) => {
    const row = db.prepare("SELECT title, text FROM lesson_texts WHERE year = ? AND key = ?").get(c.req.query("year") ?? "", c.req.query("key") ?? "");
    return row ? c.json(row) : err(c, 404, "not_found");
  });
  app.post("/admin/api/library/refresh", async (c) => {
    if (!config.nctbUrl) return err(c, 400, "nctb_is_off");
    try { return c.json({ books: await nctb.refresh() }); }
    catch (e) {
      console.warn("NCTB book list:", e instanceof Error ? e.message : e);
      return err(c, 502, "nctb_unavailable");
    }
  });
  app.get("/admin/api/users", (c) => {
    const q = `%${(c.req.query("q") ?? "").replace(/[\\%_]/g, "\\$&")}%`;
    return c.json({
      users: db.prepare(`SELECT id, name, email, plan_expires_at, blocked, created_at FROM users
        WHERE name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT 100`).all(q, q),
    });
  });

  /** days > 0 extends the current plan; days = 0 ends it now. */
  app.post("/admin/api/users/:id/subscription", async (c) => {
    const { days } = await body(c);
    if (typeof days !== "number" || !Number.isInteger(days) || days < 0 || days > 3660) return err(c, 400, "bad_request");
    const r = db.prepare("UPDATE users SET plan_expires_at = CASE WHEN ? = 0 THEN 0 ELSE max(plan_expires_at, ?) + ? END WHERE id = ?")
      .run(days, now(), days * DAY, c.req.param("id"));
    return r.changes ? c.json({ ok: true }) : err(c, 404, "not_found");
  });

  app.patch("/admin/api/users/:id", async (c) => {
    const { blocked } = await body(c);
    if (typeof blocked !== "boolean") return err(c, 400, "bad_request");
    const r = db.prepare("UPDATE users SET blocked = ? WHERE id = ?").run(blocked ? 1 : 0, c.req.param("id"));
    return r.changes ? c.json({ ok: true }) : err(c, 404, "not_found");
  });

  return app;
}
