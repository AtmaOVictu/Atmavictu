/**
 * Uganke (quest): igra je pot do cilja; na poti so uganke, dialog glede na odgovor da nagrado.
 *
 * Uganka = poteza v verigi:
 *   uganke: <id> | <vprasanje> | <pravilenOdgovor> | <nagrada> | cilj=<znak>
 * Pravilen odgovor -> poteza nagrada + učinek na celico (npr. z+2, h+3, s+1).
 * Nagrada je odvisna od sistema osebne identifikacije (karakter: znak/poklic celice):
 *   če znak celice == cilj uganke, se nagrada podvoji (z+2 -> z+4).
 * "Iskano delo zunaj" = cilj seje (npr. knjiga/slovar) - zabeleženo v uganki, nagrada ostane ista.
 *
 * Avto-uganke iz canon formul (konstantne): vprasanje = formula, odgovor = eval.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { GENESIS_HASH, hashPoteza, preberiPoteze, type IgraPoteza } from "./igraChain.js";
import { celicePregled } from "./canonPregled.js";
import { evaluirajFormulo } from "./formule.js";
import { normalizirajBesedo, slovarPregled, znakIzImplikacij } from "./slovar.js";
import { nagradaBonus, stanjeIzVerige } from "./simulacija.js";

export interface Uganka {
  id: string;
  vprasanje: string;
  nagrada: string;
  cilj: string | null;
  minLvl: number;
  potrebno: string | null;
  polje: { v: number; s: number } | null;
  odgovorjena: boolean;
  izCanon: boolean;
}

const RE_UGANKA = /^uganke:\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)((?:\s*\|\s*[^|]+)*)\s*$/;
function dodatnaPolja(rep: string): { cilj: string | null; minLvl: number; potrebno: string | null; polje: { v: number; s: number } | null } {
  let cilj: string | null = null;
  let minLvl = 0;
  let potrebno: string | null = null;
  let polje: { v: number; s: number } | null = null;
  for (const del of rep.split("|")) {
    const m = /^\s*(cilj|minLvl|potrebno|polje)=(.*?)\s*$/.exec(del);
    if (!m) continue;
    if (m[1] === "cilj") cilj = m[2] || null;
    else if (m[1] === "minLvl") minLvl = Number(m[2]) || 0;
    else if (m[1] === "potrebno") potrebno = m[2] || null;
    else if (m[1] === "polje") {
      const pm = /^(\d+),(\d+)$/.exec(m[2] ?? "");
      if (pm) polje = { v: Number(pm[1]), s: Number(pm[2]) };
    }
  }
  return { cilj, minLvl, potrebno, polje };
}

export function seznamUgank(root: string): Uganka[] {
  const izVerige = new Map<string, Uganka>();
  const odgovorjene = new Set<string>();
  for (const p of preberiPoteze(root)) {
    const pr = String(p.pravilo ?? "");
    const m = RE_UGANKA.exec(pr);
    if (m) {
      const dod = dodatnaPolja(m[5] ?? "");
      izVerige.set(m[1]!.trim(), {
        id: m[1]!.trim(),
        vprasanje: m[2]!.trim(),
        nagrada: m[4]!.trim(),
        cilj: dod.cilj,
        minLvl: dod.minLvl,
        potrebno: dod.potrebno,
        polje: dod.polje,
        odgovorjena: false,
        izCanon: false,
      });
      continue;
    }
    const nm = /^nagrada:\s*(.+?)\s*\|/.exec(pr);
    if (nm) odgovorjene.add(nm[1]!.trim());
  }
  for (const u of izVerige.values()) u.odgovorjena = odgovorjene.has(u.id);
  return [...izVerige.values()];
}

/** Avto-uganke iz canon formul (samo konstantne, brez spremenljivk). */
export async function ugankeIzCanon(root: string): Promise<Uganka[]> {
  const cp = await celicePregled(root);
  const out: Uganka[] = [];
  for (const c of cp.celice) {
    if (!c.formula) continue;
    try {
      const rezultat = evaluirajFormulo(c.formula, {});
      out.push({
        id: `canon:${c.datoteka}`,
        vprasanje: `${c.formula} = ?`,
        nagrada: "z+2",
        cilj: null,
        minLvl: 0,
        potrebno: null,
        polje: null,
        odgovorjena: false,
        izCanon: true,
      });
      void rezultat;
    } catch {
      // formula ima spremenljivke ali ni konstantna - preskoči
    }
  }
  return out;
}

function dodajPotezo(root: string, pravilo: string): IgraPoteza {
  const poteze = preberiPoteze(root);
  const prev = poteze.length > 0 ? poteze[poteze.length - 1]!.hash : GENESIS_HASH;
  const seq = poteze.length + 1;
  const payload: Record<string, unknown> = {
    seq,
    celice: ["pogoj", "posledica"],
    pravilo,
    occurredAt: `quest:${seq}`,
    previousHash: prev,
  };
  const hash = hashPoteza(prev, payload);
  const entry = { ...payload, hash } as IgraPoteza;
  fs.appendFileSync(path.join(root, "igra.jsonl"), JSON.stringify(entry) + "\n", "utf8");
  return entry;
}

