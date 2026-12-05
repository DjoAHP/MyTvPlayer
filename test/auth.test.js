import { describe, it, expect } from "vitest";
import { genererToken, verifierToken } from "../lib/auth.js";

describe("genererToken", () => {
  it("produit une chaîne de 32 caractères base64url", () => {
    const token = genererToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it("produit des tokens différents à chaque appel", () => {
    expect(genererToken()).not.toBe(genererToken());
  });
});

describe("verifierToken", () => {
  it("accepte un token identique", () => {
    expect(verifierToken("abc123", "abc123")).toBe(true);
  });

  it("refuse un token différent de même longueur", () => {
    expect(verifierToken("abc123", "abc124")).toBe(false);
  });

  it("refuse un token de longueur différente", () => {
    expect(verifierToken("abc123", "abc")).toBe(false);
  });

  it("refuse une entrée vide ou non textuelle", () => {
    expect(verifierToken("abc", "")).toBe(false);
    expect(verifierToken("abc", undefined)).toBe(false);
    expect(verifierToken(null, "abc")).toBe(false);
  });
});
