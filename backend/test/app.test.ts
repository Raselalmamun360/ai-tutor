import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { decrypt, encrypt, sha256 } from "../src/crypto.ts";
import { openDb } from "../src/db.ts";

const ADMIN = "admin-token-for-tests-only-123";
const PORIO = { PORIO_CLIENT_ID: "cid", PORIO_CLIENT_SECRET: "sec" };
type Upstream = (url: string, init: RequestInit) => Response | Promise<Response>;
const answer = (text: string) => Response.json({ choices: [{ message: { content: text } }] });

function setup(upstream: Upstream = () => answer("উত্তর"), env: Record<string, string> = {}) {
  const config = loadConfig({
    MASTER_KEY: randomBytes(32).toString("base64"), ADMIN_TOKEN: ADMIN, PUBLIC_URL: "https://api.test", LESSONS_URL: "", NCTB_URL: "", ...env,
  });
  const db = openDb(":memory:");
  const clock = { t: Date.UTC(2026, 0, 1) };
  const calls: { url: string; init: RequestInit }[] = [];
  const app = createApp({
    config, db, now: () => clock.t, pause: async () => {},
    fetch: (async (url: string, init: RequestInit = {}) => { calls.push({ url, init }); return upstream(url, init); }) as typeof fetch,
  });
  const req = async (method: string, path: string, token = "", body?: unknown) => {
    const res = await app.request(path, {
      method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, json: text.startsWith("{") ? JSON.parse(text) : null };
  };
  const device = async () => (await req("POST", "/v1/devices")).json.token as string;
  const addKey = (provider: string, key: string) => req("POST", "/admin/api/keys", ADMIN, { provider, key });
  const chat = (token: string, over = {}) => req("POST", "/v1/chat", token,
    { classNum: 9, subjectId: "physics", messages: [{ role: "user", content: "বল কী?" }], ...over });
  return { app, db, clock, calls, req, device, addKey, chat };
}

const bearer = (init: RequestInit) => (init.headers as Record<string, string>).Authorization;

test("chat works without sign-in and uses the server's prompt and key", async () => {
  const s = setup();
  await s.addKey("groq", "gsk_secret_value_1");
  const r = await s.chat(await s.device());
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { reply: "উত্তর", remaining: 19 });
  assert.equal(bearer(s.calls[0].init), "Bearer gsk_secret_value_1");
  const sent = JSON.parse(s.calls[0].init.body as string);
  assert.equal(sent.messages[0].role, "system");
  assert.match(sent.messages[0].content, /Class 9 student on Physics/);
});

test("bad input and missing tokens are rejected before any provider call", async () => {
  const s = setup();
  await s.addKey("groq", "k");
  assert.equal((await s.chat("nope")).status, 401);
  const t = await s.device();
  for (const over of [
    { classNum: 5 }, { subjectId: "constructor" }, { messages: [] }, { messages: [null] },
    { messages: [{ role: "system", content: "x" }, { role: "user", content: "x" }] },
    { messages: [{ role: "user", content: "x".repeat(4001) }] },
  ]) assert.equal((await s.chat(t, over)).status, 400, JSON.stringify(over).slice(0, 60));
  assert.equal(s.calls.length, 0);
});

test("free quota is enforced and resets at midnight in Dhaka", async () => {
  const s = setup(undefined, { FREE_DAILY: "2" });
  await s.addKey("groq", "k");
  const t = await s.device();
  assert.equal((await s.chat(t)).json.remaining, 1);
  assert.equal((await s.chat(t)).json.remaining, 0);
  assert.equal((await s.chat(t)).json.error, "quota_exceeded");
  s.clock.t = Date.UTC(2026, 0, 1, 17, 59);
  assert.equal((await s.chat(t)).status, 429);
  s.clock.t = Date.UTC(2026, 0, 1, 18, 0);
  assert.equal((await s.chat(t)).status, 200);
});

test("parallel requests cannot exceed the quota", async () => {
  const s = setup(async () => { await new Promise((r) => setTimeout(r, 10)); return answer("a"); }, { FREE_DAILY: "3" });
  await s.addKey("groq", "k");
  const t = await s.device();
  const statuses = (await Promise.all(Array.from({ length: 10 }, () => s.chat(t)))).map((r) => r.status);
  assert.equal(statuses.filter((x) => x === 200).length, 3);
});