/** Ustvari uganko (poteza v verigi). Pogoji dogodka: minLvl (najmanjše število korakov), potrebno (id prejšnje uganke, ki mora biti odgovorjena). */
export function ustvariUganko(root: string, id: string, vprasanje: string, odgovor: string, nagrada: string, cilj?: string, pogoji?: { minLvl?: number; potrebno?: string | undefined; polje?: { v: number; s: number } | undefined }): IgraPoteza {
  normalizirajBesedo(id.replace(/[^\p{L}\p{N}_-]/gu, "-"));
  if (!vprasanje.trim() || !odgovor.trim() || !nagrada.trim()) throw new Error("uganke: vprasanje, odgovor in nagrada morajo biti neprazni");
  let rep = "";
  if (cilj) rep += ` | cilj=${cilj}`;
  if (pogoji?.minLvl) rep += ` | minLvl=${pogoji.minLvl}`;
  if (pogoji?.potrebno) rep += ` | potrebno=${pogoji.potrebno}`;
  if (pogoji?.polje) rep += ` | polje=${pogoji.polje.v},${pogoji.polje.s}`;
  const pravilo = `uganke: ${id} | ${vprasanje} | ${odgovor} | ${nagrada}${rep}`;
  if ([...pravilo].length > 500) throw new Error("pravilo uganke presega 500 znakov");
  return dodajPotezo(root, pravilo);
}

/** Preveri odgovor in če je pravilen, izplača nagrado (poteza v verigi). Vrne (pravilno, sporočilo). */
export async function odgovoriNaUganko(
  root: string,
  id: string,
  odgovor: string,
  celica?: string,
): Promise<{ pravilno: boolean; sporocilo: string; nagrada: string | null }> {
  const uganke = seznamUgank(root);
  const u = uganke.find((x) => x.id === id);
  if (!u) return { pravilno: false, sporocilo: `uganke '${id}' ni na seznamu`, nagrada: null };
  if (u.odgovorjena) return { pravilno: false, sporocilo: `uganke '${id}' je že odgovorjena`, nagrada: null };
  // dogodek odvisen od predhodnih zahtev: potrebno (mora biti odgovorjena prejšnja) in minLvl (starost/koraki)
  const st = stanjeIzVerige(root);
  if (u.potrebno && !uganke.find((x) => x.id === u.potrebno)?.odgovorjena) {
    return { pravilno: false, sporocilo: `pogoj ni izpolnjen: najprej odgovori na '${u.potrebno}'`, nagrada: null };
  }
  if (u.minLvl > 0 && st.steviloKorakov < u.minLvl) {
    return { pravilno: false, sporocilo: `pogoj ni izpolnjen: potreben lvl ${u.minLvl} (trenutno ${st.steviloKorakov})`, nagrada: null };
  }
  // uganka na poziciji: celica mora stati na zahtevanem polju (v,s)
  if (u.polje) {
    if (!celica) {
      return { pravilno: false, sporocilo: `pogoj ni izpolnjen: uganka je vezana na polje (${u.polje.v},${u.polje.s}) - izberi celico, ki naj stoji tam`, nagrada: null };
    }
    const stC = st.celice[normalizirajBesedo(celica)];
    if (!stC || stC.v !== u.polje.v || stC.c !== u.polje.s) {
      return { pravilno: false, sporocilo: `pogoj ni izpolnjen: uganka zahteva polje (${u.polje.v},${u.polje.s}), celica ${celica} je na (${stC?.v ?? "?"},${stC?.c ?? "?"}) - premakni se tja`, nagrada: null };
    }
  }
  const pravilen = odgovor.trim().toLowerCase();
  // pravilen odgovor najdemo iz verige (uganke poteza vsebuje odgovor)
  const poteze = preberiPoteze(root);
  const raw = poteze.map((p) => String(p.pravilo ?? "")).find((pr) => pr.startsWith(`uganke: ${id} |`));
  const deli = raw ? RE_UGANKA.exec(raw) : null;
  const pravilenOdgovor = deli ? deli[3]!.trim().toLowerCase() : "";
  if (pravilen !== pravilenOdgovor) {
    return { pravilno: false, sporocilo: "napačen odgovor - nagrade ni (poteza se ne zapiše)", nagrada: null };
  }
  // nagrada, po potrebi podvojena glede na osebno identifikacijo (znak celice == cilj)
  let nagrada = u.nagrada;
  if (celica) {
    const stC = st.celice[normalizirajBesedo(celica)];
    if (stC) {
      const bonus = nagradaBonus(stC); // karizma: +floor(karizma/3) na vsako nagrado
      if (bonus > 0) {
        nagrada = nagrada.replace(/(\p{L}+)\+(\d+)/gu, (_m, k: string, n: string) => `${k}+${Number(n) + bonus}`);
      }
    }
  }
  if (celica && u.cilj) {
    try {
      const p = await slovarPregled(root, celica);
      const znak = znakIzImplikacij(p.sovpadljive);
      if (znak === u.cilj) {
        nagrada = nagrada.replace(/(\p{L}+)\+(\d+)/gu, (_m, k: string, n: string) => `${k}+${Number(n) * 2}`);
      }
    } catch {
      // celica brez znaka - nagrada ostane osnovna
    }
  }
  dodajPotezo(root, `nagrada: ${id} | ${nagrada}`);
  let sporocilo = `pravilen odgovor! nagrada: ${nagrada}`;
  if (celica) {
    const m = /^(\p{L}+)\+(\d+)$/u.exec(nagrada);
    if (m) {
      dodajPotezo(root, `nagrada-ucinek: ${celica} ${m[1]!}+${m[2]}`);
      sporocilo += ` (učinek na ${celica}: ${nagrada})`;
    }
  }
  return { pravilno: true, sporocilo, nagrada };
}

/** Število nagrad v verigi (za statistiko seje). */
export function steviloNagrad(root: string): number {
  return preberiPoteze(root).filter((p) => String(p.pravilo ?? "").startsWith("nagrada:")).length;
}

/** Hash seje (determinističen povzetek) - za "cilj seje". */
export function hashSeje(root: string): string {
  const poteze = preberiPoteze(root);
  return createHash("sha256").update(poteze.map((p) => String(p.hash)).join("")).digest("hex");
}
