import { describe, it, expect } from "vitest";
import { listerIpv4, estVirtuelle, memeSousReseau, detecterIpLocale } from "../lib/reseau.js";

const INTERFACES = {
  "Wi-Fi": [{ family: "IPv4", address: "192.168.1.50", internal: false }],
  "vEthernet (WSL)": [{ family: "IPv4", address: "172.25.144.1", internal: false }],
  "Loopback": [{ family: "IPv4", address: "127.0.0.1", internal: true }],
};

describe("listerIpv4", () => {
  it("liste les IPv4 non internes", () => {
    const res = listerIpv4(INTERFACES).map((c) => c.adresse).sort();
    expect(res).toEqual(["172.25.144.1", "192.168.1.50"]);
  });
});

describe("estVirtuelle", () => {
  it("reconnaît une carte virtuelle par son nom", () => {
    expect(estVirtuelle("vEthernet (WSL)", "192.168.1.50")).toBe(true);
    expect(estVirtuelle("VirtualBox Host-Only", "192.168.56.1")).toBe(true);
  });
  it("reconnaît la plage 172.16/12", () => {
    expect(estVirtuelle("Ethernet", "172.25.144.1")).toBe(true);
    expect(estVirtuelle("Ethernet", "172.32.0.1")).toBe(false);
  });
  it("reconnaît link-local et loopback", () => {
    expect(estVirtuelle("Ethernet", "169.254.10.1")).toBe(true);
    expect(estVirtuelle("Ethernet", "127.0.0.1")).toBe(true);
  });
  it("laisse passer une carte LAN normale", () => {
    expect(estVirtuelle("Wi-Fi", "192.168.1.50")).toBe(false);
    expect(estVirtuelle("Ethernet", "10.0.0.12")).toBe(false);
  });
});

describe("memeSousReseau", () => {
  it("compare le /24", () => {
    expect(memeSousReseau("192.168.1.50", "192.168.1.42")).toBe(true);
    expect(memeSousReseau("192.168.2.50", "192.168.1.42")).toBe(false);
  });
  it("accepte une adresse TV suivie d'un port", () => {
    expect(memeSousReseau("192.168.1.50", "192.168.1.42:5555")).toBe(true);
    expect(memeSousReseau("192.168.2.50", "192.168.1.42:5555")).toBe(false);
  });
});

describe("detecterIpLocale", () => {
  it("respecte l'override lanHost", () => {
    expect(detecterIpLocale({ lanHost: "10.9.9.9", interfaces: INTERFACES })).toBe("10.9.9.9");
  });
  it("choisit l'IP du même sous-réseau que la TV", () => {
    expect(detecterIpLocale({ tvAddress: "192.168.1.42", interfaces: INTERFACES })).toBe("192.168.1.50");
  });
  it("ignore le port de l'adresse TV pour trouver le même sous-réseau", () => {
    expect(detecterIpLocale({ tvAddress: "192.168.1.42:5555", interfaces: INTERFACES })).toBe("192.168.1.50");
  });
  it("ignore les cartes virtuelles quand il n'y a pas de TV", () => {
    expect(detecterIpLocale({ interfaces: INTERFACES })).toBe("192.168.1.50");
  });
  it("préfère 192.168 à 10", () => {
    const ifs = {
      "Ethernet": [{ family: "IPv4", address: "10.0.0.12", internal: false }],
      "Wi-Fi": [{ family: "IPv4", address: "192.168.1.50", internal: false }],
    };
    expect(detecterIpLocale({ interfaces: ifs })).toBe("192.168.1.50");
  });
  it("retombe sur 127.0.0.1 s'il n'y a aucune IP", () => {
    expect(detecterIpLocale({ interfaces: {} })).toBe("127.0.0.1");
  });
});