test("the global free cap applies across devices", async () => {
  const s = setup(undefined, { FREE_GLOBAL_DAILY: "1" });
  await s.addKey("groq", "k");
  assert.equal((await s.chat(await s.device())).status, 200);
  const second = await s.device();
  assert.equal((await s.chat(second)).json.error, "free_capacity_reached");
  assert.equal((await s.req("GET", "/v1/me", second)).json.remaining, 20);
});

test("a rate-limited key cools down, a rejected key is turned off, a healthy key answers", async () => {
  const s = setup((_, init) => {
    if (bearer(init) === "Bearer limited") return new Response("", { status: 429, headers: { "retry-after": "120" } });
    if (bearer(init) === "Bearer revoked") return new Response("", { status: 401 });
    return answer("ok");
  });
  for (const k of ["limited", "revoked", "good"]) await s.addKey("groq", k);
  const t = await s.device();
  assert.equal((await s.chat(t)).status, 200);
  assert.equal(s.calls.length, 3);
  await s.chat(t);
  assert.equal(s.calls.length, 4, "bad keys are skipped");
  s.clock.t += 121_000;
  await s.chat(t);
  assert.equal(s.calls.length, 6, "the limited key is tried again after its cooldown");
  const { keys } = (await s.req("GET", "/admin/api/overview", ADMIN)).json;
  assert.deepEqual(keys.map((k: { enabled: number }) => k.enabled), [1, 0, 1]);
});

test("a retired model falls through to the next route", async () => {
  const s = setup((url) => url.includes("groq") ? new Response("", { status: 404 }) : answer("backup"));
  await s.addKey("groq", "a"); await s.addKey("openrouter", "b");
  assert.equal((await s.chat(await s.device())).json.reply, "backup");
});

test("a total failure refunds the message", async () => {
  const s = setup(() => { throw new TypeError("network"); });
  await s.addKey("groq", "a");
  const t = await s.device();
  assert.equal((await s.chat(t)).json.error, "ai_unavailable");
  assert.equal((await s.req("GET", "/v1/me", t)).json.remaining, 20);
  assert.equal((await s.req("GET", "/admin/api/overview", ADMIN)).json.freeToday, 0);
});

async function signIn(s: ReturnType<typeof setup>, token: string, verifier = "v".repeat(43)) {
  const start = await s.req("GET", `/auth/porio/start?code_challenge=${sha256(verifier)}`);
  assert.equal(start.status, 302);
  const to = new URL(start.headers.get("location")!);
  assert.equal(to.origin + to.pathname, "https://porio.bd/o/authorize/");
  const state = to.searchParams.get("state")!;
  const cb = await s.req("GET", `/auth/porio/callback?code=pc&state=${state}`);
  const code = cb.text.match(/aitutorbd:\/\/auth\?code=([\w-]+)/)![1];
  return { state, code, exchange: (v = verifier) => s.req("POST", "/v1/auth/exchange", token, { code, codeVerifier: v }), to };
}
const porio: Upstream = (url, init) => {
  if (url.endsWith("/token/")) return Response.json({ access_token: "at" });
  if (url.endsWith("/userinfo/")) { assert.equal(bearer(init), "Bearer at"); return Response.json({ sub: 7, name: "Student", email: "s@example.com" }); }
  return answer("paid answer");
};

test("Porio sign-in, subscription, expiry and sign-out", async () => {
  const s = setup(porio, PORIO);
  await s.addKey("groq", "k");
  const t = await s.device();
  const login = await signIn(s, t);
  const sentVerifier = new URLSearchParams(s.calls[0].init.body as string).get("code_verifier")!;
  assert.equal(sha256(sentVerifier), login.to.searchParams.get("code_challenge"));
  assert.equal((await login.exchange()).status, 200);
  assert.equal((await login.exchange()).status, 400, "a code works once");

  let me = (await s.req("GET", "/v1/me", t)).json;
  assert.equal(me.user.name, "Student");
  assert.equal(me.plan, "free", "signing in alone does not grant a plan");

  const { users } = (await s.req("GET", "/admin/api/users?q=stud", ADMIN)).json;
  await s.req("POST", `/admin/api/users/${users[0].id}/subscription`, ADMIN, { days: 30 });
  me = (await s.req("GET", "/v1/me", t)).json;
  assert.deepEqual([me.plan, me.dailyLimit], ["paid", 300]);
  await s.chat(t);
  assert.equal(JSON.parse(s.calls.at(-1)!.init.body as string).model, "openai/gpt-oss-120b");

  s.clock.t += 31 * 86_400_000;
  assert.equal((await s.req("GET", "/v1/me", t)).json.plan, "free");
  await s.req("POST", "/v1/auth/signout", t);
  assert.equal((await s.req("GET", "/v1/me", t)).json.user, null);
});

