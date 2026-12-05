// ----- Compagnon TV : logique de l'interface -----
const params = new URLSearchParams(location.search);
const tokenEnUrl = params.get("token");
if (tokenEnUrl) {
  localStorage.setItem("companionToken", tokenEnUrl);
  history.replaceState(null, "", location.pathname);
}
const token = localStorage.getItem("companionToken") || "";

const $ = (id) => document.getElementById(id);
const statut = $("statut");
const message = $("message");

function dire(texte, ok) {
  message.textContent = texte;
  message.className = "message " + (ok ? "ok" : "ko");
}

async function api(chemin, options = {}) {
  const r = await fetch(chemin, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const corps = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(corps.error || `HTTP ${r.status}`);
  return corps;
}

async function rafraichirStatut() {
  try {
    const s = await api("/api/status");
    statut.textContent = s.connected
      ? `✅ TV connectée (${s.serial})`
      : "⚠️ TV non connectée";
    statut.className = "statut " + (s.connected ? "ok" : "ko");
    $("dossier").textContent = "Dossier : " + s.mediaDir;
    if ($("chemin-dossier")) $("chemin-dossier").textContent = "Dossier actuel : " + s.mediaDir;
    const ip = $("ip-tv");
    if (ip) {
      const mauvaise = s.lanIp && s.lanIp.startsWith("127.");
      ip.textContent = mauvaise
        ? `⚠️ IP annoncée à la TV : ${s.lanIp} (probablement inaccessible depuis la TV)`
        : `IP annoncée à la TV : ${s.lanIp}`;
      ip.className = "petit" + (mauvaise ? " alerte" : "");
    }
  } catch (e) {
    statut.textContent = "❌ " + e.message;
    statut.className = "statut ko";
  }
}

$("connecter").addEventListener("click", async () => {
  const address = $("adresse").value.trim();
  try {
    const r = await api("/api/connect", { method: "POST", body: JSON.stringify({ address }) });
    dire("Connecté : " + r.serial, true);
    rafraichirStatut();
  } catch (e) { dire(e.message, false); }
});

$("ouvrir-plan").addEventListener("click", () => $("bloc-plan").classList.toggle("cache"));

$("appairer").addEventListener("click", async () => {
  try {
    const r = await api("/api/pair", {
      method: "POST",
      body: JSON.stringify({
        address: $("adresse").value.trim(),
        pairingPort: $("pairPort").value.trim(),
        code: $("pairCode").value.trim(),
      }),
    });
    dire("Appairé : " + r.serial, true);
    rafraichirStatut();
  } catch (e) { dire(e.message, false); }
});

$("envoyer-texte").addEventListener("click", async () => {
  try {
    await api("/api/type", { method: "POST", body: JSON.stringify({ text: $("texte").value }) });
    dire("Texte envoyé.", true);
  } catch (e) { dire(e.message, false); }
});

$("backspace").addEventListener("click", async () => {
  try {
    await api("/api/key", { method: "POST", body: JSON.stringify({ key: "DEL" }) });
  } catch (e) { dire(e.message, false); }
});

document.querySelectorAll("[data-key]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      await api("/api/key", { method: "POST", body: JSON.stringify({ key: btn.dataset.key }) });
    } catch (e) { dire(e.message, false); }
  });
});

$("ouvrir-url").addEventListener("click", async () => {
  try {
    await api("/api/open", { method: "POST", body: JSON.stringify({ url: $("url").value.trim() }) });
    dire("URL ouverte sur la TV.", true);
  } catch (e) { dire(e.message, false); }
});

async function chargerFichiers() {
  const liste = $("fichiers");
  liste.innerHTML = "";
  try {
    const r = await api("/api/files");
    for (const f of r.fichiers) {
      const li = document.createElement("li");
      const bouton = document.createElement("button");
      bouton.textContent = f.relatif;
      bouton.addEventListener("click", async () => {
        try {
          await api("/api/play", { method: "POST", body: JSON.stringify({ file: f.relatif }) });
          dire("Lecture lancée : " + f.nom, true);
        } catch (e) { dire(e.message, false); }
      });
      li.appendChild(bouton);
      liste.appendChild(li);
    }
    if (r.fichiers.length === 0) dire("Aucune vidéo trouvée dans le dossier.", false);
  } catch (e) { dire(e.message, false); }
}

$("rafraichir").addEventListener("click", chargerFichiers);

// Ouvre le sélecteur de dossier natif sur le PC (Windows) et enregistre le choix.
$("choisir-dossier-natif").addEventListener("click", async () => {
  const bouton = $("choisir-dossier-natif");
  bouton.disabled = true;
  dire("En attente de ta sélection dans la fenêtre Windows…", true);
  try {
    const r = await api("/api/pick-folder", { method: "POST" });
    if (r.cancelled) {
      dire("Sélection annulée.", false);
    } else {
      dire("Dossier enregistré : " + r.mediaDir, true);
      rafraichirStatut();
      chargerFichiers();
    }
  } catch (e) {
    if (/Windows|501/.test(e.message)) {
      dire("Sélecteur natif indisponible ici — colle un chemin ci-dessous.", false);
    } else {
      dire(e.message, false);
    }
  } finally {
    bouton.disabled = false;
  }
});

// Enregistre un chemin saisi/colé à la main (secours).
$("enregistrer-chemin").addEventListener("click", async () => {
  const chemin = $("chemin-manuel").value.trim();
  if (!chemin) return;
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ mediaDir: chemin }) });
    dire("Dossier enregistré : " + chemin, true);
    rafraichirStatut();
    chargerFichiers();
  } catch (e) {
    dire(e.message, false);
  }
});

if (!token) {
  statut.textContent = "❌ Token manquant. Rouvre l'URL affichée dans le terminal du compagnon.";
} else {
  rafraichirStatut();
  chargerFichiers();
  setInterval(rafraichirStatut, 5000);
}
