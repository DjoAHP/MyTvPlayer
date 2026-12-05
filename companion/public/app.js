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

let cheminCourant = null;
let parentCourant = null;

async function ouvrirDossier(chemin) {
  const liste = $("sous-dossiers");
  if (liste) liste.innerHTML = "";
  try {
    const q = chemin ? "?path=" + encodeURIComponent(chemin) : "";
    const r = await api("/api/browse" + q);
    cheminCourant = r.chemin;
    parentCourant = r.parent;
    $("chemin-dossier").textContent = r.chemin;
    $("dossier-parent").disabled = !r.parent;
    for (const d of r.dossiers) {
      const li = document.createElement("li");
      const bouton = document.createElement("button");
      const pluriel = d.nbVideos > 1 ? "s" : "";
      bouton.textContent = `${d.nom}  (${d.nbVideos} vidéo${pluriel})`;
      bouton.addEventListener("click", () => ouvrirDossier(d.chemin));
      li.appendChild(bouton);
      liste.appendChild(li);
    }
    if (r.dossiers.length === 0) dire("Aucun sous-dossier ici.", false);
  } catch (e) {
    dire(e.message, false);
  }
}

$("dossier-parent").addEventListener("click", () => {
  if (parentCourant) ouvrirDossier(parentCourant);
});

$("choisir-dossier").addEventListener("click", async () => {
  if (!cheminCourant) return;
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ mediaDir: cheminCourant }) });
    dire("Dossier enregistré : " + cheminCourant, true);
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
  ouvrirDossier();
  setInterval(rafraichirStatut, 5000);
}
