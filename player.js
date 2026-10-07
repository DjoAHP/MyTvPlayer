// ----- Lecteur (page TV) -----
const video = document.getElementById("video");
const accueil = document.getElementById("accueil");
const statut = document.getElementById("statut");
const boutonLire = document.getElementById("lire");
const boiteErreur = document.getElementById("erreur");
const codeAffiche = document.getElementById("codeAffiche");

// Codes interdits côté client (même liste que serveur)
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

function lireCode() {
  let code = localStorage.getItem("code");
  if (!code || !validerCode(code)) {
    code = (prompt("Choisis un code (6+ chars, lettres+chiffres/_/-, ex: salon-2025) :", "salon-2025") || "salon-2025").trim().toLowerCase();
    while (!validerCode(code)) {
      code = (prompt("Code invalide. 6-40 chars, lettres+chiffres/_/-, pas de mots courants (test, admin, etc.) :", "salon-2025") || "salon-2025").trim().toLowerCase();
    }
    localStorage.setItem("code", code);
  }
  return code;
}

let code = lireCode();
codeAffiche.textContent = code;

// dernierId persisté dans localStorage (survit au rechargement)
let dernierId = parseInt(localStorage.getItem("dernierId") || "0", 10);

function sauverDernierId(id) {
  dernierId = id;
  localStorage.setItem("dernierId", String(id));
}

document.getElementById("changerCode").addEventListener("click", () => {
  const nouveau = (prompt("Nouveau code (6+ chars, lettres+chiffres/_/-) :", code) || "").trim().toLowerCase();
  if (nouveau && validerCode(nouveau)) {
    code = nouveau;
    localStorage.setItem("code", code);
    codeAffiche.textContent = code;
    sauverDernierId(0);
  } else if (nouveau) {
    afficherErreur("Code invalide : 6-40 chars, lettres+chiffres/_/-, pas de mots courants.");
  }
});

function afficherErreur(texte) {
  boiteErreur.textContent = texte;
  boiteErreur.classList.remove("cache");
  setTimeout(() => boiteErreur.classList.add("cache"), 10000);
}

async function lancer(url) {
  boiteErreur.classList.add("cache");
  accueil.classList.add("cache");
  video.classList.add("actif");
  video.src = url;
  try {
    await video.play();
    boutonLire.classList.add("cache");
  } catch (e) {
    // Lecture automatique bloquée : on demande un appui sur OK
    boutonLire.classList.remove("cache");
    boutonLire.focus();
  }
}

boutonLire.addEventListener("click", async () => {
  try {
    await video.play();
    boutonLire.classList.add("cache");
  } catch (e) {
    afficherErreur("Impossible de lire cette vidéo (format non supporté ou lien expiré).");
  }
});

// Gestion erreurs vidéo détaillée
video.addEventListener("error", () => {
  const err = video.error;
  let msg = "Erreur de lecture : le lien a peut-être expiré. Renvoie un lien frais depuis le PC.";
  if (err) {
    switch (err.code) {
      case 1: // MEDIA_ERR_ABORTED
        msg = "Lecture annulée.";
        break;
      case 2: // MEDIA_ERR_NETWORK
        msg = "Erreur réseau : le lien a expiré ou est inaccessible. Renvoie un lien frais depuis le PC.";
        break;
      case 3: // MEDIA_ERR_DECODE
        msg = "Erreur de décodage : format vidéo non supporté par la TV (essaie H.264 / AAC).";
        break;
      case 4: // MEDIA_ERR_SRC_NOT_SUPPORTED
        msg = "Format non supporté : la TV ne peut pas lire ce fichier (essaie .mp4 H.264/AAC).";
        break;
    }
  }
  afficherErreur(msg);
  // Remet l'écran d'accueil pour pouvoir renvoyer un lien
  video.classList.remove("actif");
  accueil.classList.remove("cache");
  boutonLire.classList.add("cache");
});

// Polling avec retry exponentiel (max 3 essais)
let essaisEchec = 0;
const MAX_ESSAIS = 3;
const BASE_DELAI = 2000; // 2s de base

async function verifier() {
  try {
    const r = await fetch("/api/lien?code=" + encodeURIComponent(code), { cache: "no-store" });
    if (!r.ok) {
      if (r.status === 429) throw new Error("Rate limited");
      throw new Error("HTTP " + r.status);
    }
    const data = await r.json();
    if (data.url && data.id !== dernierId) {
      sauverDernierId(data.id);
      statut.textContent = "Lecture…";
      essaisEchec = 0; // reset sur succès
      lancer(data.url);
    } else if (!data.url && dernierId === 0) {
      statut.textContent = "En attente d'un lien…";
      essaisEchec = 0;
    }
  } catch (e) {
    essaisEchec++;
    if (essaisEchec >= MAX_ESSAIS) {
      statut.textContent = "Connexion au relais impossible…";
    } else {
      statut.textContent = `Connexion… (essai ${essaisEchec}/${MAX_ESSAIS})`;
      // Backoff : 2s, 4s, 8s
      setTimeout(verifier, BASE_DELAI * Math.pow(2, essaisEchec - 1));
      return;
    }
  }
  // Prochain poll normal (2s)
  setTimeout(verifier, BASE_DELAI);
}

// Démarrage
verifier();

// ----- Télécommande Fire TV (touches directionnelles) -----
document.addEventListener("keydown", (e) => {
  if (!video.classList.contains("actif")) return;
  switch (e.key) {
    case "ArrowRight":
      video.currentTime = Math.min(video.duration, video.currentTime + 10);
      break;
    case "ArrowLeft":
      video.currentTime = Math.max(0, video.currentTime - 10);
      break;
    case "ArrowUp":
      e.preventDefault(); // Évite scroll page
      try {
        if (document.fullscreenElement) {
          document.exitFullscreen();
        } else if (document.documentElement.requestFullscreen) {
          // Sur Silk, requestFullscreen sur document.documentElement marche mieux que sur <video>
          document.documentElement.requestFullscreen();
        } else if (video.requestFullscreen) {
          video.requestFullscreen();
        }
      } catch (err) {
        console.warn("Fullscreen échoué:", err);
      }
      break;
    case "Enter":
    case " ":
      if (document.activeElement === boutonLire) return;
      e.preventDefault();
      if (video.paused) video.play(); else video.pause();
      break;
  }
});

// Navigation focus entre éléments (TV) : ArrowUp/Down sur l'écran d'accueil
document.addEventListener("keydown", (e) => {
  if (video.classList.contains("actif")) return; // Seulement sur l'écran d'accueil
  const focusables = Array.from(document.querySelectorAll("#changerCode, #lire")).filter(el => !el.classList.contains("cache"));
  if (focusables.length === 0) return;
  const idx = focusables.indexOf(document.activeElement);
  if (e.key === "ArrowDown" || e.key === "ArrowRight") {
    e.preventDefault();
    const next = focusables[(idx + 1) % focusables.length];
    next.focus();
  } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
    e.preventDefault();
    const prev = focusables[(idx - 1 + focusables.length) % focusables.length];
    prev.focus();
  }
});

// Recharge propre quand l'appli revient au premier plan
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    essaisEchec = 0;
    verifier();
  }
});

// Focus visible pour la télécommande (style dans CSS aussi)
document.addEventListener("focusin", (e) => {
  if (e.target.matches("button, a, input, textarea")) {
    e.target.classList.add("focus-tv");
  }
});
document.addEventListener("focusout", (e) => {
  e.target.classList.remove("focus-tv");
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
}
