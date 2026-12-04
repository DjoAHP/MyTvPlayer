import { describe, it, expect } from "vitest";
import { quoterShell, commandeInputText } from "../lib/escape.js";

describe("quoterShell", () => {
  it("entoure d'apostrophes", () => {
    expect(quoterShell("abc")).toBe("'abc'");
  });

  it("gère les espaces", () => {
    expect(quoterShell("a b")).toBe("'a b'");
  });

  it("échappe les apostrophes internes", () => {
    expect(quoterShell("l'ete")).toBe("'l'\\''ete'");
  });

  it("neutralise les métacaractères shell", () => {
    expect(quoterShell("a; rm -rf /")).toBe("'a; rm -rf /'");
  });

  it("gère une chaîne vide", () => {
    expect(quoterShell("")).toBe("''");
  });
});

describe("commandeInputText", () => {
  it("construit la commande complète", () => {
    expect(commandeInputText("hello world")).toBe("input text 'hello world'");
  });

  it("conserve les accents dans la chaîne (best-effort côté device)", () => {
    expect(commandeInputText("café")).toBe("input text 'café'");
  });
});