test("sign-in rejects a wrong verifier, a replayed state and an expired code", async () => {
  const s = setup(porio, PORIO);
  const t = await s.device();
  const a = await signIn(s, t);
  assert.equal((await a.exchange("w".repeat(43))).status, 400);
  assert.match((await s.req("GET", `/auth/porio/callback?code=pc&state=${a.state}`)).text, /error=cancelled/);
  const b = await signIn(s, t);
  s.clock.t += 121_000;
  assert.equal((await b.exchange()).status, 400);
  assert.equal((await s.req("GET", "/v1/me", t)).json.user, null);
});

test("sign-in is off without Porio credentials", async () => {
  const s = setup();
  assert.equal((await s.req("GET", `/auth/porio/start?code_challenge=${"a".repeat(43)}`)).status, 503);
  assert.equal((await s.req("GET", "/v1/me", await s.device())).json.signInEnabled, false);
});

test("admin needs its token, and never returns provider keys", async () => {
  const s = setup();
  await s.addKey("groq", "gsk_super_secret_9876");
  assert.equal((await s.req("GET", "/admin/api/overview", await s.device())).status, 401);
  const o = await s.req("GET", "/admin/api/overview", ADMIN);
  assert.ok(!o.text.includes("super_secret") && !o.text.includes("secret_enc"));
  const row = s.db.prepare("SELECT secret_enc FROM provider_keys").get() as { secret_enc: string };
  assert.ok(!row.secret_enc.includes("super_secret"));
  for (let i = 0; i < 20; i++) await s.req("GET", "/admin/api/overview", "guess");
  assert.equal((await s.req("GET", "/admin/api/overview", "guess")).status, 429);
  assert.equal((await s.req("PUT", "/admin/api/routes", ADMIN, { free: ["evil:x"], paid: ["groq:y"] })).status, 400);
});

test("device registration is limited per IP", async () => {
  const s = setup(undefined, { DEVICES_PER_IP_PER_HOUR: "1" });
  assert.equal((await s.req("POST", "/v1/devices")).status, 201);
  assert.equal((await s.req("POST", "/v1/devices")).status, 429);
});

test("tampered ciphertext does not decrypt", () => {
  const key = randomBytes(32);
  const buf = Buffer.from(encrypt(key, "secret"), "base64");
  assert.equal(decrypt(key, buf.toString("base64")), "secret");
  buf[buf.length - 1] ^= 1;
  assert.throws(() => decrypt(key, buf.toString("base64")));
});

test("a failing request does not turn a key back on after an admin turned it off", async () => {
  let s!: ReturnType<typeof setup>;
  s = setup(async () => {
    await s.req("PATCH", "/admin/api/keys/1", ADMIN, { enabled: false });
    return new Response("", { status: 429 });
  });
  await s.addKey("groq", "k");
  await s.chat(await s.device());
  assert.equal((await s.req("GET", "/admin/api/overview", ADMIN)).json.keys[0].enabled, 0);
});

const sse = (...events: string[]) => new Response(events.map((e) => `data: ${e}\n\n`).join(""));
const delta = (content: string | null) => JSON.stringify({ choices: [{ delta: { content } }] });
const events = (text: string) => text.split("\n").filter((l) => l.startsWith("data:")).map((l) => JSON.parse(l.slice(5)));

test("streaming passes text on and switches provider before the first word", async () => {
  const s = setup((url) => url.includes("groq") ? new Response("", { status: 500 }) : sse(delta(null), delta("বল "), delta("কী"), "[DONE]"));
  await s.addKey("groq", "a"); await s.addKey("openrouter", "b");
  const r = await s.chat(await s.device(), { stream: true });
  assert.deepEqual(events(r.text), [{ delta: "বল " }, { delta: "কী" }, { done: true, remaining: 19 }]);
});

