import type { Config } from "./config.ts";
import { decrypt } from "./crypto.ts";
import type { Db } from "./db.ts";

export interface Message { role: "system" | "user" | "assistant"; content: string }
export type Tier = "free" | "paid";
/** Each entry is "provider:model", tried in order. */
export type Routes = Record<Tier, string[]>;

/** Open-weight models by default. Editable in /admin, because providers retire models often. */
export const DEFAULT_ROUTES: Routes = {
  free: ["groq:openai/gpt-oss-20b", "openrouter:google/gemma-4-31b-it:free", "openrouter:z-ai/glm-5.3:free"],
  paid: ["groq:openai/gpt-oss-120b", "openrouter:z-ai/glm-5.3", "openrouter:openai/gpt-oss-120b"],
};

export const PROVIDERS = ["groq", "openrouter", "gemini", "custom"] as const;

function baseUrl(config: Config, provider: string): string {
  switch (provider) {
    case "groq": return "https://api.groq.com/openai/v1";
    case "openrouter": return "https://openrouter.ai/api/v1";
    case "gemini": return "https://generativelanguage.googleapis.com/v1beta/openai";
    case "custom": return config.customBaseUrl;
    default: return "";
  }
}

export function splitRoute(route: string): [provider: string, model: string] {
  const i = route.indexOf(":");
  return [route.slice(0, i), route.slice(i + 1)];
}

export function getRoutes(db: Db): Routes {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'routes'").get() as { value: string } | undefined;
  return row ? JSON.parse(row.value) : DEFAULT_ROUTES;
}

interface KeyRow { id: number; secret_enc: string }

const ATTEMPT_MS = 30_000; // when streaming: the longest silence allowed
const TOTAL_MS = 75_000; // the app waits 90 seconds

/** Reads an OpenAI-style event stream and returns the whole answer. */
async function readStream(res: Response, onDelta: (text: string) => Promise<void>, alive: () => void): Promise<string> {
  let buffer = "", full = "";
  const decoder = new TextDecoder();
  for await (const chunk of res.body ?? []) {
    alive();
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const event = JSON.parse(data);
      if (event.error) throw new Error("provider stream error");
      const delta = event.choices?.[0]?.delta?.content;
      if (delta) { full += delta; await onDelta(delta); }
    }
  }
  return full.trim();
}

export interface StreamOptions { onDelta: (text: string) => Promise<void>; signal: AbortSignal }

/**
 * Tries every route and every healthy key in turn. Returns null when nothing answered.
 * With `stream`, text is passed on as it arrives; once some has been sent there is no switching provider.
 */
export async function complete(
  deps: { config: Config; db: Db; fetch: typeof fetch; now: () => number },
  tier: Tier,
  messages: Message[],
  stream?: StreamOptions,
): Promise<string | null> {
  const { config, db, now } = deps;
  const deadline = now() + TOTAL_MS;

  for (const route of getRoutes(db)[tier]) {
    const [provider, model] = splitRoute(route);
    const base = baseUrl(config, provider);
    if (!base) continue;
    const keys = db.prepare(`
      SELECT id, secret_enc FROM provider_keys
      WHERE provider = ? AND enabled = 1 AND cooldown_until <= ? ORDER BY last_used_at, id`)
      .all(provider, now()) as unknown as KeyRow[];

    for (const key of keys) {
      const left = deadline - now();
      if (left <= 0) return null;
      const fail = (error: string, fields: { cooldownMs?: number; disable?: boolean } = {}) => {
        console.warn(`provider failure: ${route} key=${key.id} ${error}`);
        db.prepare("UPDATE provider_keys SET last_error = ?, cooldown_until = ?, enabled = (enabled AND ?) WHERE id = ?")
          .run(`${model}: ${error}`, fields.cooldownMs ? now() + fields.cooldownMs : 0, fields.disable ? 0 : 1, key.id);
      };
      db.prepare("UPDATE provider_keys SET last_used_at = ? WHERE id = ?").run(now(), key.id);

      const abort = new AbortController();
      let timer = setTimeout(() => abort.abort(), Math.min(ATTEMPT_MS, left));
      let started = false;
      try {
        const res = await deps.fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${decrypt(config.masterKey, key.secret_enc)}`,
          },
          body: JSON.stringify({
            model, messages, max_tokens: 4096, ...(stream ? { stream: true } : {}),
            // Otherwise reasoning can use up the whole token budget and leave an empty answer
            ...(provider === "groq" && model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
          }),
          signal: stream ? AbortSignal.any([abort.signal, stream.signal]) : abort.signal,
        });

        if (res.status === 429) {
          const retry = Number(res.headers.get("retry-after"));
          fail("rate limited", { cooldownMs: Math.min(retry > 0 ? retry : 60, 3600) * 1000 });
          continue;
        }
        if (res.status === 401) { fail("key rejected (401)", { disable: true }); continue; }
        if (res.status === 402) { fail("out of credit (402)", { cooldownMs: 3600_000 }); continue; }
        if (!res.ok) { fail(`HTTP ${res.status}`); break; } // model or provider problem: next route

        let text: string | undefined;
        if (stream) {
          text = await readStream(res, async (d) => { started = true; await stream.onDelta(d); }, () => {
            clearTimeout(timer);
            timer = setTimeout(() => abort.abort(), ATTEMPT_MS);
          });
        } else {
          const data = await res.json() as { choices?: { message?: { content?: string | null } }[] };
          text = data.choices?.[0]?.message?.content?.trim();
        }
        if (!text) { fail("empty answer"); break; }
        db.prepare("UPDATE provider_keys SET last_error = '' WHERE id = ?").run(key.id);
        return text;
      } catch (e) {
        if (stream?.signal.aborted) return null; // the student left; not the provider's fault
        fail(e instanceof Error ? e.name : "network error");
        if (started) return null;
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return null;
}
