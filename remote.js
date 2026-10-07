// ----- Télécommande (page PC) -----
const champCode = document.getElementById("code");
const champLien = document.getElementById("lien");
const message = document.getElementById("message");
const form = document.getElementById("formulaire");

// Codes interdits (même liste que serveur)
const FORBIDDEN_CODES = new Set([
  "test", "demo", "admin", "root", "user", "guest", "tv", "lecteur",
  "djodjo", "salut", "hello", "1234", "12345", "123456", "0000",
  "code", "link", "video", "film", "movie", "stream"
]);

function validerCode(code) {
  if (!code || code.length < 6 || code.length > 40) return false;
  if (!/^[a-z0-9_-]+$/.test(code)) return false;
  if (FORBIDDEN_CODES.has(code)) return false;
  if (!/[a-z]/.test(code) || !/[0-9_-]/.test(code)) return false;
  return true;
}

function validerUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    return true;
  } catch {
    return false;
  }
}

champCode.value = localStorage.getItem("code") || "";

function dire(texte, ok) {
  message.textContent = texte;
  message.className = "message " + (ok ? "ok" : "ko");
}

async function envoyer(url) {
  const code = champCode.value.trim().toLowerCase();
  if (!code) return dire("Indique un code (le même que sur la TV).", false);
  if (!validerCode(code)) return dire("Code invalide : 6-40 chars, lettres+chiffres/_/-, pas de mots courants.", false);
  localStorage.setItem("code", code);

  if (url && !validerUrl(url)) {
    return dire("Lien invalide : doit être https:// sans identifiants dans l'URL.", false);
  }

  try {
    const r = await fetch("/api/lien?code=" + encodeURIComponent(code), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ error: "Erreur serveur" }));
      throw new Error(err.error || "HTTP " + r.status);
    }
    dire(url ? "Envoyé ! La TV va lancer la vidéo." : "Lien effacé.", true);
  } catch (e) {
    dire("Échec de l'envoi : " + e.message, false);
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const url = champLien.value.trim();
  if (!url) return dire("Colle un lien vidéo.", false);
  if (!/^https?:\/\//i.test(url)) return dire("Le lien doit commencer par https://", false);
  if (url.startsWith("http://")) return dire("Les liens http:// ne passent pas sur une page https. Il faut un lien https://", false);
  envoyer(url);
});

document.getElementById("vider").addEventListener("click", () => {
  champLien.value = "";
  envoyer("");
});

// Validation en temps réel du code
champCode.addEventListener("input", () => {
  const v = champCode.value.trim().toLowerCase();
  champCode.setCustomValidity(v && !validerCode(v) ? "Code invalide" : "");
});

// Validation en temps réel du lien
champLien.addEventListener("input", () => {
  const v = champLien.value.trim();
  champLien.setCustomValidity(v && !validerUrl(v) ? "Lien https:// invalide" : "");
});
