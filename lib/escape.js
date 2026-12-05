// Quote un argument pour le shell du device Android.
// On entoure d'apostrophes et on échappe toute apostrophe interne.
export function quoterShell(arg) {
  return "'" + String(arg).replace(/'/g, "'\\''") + "'";
}

// Commande envoyée à `adb shell` pour écrire du texte dans le champ actif.
// Elle est transmise en UNE seule chaîne (voir lib/adb.js) pour que le shell
// du device la reçoive telle quelle.
export function commandeInputText(texte) {
  return "input text " + quoterShell(texte);
}
