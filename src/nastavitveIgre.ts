/**
 * Nastavitve igre na projektu: <projectRoot>/nastavitve.json (lokalno, samo projekt).
 * Privzete vrednosti so konstante igre; katerokoli znanje lahko prepišeš prek CLI
 * `nastavitve <root> [kljuc=vrednost ...]` ali GUI (Nastavitve).
 */
import fs from "node:fs";
import path from "node:path";

// Privzete vrednosti so iste kot konstante v simulacija.ts (podvojene, da ni krožnega importa).
export interface NastavitveIgre {
  pragZnanja: number;
  vidnoPolje: number;
  dogodekVerjetnost: number;
  hMax: number;
  maxCelic: number;
  checkpointK: number;
  autoIntervalMs: number;
  vrstic: number;
  stolpcev: number;
}

export const PRIVZETE_NASTAVITVE: NastavitveIgre = {
  pragZnanja: 5,
  vidnoPolje: 3,
  dogodekVerjetnost: 0.25,
  hMax: 10,
  maxCelic: 50,
  checkpointK: 25,
  autoIntervalMs: 400,
  vrstic: 8,
  stolpcev: 12,
};

export const DOVOLJENI_KLJUCI: (keyof NastavitveIgre)[] = [
  "pragZnanja",
  "vidnoPolje",
  "dogodekVerjetnost",
  "hMax",
  "maxCelic",
  "checkpointK",
  "autoIntervalMs",
  "vrstic",
  "stolpcev",
];

export function getNastavitveIgrePath(root: string): string {
  return path.join(root, "nastavitve.json");
}

/** Preberi nastavitve igre; manjkajoče dopolni s privzetimi. Neveljaven JSON -> privzete (in opozorilo). */
export function preberiNastavitveIgre(root: string): NastavitveIgre {
  const p = getNastavitveIgrePath(root);
  let delno: Partial<NastavitveIgre> = {};
  try {
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
      for (const k of DOVOLJENI_KLJUCI) {
        if (typeof raw[k] === "number" && Number.isFinite(raw[k] as number)) {
          (delno as Record<string, number>)[k] = raw[k] as number;
        }
      }
    }
  } catch {
    // pokvarjen JSON -> privzete vrednosti
  }
  const n = { ...PRIVZETE_NASTAVITVE, ...delno };
  // varnostne meje
  n.pragZnanja = Math.max(1, Math.floor(n.pragZnanja));
  n.vidnoPolje = Math.max(0, Math.floor(n.vidnoPolje));
  n.dogodekVerjetnost = Math.min(1, Math.max(0, n.dogodekVerjetnost));
  n.hMax = Math.max(1, Math.floor(n.hMax));
  n.maxCelic = Math.max(1, Math.floor(n.maxCelic));
  n.checkpointK = Math.max(5, Math.floor(n.checkpointK));
  n.autoIntervalMs = Math.max(50, Math.floor(n.autoIntervalMs));
  n.vrstic = Math.max(4, Math.min(30, Math.floor(n.vrstic)));
  n.stolpcev = Math.max(4, Math.min(40, Math.floor(n.stolpcev)));
  return n;
}

/** Shrani (delne) nastavitve; vrne prebrane nastavitve po shranitvi. */
export function shraniNastavitveIgre(root: string, delno: Partial<NastavitveIgre>): NastavitveIgre {
  const trenutne = preberiNastavitveIgre(root);
  const zdruzeno: NastavitveIgre = { ...trenutne };
  for (const k of DOVOLJENI_KLJUCI) {
    const v = delno[k];
    if (typeof v === "number" && Number.isFinite(v)) (zdruzeno as unknown as Record<string, number>)[k] = v;
  }
  fs.writeFileSync(getNastavitveIgrePath(root), JSON.stringify(zdruzeno, null, 2) + "\n", "utf8");
  return preberiNastavitveIgre(root);
}
