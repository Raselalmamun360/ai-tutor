import type { Config } from "./config.ts";

export interface PorioProfile { sub: string; name: string; email: string }

/** Swaps Porio's authorization code for the user's profile. Porio's tokens are not kept. */
export async function fetchPorioProfile(
  porio: NonNullable<Config["porio"]>, redirectUri: string,
  code: string, verifier: string, fetchFn: typeof fetch,
): Promise<PorioProfile> {
  const basic = Buffer.from(
    `${encodeURIComponent(porio.clientId)}:${encodeURIComponent(porio.clientSecret)}`).toString("base64");
  const tokenRes = await fetchFn(porio.tokenUrl, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier,
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) throw new Error(`Porio token endpoint returned ${tokenRes.status}`);
  const { access_token } = await tokenRes.json() as { access_token?: string };
  if (!access_token) throw new Error("Porio returned no access token");

  const infoRes = await fetchFn(porio.userinfoUrl, {
    headers: { Authorization: `Bearer ${access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!infoRes.ok) throw new Error(`Porio userinfo endpoint returned ${infoRes.status}`);
  const info = await infoRes.json() as Record<string, unknown>;
  if (!info.sub) throw new Error("Porio userinfo has no sub");
  return { sub: String(info.sub), name: String(info.name ?? ""), email: String(info.email ?? "") };
}
