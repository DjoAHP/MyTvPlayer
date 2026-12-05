// Sélection de l'adresse IP locale à annoncer à la Fire TV.
import { networkInterfaces } from "node:os";

// Noms de cartes réseau virtuelles (Windows / Linux).
const NOMS_VIRTUELS = /(vEthernet|VirtualBox|VMware|Hyper-V|WSL|docker|br-|Loopback|Virtual)/i;

// Convertit "a.b.c.d" en entier 32 bits non signé, ou null si invalide.
function ipVersEntier(ip) {
  const parts = String(ip).split(".").map(Number);
  if (parts.length !== 4) return null;
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

// Vrai si la carte est virtuelle (par nom) ou l'IP dans une plage non routable.
export function estVirtuelle(nom, adresse) {
  if (NOMS_VIRTUELS.test(String(nom))) return true;
  const n = ipVersEntier(adresse);
  if (n === null) return true;
  const a = (n >>> 24) & 255;
  const b = (n >>> 16) & 255;
  if (a === 10) return false;
  if (a === 192 && b === 168) return false;
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 169 && b === 254) return true; // link-local
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 127) return true; // loopback
  return false;
}

// Liste les IPv4 non internes : [{ nom, adresse }].
export function listerIpv4(interfaces = networkInterfaces()) {
  const res = [];
  for (const nom of Object.keys(interfaces)) {
    for (const net of interfaces[nom] || []) {
      const v4 = net.family === "IPv4" || net.family === 4;
      if (v4 && !net.internal) res.push({ nom, adresse: net.address });
    }
  }
  return res;
}

// Retire un éventuel suffixe ":port" (ex. "192.168.1.79:5555" -> "192.168.1.79").
function sansPort(adresse) {
  return String(adresse).trim().split(":")[0];
}

// Vrai si deux IPv4 partagent le même /24 (accepte une adresse suivie d'un ":port").
export function memeSousReseau(ip, cible) {
  const a = ipVersEntier(sansPort(ip));
  const b = ipVersEntier(sansPort(cible));
  if (a === null || b === null) return false;
  return (a & 0xffffff00) === (b & 0xffffff00);
}

function rangPreference(adresse) {
  if (adresse.startsWith("192.168.")) return 0;
  if (adresse.startsWith("10.")) return 1;
  return 2;
}

// Choisit l'IP à annoncer à la TV.
export function detecterIpLocale({ tvAddress = null, lanHost = null, interfaces = networkInterfaces() } = {}) {
  if (lanHost && String(lanHost).trim()) return String(lanHost).trim();

  const candidats = listerIpv4(interfaces);

  if (tvAddress) {
    const proche = candidats.find((c) => memeSousReseau(c.adresse, tvAddress));
    if (proche) return proche.adresse;
  }

  const nonVirtuelles = candidats.filter((c) => !estVirtuelle(c.nom, c.adresse));
  const pool = nonVirtuelles.length ? nonVirtuelles : candidats;
  if (pool.length) {
    return pool
      .slice()
      .sort((x, y) => rangPreference(x.adresse) - rangPreference(y.adresse))[0].adresse;
  }
  return "127.0.0.1";
}
