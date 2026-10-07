import { getStore } from "@netlify/blobs";

// Relais : le PC envoie un lien (POST), la TV le récupère (GET).
// Rate-limiting simple en mémoire (par IP + par code)
// TTL auto sur les entrées Blobs (1h)

const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_REQ_PER_IP = 30;           // 30 req/min par IP
const MAX_REQ_PER_CODE = 10;         // 10 req/min par code
const TTL_SECONDS = 3600;            // 1 heure

const ipCounts = new Map();     // ip -> { count, windowStart }
const codeCounts = new Map();   // code -> { count, windowStart }

// Codes trop courts / trop courants (blacklist)
const FORBIDDEN_CODES = new Set([
  "test", "demo", "admin", "root", "user", "guest", "tv", "lecteur",
  "djodjo", "salut", "hello", "1234", "12345", "123456", "0000",
  "code", "link", "video", "film", "movie", "stream"
]);

function getClientIp(req) {
  // Netlify injecte x-forwarded-for
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "unknown";
}

function checkRateLimit(key, map, max) {
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    map.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count++;
  return true;
}

function validateCode(code) {
  if (!code || code.length < 6 || code.length > 40) return false;
  if (!/^[a-z0-9_-]+$/.test(code)) return false;
  if (FORBIDDEN_CODES.has(code)) return false;
  // Au moins 1 lettre + 1 chiffre ou tiret/underscore (évite "aaaaaa")
  if (!/[a-z]/.test(code) || !/[0-9_-]/.test(code)) return false;
  return true;
}

function validateUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    // Rejette userinfo (https://user:pass@host ou https://evil@legit.com)
    if (u.username || u.password) return false;
    return true;
  } catch {
    return false;
  }
}

export default async (req) => {
  const params = new URL(req.url).searchParams;
  const rawCode = params.get("code") || "";
  const code = rawCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);

  const clientIp = getClientIp(req);
  const entetes = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  };

  // Rate-limiting par IP (toutes routes)
  if (!checkRateLimit(clientIp, ipCounts, MAX_REQ_PER_IP)) {
    return Response.json({ error: "Trop de requêtes, réessayez plus tard." }, { status: 429, headers: entetes });
  }

  if (!code) {
    return Response.json({ error: "Code manquant" }, { status: 400, headers: entetes });
  }

  if (!validateCode(code)) {
    return Response.json({ error: "Code invalide (6-40 chars, lettres/chiffres/_/-, pas de mots courants)" }, { status: 400, headers: entetes });
  }

  // Rate-limiting par code (POST + GET combinés)
  if (!checkRateLimit(code, codeCounts, MAX_REQ_PER_CODE)) {
    return Response.json({ error: "Trop de requêtes pour ce code, réessayez plus tard." }, { status: 429, headers: entetes });
  }

  const store = getStore("lecteur-tv");

  if (req.method === "POST") {
    let corps;
    try {
      corps = await req.json();
    } catch {
      return Response.json({ error: "JSON invalide" }, { status: 400, headers: entetes });
    }
    const url = typeof corps.url === "string" ? corps.url.trim() : "";
    if (url && !validateUrl(url)) {
      return Response.json({ error: "Lien https:// valide requis (pas de userinfo, pas de http://)" }, { status: 400, headers: entetes });
    }
    // TTL auto : l'entrée expire dans Netlify Blobs après 1h
    await store.setJSON(code, { url, id: Date.now() }, { expirationTtl: TTL_SECONDS });
    return Response.json({ ok: true }, { headers: entetes });
  }

  // GET
  const data = await store.get(code, { type: "json" });
  return Response.json(data || { url: "", id: 0 }, { headers: entetes });
};

export const config = { path: "/api/lien" };
