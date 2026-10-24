// ----- Lecteur (page TV) -----
const video = document.getElementById("video");
const accueil = document.getElementById("accueil");
const statut = document.getElementById("statut");
const boutonLire = document.getElementById("lire");
const boiteErreur = document.getElementById("erreur");
const codeAffiche = document.getElementById("codeAffiche");
const controles = document.getElementById("controles");
const tempsActuel = document.getElementById("tempsActuel");
const tempsTotal = document.getElementById("tempsTotal");
const progressionRemplie = document.getElementById("progressionRemplie");
const progressionCurseur = document.getElementById("progressionCurseur");
const barreProgression = document.querySelector(".barre-progression");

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

// ----- Overlay contrôles TV -----
let controlesTimeout = null;
const CONTROLES_DELAI = 3000; // 3s avant masquage

function afficherControles() {
  controles.classList.add("visible");
  clearTimeout(controlesTimeout);
  controlesTimeout = setTimeout(cacherControles, CONTROLES_DELAI);
}

function cacherControles() {
  controles.classList.remove("visible");
}

function majProgression() {
  if (!video.duration) return;
  const pct = (video.currentTime / video.duration) * 100;
  progressionRemplie.style.width = pct + "%";
  progressionCurseur.style.left = pct + "%";
  tempsActuel.textContent = formaterTemps(video.currentTime);
  tempsTotal.textContent = formaterTemps(video.duration);
}

function formaterTemps(sec) {
  if (!isFinite(sec)) return "00:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return (h > 0 ? h + ":" + String(m).padStart(2, "0") : String(m).padStart(2, "0")) + ":" + String(s).padStart(2, "0");
}

// Événements vidéo pour progression
video.addEventListener("timeupdate", majProgression);
video.addEventListener("loadedmetadata", majProgression);

// Clic sur la barre de progression
barreProgression.addEventListener("click", (e) => {
  const rect = barreProgression.getBoundingClientRect();
  const pct = (e.clientX - rect.left) / rect.width;
  video.currentTime = pct * video.duration;
  afficherControles();
});

// Navigation clavier sur la barre de progression
barreProgression.addEventListener("keydown", (e) => {
  if (!video.duration) return;
  const step = video.duration * 0.01; // 1%
  if (e.key === "ArrowRight") {
    e.preventDefault();
    video.currentTime = Math.min(video.duration, video.currentTime + step);
    afficherControles();
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    video.currentTime = Math.max(0, video.currentTime - step);
    afficherControles();
  }
});

// Boutons de l'overlay
controles.querySelectorAll(".ctrl-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const action = btn.dataset.action;
    executerAction(action);
    afficherControles();
  });
});

function executerAction(action) {
  switch (action) {
    case "rewind30":
      video.currentTime = Math.max(0, video.currentTime - 30);
      break;
    case "rewind10":
      video.currentTime = Math.max(0, video.currentTime - 10);
      break;
    case "forward10":
      video.currentTime = Math.min(video.duration, video.currentTime + 10);
      break;
    case "forward30":
      video.currentTime = Math.min(video.duration, video.currentTime + 30);
      break;
    case "playpause":
      if (video.paused) video.play(); else video.pause();
      break;
    case "fullscreen":
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      } else if (video.requestFullscreen) {
        video.requestFullscreen();
      }
      break;
  }
}

// Mise à jour icône play/pause
video.addEventListener("play", () => {
  const btnPlay = controles.querySelector('[data-action="playpause"]');
  btnPlay.textContent = "⏸";
  btnPlay.setAttribute("aria-label", "Pause");
  afficherControles();
});
video.addEventListener("pause", () => {
  const btnPlay = controles.querySelector('[data-action="playpause"]');
  btnPlay.textContent = "▶";
  btnPlay.setAttribute("aria-label", "Lecture");
});
video.addEventListener("ended", () => {
  const btnPlay = controles.querySelector('[data-action="playpause"]');
  btnPlay.textContent = "↻";
  btnPlay.setAttribute("aria-label", "Rejouer");
});

// Afficher contrôles au survol/mouvement sur la vidéo
video.addEventListener("mousemove", afficherControles);
video.addEventListener("touchstart", afficherControles);

// ----- Télécommande Fire TV (touches directionnelles) -----
document.addEventListener("keydown", (e) => {
  if (!video.classList.contains("actif")) return;
  
  // Navigation dans l'overlay si visible
  if (controles.classList.contains("visible")) {
    const focusableBtns = Array.from(controles.querySelectorAll(".ctrl-btn"));
    const idx = focusableBtns.indexOf(document.activeElement);
    
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      if (idx >= 0 && idx < focusableBtns.length - 1) {
        focusableBtns[idx + 1].focus();
      } else if (idx === -1) {
        focusableBtns[0].focus();
      }
      afficherControles();
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      if (idx > 0) {
        focusableBtns[idx - 1].focus();
      } else if (idx === -1) {
        focusableBtns[focusableBtns.length - 1].focus();
      }
      afficherControles();
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      if (document.activeElement.matches(".ctrl-btn")) {
        e.preventDefault();
        document.activeElement.click();
        return;
      }
    }
    if (e.key === "Escape") {
      cacherControles();
      return;
    }
  }
  
  // Contrôles directs (quand overlay pas visible ou pas focus sur bouton)
  switch (e.key) {
    case "ArrowRight":
      video.currentTime = Math.min(video.duration, video.currentTime + 10);
      afficherControles();
      break;
    case "ArrowLeft":
      video.currentTime = Math.max(0, video.currentTime - 10);
      afficherControles();
      break;
    case "ArrowUp":
      e.preventDefault();
      try {
        if (document.fullscreenElement) {
          document.exitFullscreen();
        } else if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen();
        } else if (video.requestFullscreen) {
          video.requestFullscreen();
        }
      } catch (err) {
        console.warn("Fullscreen échoué:", err);
      }
      afficherControles();
      break;
    case "Enter":
    case " ":
      if (document.activeElement === boutonLire) return;
      e.preventDefault();
      if (video.paused) video.play(); else video.pause();
      afficherControles();
      break;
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
  cacherControles();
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
