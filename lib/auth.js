import { randomBytes, timingSafeEqual } from "node:crypto";

// Génère un token de 32 caractères (24 octets en base64url).
export function genererToken() {
  return randomBytes(24).toString("base64url");
}

// Compare en temps constant pour éviter les attaques par mesure de temps.
export function verifierToken(attendu, fourni) {
  if (typeof attendu !== "string" || typeof fourni !== "string") return false;
  if (attendu.length === 0 || fourni.length === 0) return false;
  const a = Buffer.from(attendu, "utf8");
  const b = Buffer.from(fourni, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