test("a stream that breaks midway reports an error, refunds and does not restart", async () => {
  const s = setup(() => sse(delta("half"), JSON.stringify({ error: { message: "x" } })));
  await s.addKey("groq", "a"); await s.addKey("openrouter", "b");
  const t = await s.device();
  const r = await s.chat(t, { stream: true });
  assert.deepEqual(events(r.text), [{ delta: "half" }, { error: "ai_unavailable" }]);
  assert.equal(s.calls.length, 1);
  assert.equal((await s.req("GET", "/v1/me", t)).json.remaining, 20);
});

const mcq = (correct: unknown = 1, options: unknown = ["a", "b", "c", "d"]) => ({ question: "q", options, correct, explanation: "e" });
const quiz = (s: ReturnType<typeof setup>, token: string, over = {}) =>
  s.req("POST", "/v1/quiz", token, { classNum: 9, subjectId: "physics", question: "বল কী?", answer: "বল হলো…", ...over });

test("quiz: retries broken JSON, drops bad questions, and does not use up messages", async () => {
  const replies = ["sorry, no", "```json\n" + JSON.stringify({ questions: [mcq(), mcq(4), mcq(0, ["a", "a", "b", "c"]), null] }) + "\n```"];
  const s = setup(() => answer(replies.shift()!), { FREE_DAILY: "1" });
  await s.addKey("groq", "k");
  const t = await s.device();
  assert.deepEqual((await quiz(s, t)).json, { questions: [mcq()] });
  assert.equal((await s.req("GET", "/v1/me", t)).json.remaining, 1);
  assert.equal((await quiz(s, t)).json.error, "quota_exceeded");
});

test("quiz: nothing to test is an empty list; failures are refunded; bad input is refused", async () => {
  const replies = ['{"questions":[]}', "x", "x", JSON.stringify({ questions: [mcq()] })];
  const s = setup(() => answer(replies.shift()!), { FREE_DAILY: "2" });
  await s.addKey("groq", "k");
  const t = await s.device();
  assert.deepEqual((await quiz(s, t)).json, { questions: [] });
  assert.equal((await quiz(s, t)).status, 502);
  assert.equal((await quiz(s, t)).status, 200);
  for (const over of [{ classNum: 3 }, { subjectId: "x" }, { answer: " " }, { question: 1 }]) assert.equal((await quiz(s, t, over)).status, 400);
});

test("quiz: math gives problems to solve, other subjects may offer a choice", async () => {
  const prompts: string[] = [];
  const written = { type: "write", question: "2x = 6, x = ?", answer: 3, explanation: "e" };
  const s = setup((_url, init) => {
    prompts.push(JSON.parse(init.body as string).messages[0].content);
    return answer(JSON.stringify({ questions: [written, { ...written, answer: " " }, mcq()] }));
  });
  await s.addKey("groq", "k");
  const t = await s.device();
  assert.deepEqual((await quiz(s, t, { subjectId: "math" })).json, { questions: [{ question: "2x = 6, x = ?", answer: "3", explanation: "e" }, mcq()] });
  await quiz(s, t);
  assert.match(prompts[0], /All 3 are problems to solve/);
  assert.doesNotMatch(prompts[1], /All 3 are problems to solve/);
});

test("quiz check: marks a typed answer, retries bad replies, and refuses bad input", async () => {
  const replies = ["hmm", '{"correct":"yes"}', '{"correct":false,"feedback":"একক দেখো"}', '{"correct":true}'];
  const s = setup(() => answer(replies.shift()!), { FREE_DAILY: "1" });
  await s.addKey("groq", "k");
  const t = await s.device();
  const check = (over = {}) => s.req("POST", "/v1/quiz/check", t, { classNum: 9, subjectId: "math", question: "2x = 6", expected: "3", answer: "৪", ...over });
  assert.equal((await check()).status, 502);
  assert.deepEqual((await check()).json, { correct: false, feedback: "একক দেখো" });
  assert.deepEqual((await check()).json, { correct: true, feedback: "" });
  for (const over of [{ answer: "" }, { answer: "x".repeat(1001) }, { expected: 3 }, { subjectId: "x" }]) assert.equal((await check(over)).status, 400);
  assert.equal((await s.req("GET", "/v1/me", t)).json.remaining, 1, "checks do not use up messages");
});
