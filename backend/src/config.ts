export interface Config {
  masterKey: Buffer;
  adminToken: string;
  publicUrl: string;
  port: number;
  dbPath: string;
  clientIpHeader: string;
  freeDaily: number;
  paidDaily: number;
  freeGlobalDaily: number;
  devicesPerIpPerHour: number;
  customBaseUrl: string;
  lessonsUrl: string;
  nctbUrl: string;
  porio: {
    clientId: string;
    clientSecret: string;
    authorizeUrl: string;
    tokenUrl: string;
    userinfoUrl: string;
  } | null;
}

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env = process.env): Config {
  const int = (name: string, fallback: number) => {
    const raw = env[name];
    if (!raw) return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole number`);
    return n;
  };

  const masterKey = Buffer.from(env.MASTER_KEY ?? "", "base64");
  if (masterKey.length !== 32) throw new Error("MASTER_KEY must be 32 random bytes in base64");
  const adminToken = env.ADMIN_TOKEN ?? "";
  if (adminToken.length < 24) throw new Error("ADMIN_TOKEN must be at least 24 characters");
  const publicUrl = (env.PUBLIC_URL ?? "").replace(/\/+$/, "");
  if (!/^https?:\/\//.test(publicUrl)) throw new Error("PUBLIC_URL must be this server's public address");

  return {
    masterKey,
    adminToken,
    publicUrl,
    port: int("PORT", 8080),
    dbPath: env.DB_PATH || "./data/tutor.db",
    clientIpHeader: env.CLIENT_IP_HEADER ?? "",
    freeDaily: int("FREE_DAILY", 20),
    paidDaily: int("PAID_DAILY", 300),
    freeGlobalDaily: int("FREE_GLOBAL_DAILY", 2000),
    devicesPerIpPerHour: int("DEVICES_PER_IP_PER_HOUR", 60),
    customBaseUrl: (env.CUSTOM_BASE_URL ?? "").replace(/\/+$/, ""),
    lessonsUrl: env.LESSONS_URL ?? "https://porashona.bd/mcp",
    nctbUrl: env.NCTB_URL ?? "https://nctb.gov.bd",
    porio: env.PORIO_CLIENT_ID && env.PORIO_CLIENT_SECRET
      ? {
          clientId: env.PORIO_CLIENT_ID,
          clientSecret: env.PORIO_CLIENT_SECRET,
          authorizeUrl: env.PORIO_AUTHORIZE_URL || "https://porio.bd/o/authorize/",
          tokenUrl: env.PORIO_TOKEN_URL || "https://porio.bd/o/token/",
          userinfoUrl: env.PORIO_USERINFO_URL || "https://porio.bd/o/userinfo/",
        }
      : null,
  };
}
