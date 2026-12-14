// ⟨SLED-ZAKONOV⟩ — vsak zakon pove, kje se je rodil in kje živi.
// Rojstvo = prvi organ po abecedi, kjer se kovanec pojavi.
// Življenje = vsi organi, kjer se pojavlja, urejeni po številu vrstic.
// Namen: namesto da bereš 52 organov, vprašaš sled in ona pove pot.
import type { LeksikonEntry, OrganVisit } from "./leksikonZakonov.js";

export interface SledZakona {
  ime: string;
  vrsta: "zakon" | "pojem";
  rojstvo: string; // organ prve pojavitve
  zivljenje: string[]; // organi po pogostosti, padajoče
  skupno: number;
  razprsenost: number; // v koliko organih živi
}

function steviloVrstic(obisk: OrganVisit): number {
  return obisk.count;
}

export function zgradiSled(vnos: LeksikonEntry): SledZakona {
  const urejeni = [...vnos.obiski].sort((a, b) => steviloVrstic(b) - steviloVrstic(a));
  // Rojstvo = abecedno prvi organ — tam se je kovanec prvič izrekel.
  const poAbecedi = [...vnos.obiski].map((o) => o.organ).sort();
  const rojstvo = poAbecedi[0] ?? "(neznano)";
  return {
    ime: vnos.ime,
    vrsta: vnos.vrsta,
    rojstvo,
    zivljenje: urejeni.map((o) => o.organ),
    skupno: vnos.skupno,
    razprsenost: vnos.obiski.length,
  };
}

export function zgradiSledi(leksikon: readonly LeksikonEntry[]): SledZakona[] {
  return leksikon.map(zgradiSled).sort((a, b) => (a.ime < b.ime ? -1 : a.ime > b.ime ? 1 : 0));
}

// Algoritem iskanja: namesto branja organov vprašaš sled.
// Vhod: ime kovanca (z ali brez oklepajev). Izhod: pot od rojstva do vseh domov.
export function poisciSled(sledi: readonly SledZakona[], ime: string): SledZakona | undefined {
  const golo = ime.trim().replace(/^⟨/, "").replace(/⟩$/, "").trim();
  return sledi.find((s) => s.ime.replace(/^⟨/, "").replace(/⟩$/, "") === golo);
}
