import { getStore } from "@netlify/blobs";

// Relais : le PC envoie un lien (POST), la TV le récupère (GET).
// Rate-limiting distribué via Netlify Blobs (persiste entre invocations)
// TTL auto sur les entrées Blobs (1h)

const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_REQ_PER_IP = 30;           // 30 req/min par IP
const MAX_REQ_PER_CODE = 10;         // 10 req/min par code
const TTL_SECONDS = 3600;            // 1 heure

const RL_STORE_NAME = "lecteur-tv-ratelimit";

// Codes trop courts / trop courants (blacklist)
const FORBIDDEN_CODES = new Set([
  "test", "demo", "admin", "root", "user", "guest", "tv", "lecteur",
  "djodjo", "salut", "hello", "1234", "12345", "123456", "0000",
  "code", "link", "video", "film", "movie", "stream"
]);

function getClientIp(req) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "unknown";
}

async function checkRateLimit(store, key, max) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  
  // Récupère le compteur existant
  const data = await store.get(key, { type: "json" }) || { count: 0, windowStart: now };
  
  // Nouvelle fenêtre ?
  if (now - data.windowStart > RATE_LIMIT_WINDOW_MS) {
    data.count = 1;
    data.windowStart = now;
  } else {
    data.count++;
  }
  
  // Sauvegarde avec TTL court (2 min > fenêtre 1 min)
  await store.setJSON(key, data, { expirationTtl: 120 });
  
  return data.count <= max;
}

function validateCode(code) {
  if (!code || code.length < 6 || code.length > 40) return false;
  if (!/^[a-z0-9_-]+$/.test(code)) return false;
  if (FORBIDDEN_CODES.has(code)) return false;
  if (!/[a-z]/.test(code) || !/[0-9_-]/.test(code)) return false;
  return true;
}

function validateUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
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

  // Store pour rate-limiting (séparé du store principal)
  const rlStore = getStore(RL_STORE_NAME);

  // Rate-limiting par IP
  if (!await checkRateLimit(rlStore, `ip:${clientIp}`, MAX_REQ_PER_IP)) {
    return Response.json({ error: "Trop de requêtes, réessayez plus tard." }, { status: 429, headers: entetes });
  }

  if (!code) {
    return Response.json({ error: "Code manquant" }, { status: 400, headers: entetes });
  }

  if (!validateCode(code)) {
    return Response.json({ error: "Code invalide (6-40 chars, lettres/chiffres/_/-, pas de mots courants)" }, { status: 400, headers: entetes });
  }

  // Rate-limiting par code
  if (!await checkRateLimit(rlStore, `code:${code}`, MAX_REQ_PER_CODE)) {
    return Response.json({ error: "Trop de requêtes pour ce code, réessayez plus tard." }, { status: 429, headers: entetes });
  }

  // Store principal pour les liens vidéo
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
