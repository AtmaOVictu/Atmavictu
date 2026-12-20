/**
 * Simulacija "živih celic": vsaka celica (beseda) ima shrambo (slovar/<beseda>.md),
 * ime je njen original (normalizirana beseda = primarni ključ), zgodovina pa je
 * hash-veriga igra.jsonl - koraki so poteze z LOGIČNO uro (tick:n), zato je simulacija
 * deterministično ponovljiva iz semena in preverljiva z verify (notarsko pravilo).
 *
 * Pravila koraka (pragmatično stilizirano, ne biološko):
 *   h' = max(0, h - 1)                 hrana/raha pada vsak korak
 *   z' = z + 1  če h' > 0, sicer z - 1 znanje raste, če je celica site, sicer pada
 *   če z' >= PRAG: celica dobi simbol (s += 1, z' -= PRAG) in nadgradnjo (nova sekcija v shrambo)
 *   nahrani: <celica> <vir>  ->  h += 2 (celica "poje" vir)
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

import { GENESIS_HASH, canonicalJson, hashPoteza, preberiPoteze, type IgraPoteza } from "./igraChain.js";
import { besedePregled } from "./canonPregled.js";
import { normalizirajBesedo, slovarPregled, slovarSeznam, slovarShrani, znakIzImplikacij } from "./slovar.js";
import { preberiNastavitveIgre } from "./nastavitveIgre.js";

export const PRAG_ZNANJA = 5;
export const H_MAX = 10;
export const CHECKPOINT_K = 25;
export const MAX_CELIC = 50;
export const SIMBOLI = ["⊙", "⟡", "∴", "∵", "λ", "π", "∑", "∆", "⊕", "∇"];
/** Vidno polje: Chebyshev razdalja, na kateri celici še vidijo/požrejo/interagirajo (prostorsko pravilo). */
export const VIDNO_POLJE = 3;

/** Dogodki na polju ob koraku (verjetnost na celico/korak; seeded, deterministično). */
export const DOGODEK_VERJETNOST = 0.25;
export const DOGODKI_POLJA = ["kaplja", "steklo", "uganaka"] as const;

/** Chebyshev razdalja med pozicijama dveh celic na polju (max(|Δv|, |Δs|)). */
export function chebyshev(a: CelicaStanje, b: CelicaStanje): number {
  return Math.max(Math.abs(a.v - b.v), Math.abs(a.c - b.c));
}

/** Ali se celici vidita (sta znotraj vidnega polja)? */
export function vidno(a: CelicaStanje, b: CelicaStanje, polje: number = VIDNO_POLJE): boolean {
  return chebyshev(a, b) <= polje;
}

/** Je celica "senca"? Senca sesa h sosednjih: visoko steklo (>=3, krhkost znanja) ali negativen z. */
export function jeSenca(c: CelicaStanje): boolean {
  return (c.atributi["steklo"] ?? 0) >= 3 || c.z < 0;
}
export const POKLICI: Record<string, string> = {
  "⊙": "vid", "⟡": "prerok", "∴": "sledenje", "∵": "vzrok", "λ": "alkimist",
  "π": "geometer", "∑": "analitik", "∆": "menjavač", "⊕": "vezalec", "∇": "iskalec",
};

/** ATRIBUTI - kaj vse se zbira s točkami na karakter listu (slovensko + angleško ime). */
export const ATRIBUTI: Record<string, string> = {
  moc: "strength (STR)",
  spretnost: "dexterity (DEX) - fleksibilnost",
  konstitucija: "constitution (CON)",
  inteligenca: "intelligence (INT)",
  modrost: "wisdom (WIS)",
  karizma: "charisma (CHA)",
  sreca: "luck",
  vera: "faith",
  spomin: "memory",
  kaplja: "paint drop (barva)",
  steklo: "glass shard (razbito steklo)",
};

export interface CelicaStanje {
  celica: string;
  h: number;
  z: number;
  s: number;
  v: number;
  c: number;
  nadgradnje: number;
  simboli: string[];
  atributi: Record<string, number>;
  vzdevek: string | null;
}

export interface SimulacijaStanje {
  celice: Record<string, CelicaStanje>;
  steviloKorakov: number;
}

function novaCelica(ime: string): CelicaStanje {
  return { celica: ime, h: H_MAX, z: 0, s: 0, v: 0, c: 0, nadgradnje: 0, simboli: [], atributi: {}, vzdevek: null };
}

/** Efektivni H_MAX celice: konstitucija dvigne zgornjo mejo hrane (H_MAX + konstitucija). */
export function hMax(c: CelicaStanje, base: number = H_MAX): number {
  return base + (c.atributi["konstitucija"] ?? 0);
}

/* Modifikatorji atributov: vsak atribut vpliva na potek igre (pravila prehodov), ne samo na točke.
 * prag znanja: inteligenca ga znižuje (pametnejša celica prej zbere simbol): max(1, PRAG - int/2)
 * decay h: prekletstvo znanja (1 + floor(z/10)), modrost ga mehča (-modrost/5),
 *          spretnost pospeši (-1 pri spretnost>=3), steklo ga ostrini (+1 pri steklo>=3)
 * nagrada: karizma daje bonus +floor(karizma/3) na nagrade ugank
 * kocke: sreča >= 3 podvoji met
 * vera: pri požiranju zmanjša izgubo z (2 -> 1)
 * spomin: pogostejši checkpointi (interval = CHECKPOINT_K / (1 + floor(spomin/2)))
 * kaplja: ob simbolu še h + 2 (ustvarjalnost hrani) */
export function pragZnanja(c: CelicaStanje, prag: number = PRAG_ZNANJA): number {
  return Math.max(1, prag - Math.floor((c.atributi["inteligenca"] ?? 0) / 2));
}

export function decayH(c: CelicaStanje): number {
  const z = Math.max(0, c.z);
  const prekletstvo = 1 + Math.floor(z / 10);
  const modrost = Math.floor((c.atributi["modrost"] ?? 0) / 5);
  const spretnost = (c.atributi["spretnost"] ?? 0) >= 3 ? 1 : 0;
  const steklo = (c.atributi["steklo"] ?? 0) >= 3 ? 1 : 0;
  return Math.max(0, prekletstvo - modrost - spretnost + steklo);
}

export function nagradaBonus(c: CelicaStanje): number {
  return Math.floor((c.atributi["karizma"] ?? 0) / 3);
}

export function kockeMnozitelj(c: CelicaStanje): number {
  return (c.atributi["sreca"] ?? 0) >= 3 ? 2 : 1;
}

export function izgubaZPriPoziranju(c: CelicaStanje): number {
  return (c.atributi["vera"] ?? 0) >= 3 ? 1 : 2;
}

export function checkpointInterval(spomin: number, k: number = CHECKPOINT_K): number {
  return Math.max(5, Math.floor(k / (1 + Math.floor(spomin / 2))));
}

/** Uporabi učinek nagrade na celico: h/z/s ali katerikoli atribut (npr. modrost+2). */
export function uporabiUcinke(c: CelicaStanje, kaj: string, koliko: number, base: number = H_MAX): void {
  if (kaj === "h") c.h = Math.min(hMax(c, base), c.h + koliko);
  else if (kaj === "z") c.z += koliko;
  else if (kaj === "s") c.s += koliko;
  else c.atributi[kaj] = (c.atributi[kaj] ?? 0) + koliko;
}

/** Stanje iz replaya verige: zadnji korak zmaga; nahrani/simbol/nadgradi/premik se seštevajo.
 *  Hitra pot: če obstaja checkpoint, začnemo iz njega (stanje je shranjeno v potezi) in
 *  predvajamo samo poteze po njem - O(K) namesto O(n) pri tisočih korakih. */
export function stanjeIzVerige(root: string): SimulacijaStanje {
  const poteze = preberiPoteze(root);
  const ns = preberiNastavitveIgre(root);
  let zacetek = 0;
  let st: Record<string, CelicaStanje> = {};
  let korakov = 0;
  for (let i = poteze.length - 1; i >= 0; i--) {
    const p = poteze[i]!;
    if (String(p.pravilo ?? "").startsWith("checkpoint:")) {
      const shranjeno = (p as unknown as { stanje?: { celice?: Record<string, CelicaStanje>; steviloKorakov?: number } }).stanje;
      if (shranjeno && shranjeno.celice) {
        st = JSON.parse(JSON.stringify(shranjeno.celice)) as Record<string, CelicaStanje>;
        korakov = shranjeno.steviloKorakov ?? 0;
        zacetek = i + 1;
      }
      break;
    }
  }
  const vzami = (ime: string): CelicaStanje => (st[ime] ??= novaCelica(ime));
  for (const p of poteze.slice(zacetek)) {
    const pr = String(p.pravilo ?? "");
    if (pr.startsWith("checkpoint:")) continue;
    let m = /^korak:\s*(.+?)\s+h=(\d+)\s+z=(-?\d+)\s+s=(\d+)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      c.h = Number(m[2]); c.z = Number(m[3]); c.s = Number(m[4]);
      korakov += 1;
      continue;
    }
    m = /^nahrani:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      c.h = Math.min(hMax(c, ns.hMax), c.h + 2);
      continue;
    }
    m = /^pozri:\s*(.+?)\s+požre\s+(.+?)\s*$/.exec(pr);
    if (m) {
      const a = vzami(m[1]!.trim());
      const b = vzami(m[2]!.trim());
      a.h = Math.min(hMax(a, ns.hMax), a.h + 3);
      b.h = Math.max(0, b.h - 4);
      b.z = Math.max(-99, b.z - izgubaZPriPoziranju(b)); // vera >= 3 zmanjša izgubo z
      continue;
    }
    m = /^interakcija:\s*(.+?)\s+(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      // vsaka interakcija nagradi OBE celici (oboje pridobita učinek)
      const a = vzami(m[1]!.trim());
      const b = vzami(m[2]!.trim());
      for (const u of m[3]!.trim().split(/\s+/)) {
        const um = /^(\p{L}+)\+(\d+)$/u.exec(u);
        if (um) {
          uporabiUcinke(a, um[1]!.toLowerCase(), Number(um[2]), ns.hMax);
          uporabiUcinke(b, um[1]!.toLowerCase(), Number(um[2]), ns.hMax);
        }
      }
      continue;
    }
    m = /^senca:\s*(.+?)\s*->\s*(.+?)\s*$/.exec(pr);
    if (m) {
      const a = vzami(m[1]!.trim());
      const b = vzami(m[2]!.trim());
      a.h = Math.min(hMax(a, ns.hMax), a.h + 1); // senca dobi
      b.h = Math.max(0, b.h - 1); // sosed izgubi
      continue;
    }
    m = /^dogodek:\s*(.+?)\s+(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      for (const u of m[3]!.trim().split(/\s+/)) {
        const um = /^(\p{L}+)\+(\d+)$/u.exec(u);
        if (um) uporabiUcinke(c, um[1]!.toLowerCase(), Number(um[2]), ns.hMax);
      }
      continue;
    }
    m = /^simbol:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      c.s += 1;
      c.simboli.push(m[2]!.trim());
      continue;
    }
    m = /^nova celica:\s*(.+?)\s*$/.exec(pr);
    if (m) {
      vzami(m[1]!.trim());
      continue;
    }
    m = /^vzdevek:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      vzami(m[1]!.trim()).vzdevek = m[2]!.trim();
      continue;
    }
    m = /^nadgradi:\s*(.+?)\s+del=(\d+)/.exec(pr);
    if (m) {
      vzami(m[1]!.trim()).nadgradnje = Number(m[2]);
      continue;
    }
    m = /^premik:\s*(.+?)\s+na\s*\((\d+)\s*,\s*(\d+)\)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      c.v = Number(m[2]); c.c = Number(m[3]);
      continue;
    }
    m = /^nagrada-ucinek:\s*(.+?)\s+(\p{L}+)\+(\d+)\s*$/u.exec(pr);
    if (m) {
      uporabiUcinke(vzami(m[1]!.trim()), m[2]!.toLowerCase(), Number(m[3]), ns.hMax);
      continue;
    }
  }
  return { celice: st, steviloKorakov: korakov };
}

/** Celice simulacije: shranjene besede (shrambe) + vse celice, ki se že pojavljajo v verigi. */
export async function celiceSimulacije(root: string): Promise<string[]> {
  const izSlovarja = (await slovarSeznam(root)).datoteke.map((f) => f.replace(/\.md$/, ""));
  const izVerige = Object.keys(stanjeIzVerige(root).celice);
  return [...new Set([...izSlovarja, ...izVerige])].sort();
}

function mulberry32(seedInt: number): () => number {
  let a = seedInt >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zapiše potezo s/z LOGIČNO uro (tick:<seq>) - simulacija je deterministično ponovljiva. */
function dodajPotezoSim(root: string, pravilo: string): IgraPoteza {
  const poteze = preberiPoteze(root);
  const prev = poteze.length > 0 ? poteze[poteze.length - 1]!.hash : GENESIS_HASH;
  const seq = poteze.length + 1;
  const payload: Record<string, unknown> = {
    seq,
    celice: ["pogoj", "posledica"],
    pravilo,
    occurredAt: `tick:${seq}`,
    previousHash: prev,
  };
  const hash = hashPoteza(prev, payload);
  const entry = { ...payload, hash } as IgraPoteza;
  fs.appendFileSync(join(root, "igra.jsonl"), JSON.stringify(entry) + "\n", "utf8");
  return entry;
}

function shrambePot(root: string, celica: string): string | null {
  let w: string;
  try {
    w = normalizirajBesedo(celica);
  } catch {
    return null;
  }
  const rel = `slovar/${w}.md`;
  const absRoot = resolve(root);
  const abs = resolve(absRoot, rel);
  const r = relative(absRoot, abs);
  if (isAbsolute(rel) || r.startsWith("..") || isAbsolute(r)) return null;
  return abs;
}

/** Nadgradi shrambo celice: nova sekcija; vrne sha256 nove vsebine (sledi v verigi). */
async function nadgradiShrambo(root: string, celica: string, del: number, tick: number, znak: string): Promise<string> {
  const pot = shrambePot(root, celica);
  if (!pot) return "";
  let vsebina = "";
  try {
    vsebina = await readFile(pot, "utf8");
  } catch {
    vsebina = `# ${celica}\n`;
  }
  vsebina += `\n## Nadgradnja ${del} (tick ${tick})\n\n- znak: ${znak}\n`;
  await mkdir(dirname(pot), { recursive: true });
  await writeFile(pot, vsebina, "utf8");
  return createHash("sha256").update(vsebina, "utf8").digest("hex");
}

/** Potezni red (initiative) za celice: z + h + razbitje iz semena; deterministično, padajoče. */
export function iniciativa(stanje: SimulacijaStanje, seed: string): Array<[string, number]> {
  return Object.values(stanje.celice)
    .map((c) => {
      const razbitje = createHash("sha256").update(`${seed}:${c.celica}`).digest().readUInt8(0) % 6;
      return [c.celica, c.z + c.h + razbitje] as [string, number];
    })
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** Checkpoint: vsakih CHECKPOINT_K korakov zapišemo celotno stanje v verigo (hitra pot nazaj). */
function dodajCheckpoint(root: string, tick: number, stanje: SimulacijaStanje): IgraPoteza {
  const poteze = preberiPoteze(root);
  const prev = poteze.length > 0 ? poteze[poteze.length - 1]!.hash : GENESIS_HASH;
  const seq = poteze.length + 1;
  const stanjeHash = createHash("sha256").update(canonicalJson(stanje)).digest("hex");
  const payload: Record<string, unknown> = {
    seq,
    celice: ["pogoj", "posledica"],
    pravilo: `checkpoint: tick=${tick} stanjeHash=${stanjeHash.slice(0, 16)}`,
    occurredAt: `tick:${seq}`,
    previousHash: prev,
    stanje,
    stanjeHash,
  };
  const hash = hashPoteza(prev, payload);
  const entry = { ...payload, hash } as IgraPoteza;
  fs.appendFileSync(join(root, "igra.jsonl"), JSON.stringify(entry) + "\n", "utf8");
  return entry;
}

/** Preveri checkpointe: en prehod čez verigo, ob vsakem checkpointu primerja stanjeHash z replayem. */
export function preveriCheckpointe(root: string): { stevilo: number; napake: string[] } {
  const poteze = preberiPoteze(root);
  const ns = preberiNastavitveIgre(root);
  let st: Record<string, CelicaStanje> = {};
  let korakov = 0;
  const vzami = (ime: string): CelicaStanje => (st[ime] ??= novaCelica(ime));
  const napake: string[] = [];
  let stevilo = 0;
  for (const p of poteze) {
    const pr = String(p.pravilo ?? "");
    if (pr.startsWith("checkpoint:")) {
      stevilo += 1;
      const sh = (p as unknown as { stanjeHash?: string }).stanjeHash;
      const dejanski = createHash("sha256").update(canonicalJson({ celice: st, steviloKorakov: korakov })).digest("hex");
      if (sh && sh !== dejanski) napake.push(`checkpoint ${pr}: stanjeHash se ne ujema`);
      continue;
    }
    let m = /^korak:\s*(.+?)\s+h=(\d+)\s+z=(-?\d+)\s+s=(\d+)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      c.h = Number(m[2]); c.z = Number(m[3]); c.s = Number(m[4]);
      korakov += 1;
      continue;
    }
    m = /^nahrani:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) { const c = vzami(m[1]!.trim()); c.h = Math.min(hMax(c, ns.hMax), c.h + 2); continue; }
    m = /^pozri:\s*(.+?)\s+požre\s+(.+?)\s*$/.exec(pr);
    if (m) {
      const a = vzami(m[1]!.trim());
      const b = vzami(m[2]!.trim());
      a.h = Math.min(hMax(a, ns.hMax), a.h + 3);
      b.h = Math.max(0, b.h - 4);
      b.z = Math.max(-99, b.z - izgubaZPriPoziranju(b)); // vera >= 3 zmanjša izgubo z
      continue;
    }
    m = /^interakcija:\s*(.+?)\s+(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      // vsaka interakcija nagradi OBE celici (oboje pridobita učinek)
      const a = vzami(m[1]!.trim());
      const b = vzami(m[2]!.trim());
      for (const u of m[3]!.trim().split(/\s+/)) {
        const um = /^(\p{L}+)\+(\d+)$/u.exec(u);
        if (um) {
          uporabiUcinke(a, um[1]!.toLowerCase(), Number(um[2]), ns.hMax);
          uporabiUcinke(b, um[1]!.toLowerCase(), Number(um[2]), ns.hMax);
        }
      }
      continue;
    }
    m = /^senca:\s*(.+?)\s*->\s*(.+?)\s*$/.exec(pr);
    if (m) {
      const a = vzami(m[1]!.trim());
      const b = vzami(m[2]!.trim());
      a.h = Math.min(hMax(a, ns.hMax), a.h + 1); // senca dobi
      b.h = Math.max(0, b.h - 1); // sosed izgubi
      continue;
    }
    m = /^dogodek:\s*(.+?)\s+(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      const c = vzami(m[1]!.trim());
      for (const u of m[3]!.trim().split(/\s+/)) {
        const um = /^(\p{L}+)\+(\d+)$/u.exec(u);
        if (um) uporabiUcinke(c, um[1]!.toLowerCase(), Number(um[2]), ns.hMax);
      }
      continue;
    }
    m = /^simbol:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) { const c = vzami(m[1]!.trim()); c.s += 1; c.simboli.push(m[2]!.trim()); continue; }
    m = /^nova celica:\s*(.+?)\s*$/.exec(pr);
    if (m) { vzami(m[1]!.trim()); continue; }
    m = /^vzdevek:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) { vzami(m[1]!.trim()).vzdevek = m[2]!.trim(); continue; }
    m = /^nadgradi:\s*(.+?)\s+del=(\d+)/.exec(pr);
    if (m) { vzami(m[1]!.trim()).nadgradnje = Number(m[2]); continue; }
    m = /^premik:\s*(.+?)\s+na\s*\((\d+)\s*,\s*(\d+)\)\s*$/.exec(pr);
    if (m) { const c = vzami(m[1]!.trim()); c.v = Number(m[2]); c.c = Number(m[3]); continue; }
    m = /^nagrada-ucinek:\s*(.+?)\s+(\p{L}+)\+(\d+)\s*$/u.exec(pr);
    if (m) {
      uporabiUcinke(vzami(m[1]!.trim()), m[2]!.toLowerCase(), Number(m[3]), ns.hMax);
    }
  }
  return { stevilo, napake };
}

/** En korak simulacije za vse celice (v poteznem redu initiative); vrne število zapisanih potez. */
export async function korakSimulacije(root: string, seed: string): Promise<{ poteze: number; dogodki: string[] }> {
  const rng = mulberry32(createHash("sha256").update(`korak:${seed}`).digest().readUInt32BE(0));
  const ns = preberiNastavitveIgre(root);
  const st = stanjeIzVerige(root);
  const vrstniRed = iniciativa(st, seed).map(([ime]) => ime);
  const celice = await celiceSimulacije(root);
  const urejene = [...celice].sort((a, b) => vrstniRed.indexOf(a) - vrstniRed.indexOf(b));
  const dogodki: string[] = [];
  let poteze = 0;
  for (const ime of urejene) {
    const c = st.celice[ime] ?? novaCelica(ime);
    const decay = decayH(c); // prekletstvo znanja: več z -> hitrejši padec h (modificirano z atributi)
    let h = Math.max(0, c.h - decay);
    let z = h > 0 ? c.z + 1 : c.z - 1;
    let s = c.s;
    if (z >= pragZnanja(c, ns.pragZnanja)) {
      s += 1;
      z -= pragZnanja(c, ns.pragZnanja);
      if ((c.atributi["kaplja"] ?? 0) >= 3) h = Math.min(hMax(c, ns.hMax), h + 2); // kaplja: ustvarjalnost hrani ob simbolu
      const simbol = SIMBOLI[Math.floor(rng() * SIMBOLI.length)]!;
      dodajPotezoSim(root, `simbol: ${ime} ${simbol}`);
      poteze += 1;
      const del = c.nadgradnje + 1;
      const sha = await nadgradiShrambo(root, ime, del, st.steviloKorakov + poteze, simbol);
      dodajPotezoSim(root, `nadgradi: ${ime} del=${del}${sha ? ` sha256=${sha.slice(0, 16)}` : ""}`);
      poteze += 1;
      dogodki.push(`${ime}: simbol ${simbol}, nadgradnja ${del}`);
      if (s >= SIMBOLI.length) {
        dodajPotezoSim(root, `zmaga: ${ime} (vsi simboli ${SIMBOLI.join("")})`);
        poteze += 1;
        dogodki.push(`ZMAGA: ${ime} je zbrala vse simbole (kroglje)`);
      }
      // samodejno rojevanje: ob dvojnem pragu (s >= 2) celica "rodi" novo celico iz svoje najpogostejše sovpadajoče besede
      const steviloCelic = new Set([...Object.keys(st.celice), ...(await celiceSimulacije(root))]).size;
      if (s >= 2 && steviloCelic < ns.maxCelic) {
        const p = await slovarPregled(root, ime);
        const kandidat = p.sovpadljive[0]?.[0];
        if (kandidat && !(kandidat in st.celice)) {
          try {
            normalizirajBesedo(kandidat);
            dodajPotezoSim(root, `nova celica: ${kandidat}`);
            poteze += 1;
            const pk = await slovarPregled(root, kandidat);
            if (!pk.shranjeno) await slovarShrani(root, kandidat, ` rojena iz '${ime}' (znak ${p.znak ?? "?"})`);
            dogodki.push(`${ime} rodi novo celico: ${kandidat}`);
          } catch {
            // neveljavna beseda za ime celice - preskoči
          }
        }
      }
    }
    dodajPotezoSim(root, `korak: ${ime} h=${h} z=${z} s=${s}`);
    poteze += 1;
    // senca: celica z visokim steklom (>=3) ali negativnim z sesa h sosednjih v vidnem polju (vsaka poteza v verigi)
    if (jeSenca(c)) {
      for (const [drugo, cs] of Object.entries(st.celice)) {
        if (drugo === ime) continue;
        if (vidno(c, cs, ns.vidnoPolje)) {
          dodajPotezoSim(root, `senca: ${ime} -> ${drugo}`);
          poteze += 1;
          dogodki.push(`${ime} (senca) sesa h iz ${drugo} @(${cs.v},${cs.c})`);
        }
      }
    }
    // dogodek na polju (seeded, deterministično za isti seed): kaplja / steklo / uganka na polju
    if (rng() < ns.dogodekVerjetnost) {
      const vrsta = DOGODKI_POLJA[Math.floor(rng() * DOGODKI_POLJA.length)]!;
      if (vrsta === "kaplja") {
        dodajPotezoSim(root, `dogodek: ${ime} kaplja h+3`);
        poteze += 1;
        dogodki.push(`${ime} @(${c.v},${c.c}): zlata kaplja (+h3)`);
      } else if (vrsta === "steklo") {
        dodajPotezoSim(root, `dogodek: ${ime} steklo steklo+1`);
        poteze += 1;
        dogodki.push(`${ime} @(${c.v},${c.c}): del razbitega stekla (+steklo 1)`);
      } else {
        const id = `polje-${c.v}-${c.c}-t${st.steviloKorakov + poteze}`;
        dodajPotezoSim(root, `uganke: ${id} | Kaj nosi znanje naprej? | znanje | z+2 | polje=${c.v},${c.c}`.slice(0, 500));
        poteze += 1;
        dogodki.push(`${ime} @(${c.v},${c.c}): uganka na polju -> quest '${id}'`);
      }
    }
  }
  const noviKoraki = st.steviloKorakov + 1;
  const maxSpomin = Math.max(0, ...Object.values(st.celice).map((x) => x.atributi["spomin"] ?? 0));
  const interval = checkpointInterval(maxSpomin, ns.checkpointK); // spomin: pogostejši checkpointi
  // checkpoint vežemo na zadnji zapisani tick iz verige (ne na ostanek pri deljenju),
  // ker lahko en krog zapiše več korak-potez (več celic) in bi sicer preskočili interval
  let zadnjiTick = 0;
  for (const p of preberiPoteze(root)) {
    const mm = /^checkpoint: tick=(\d+)/.exec(String(p.pravilo ?? ""));
    if (mm) zadnjiTick = Math.max(zadnjiTick, Number(mm[1]));
  }
  if (noviKoraki >= zadnjiTick + interval) {
    dodajCheckpoint(root, noviKoraki, stanjeIzVerige(root));
    poteze += 1;
    dogodki.push(`checkpoint @ tick ${noviKoraki}`);
  }
  return { poteze, dogodki };
}

/** Simuliraj n korakov (deterministično za isti seed). */
export async function simuliraj(root: string, seed: string, n: number): Promise<{ koraki: number; poteze: number; dogodki: string[] }> {
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new Error("n mora biti 1..1000");
  let poteze = 0;
  const dogodki: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await korakSimulacije(root, `${seed}:${i}`);
    poteze += r.poteze;
    dogodki.push(...r.dogodki);
  }
  return { koraki: n, poteze, dogodki };
}

/** Nahrani celico (h += 2). */
export function nahrani(root: string, celica: string, vir: string): IgraPoteza {
  normalizirajBesedo(celica);
  return dodajPotezoSim(root, `nahrani: ${normalizirajBesedo(celica)} ${vir}`.slice(0, 500));
}

/** Celica A požre celico B - samo če so pogoji izpolnjeni (logično, koherentno):
 *   1. A in B obstajata v verigi
 *   2. sta v vidnem polju: Chebyshev(A,B) <= VIDNO_POLJE (prostorsko pravilo)
 *   3. A ima prostor: A.h <= H_MAX - 3 (polna celica ne more požreti)
 *   4. A je močnejša: A.z >= B.z ALI A.moč >= B.moč + 3 (moč omogoči požiranja močnejšega)
 *   5. B ima kaj izgubiti: B.h >= 4
 * Če pogoj ni izpolnjen, poteza NE nastane (veriga ostane nespremenjena).
 * Učinek: A.h += 3, B.h -= 4, B.z -= 2 (skupaj -1: požiranje izgublja energijo). */
export function pozri(root: string, a: string, b: string): IgraPoteza {
  const wa = normalizirajBesedo(a);
  const wb = normalizirajBesedo(b);
  if (wa === wb) throw new Error("celica ne more požreti same sebe");
  const ns = preberiNastavitveIgre(root);
  const st = stanjeIzVerige(root);
  const A = st.celice[wa];
  const B = st.celice[wb];
  if (!A || !B) throw new Error(`obe celici morata obstajati v verigi (manjka: ${!A ? wa : wb})`);
  if (!vidno(A, B, ns.vidnoPolje)) throw new Error(`pogoj ni izpolnjen: ${wa} in ${wb} sta predaleč narazen (Chebyshev ${chebyshev(A, B)} > ${ns.vidnoPolje}) - najprej se premakni bližje`);
  if (A.h > hMax(A, ns.hMax) - 3) throw new Error(`pogoj ni izpolnjen: ${wa} je prepolna (h=${A.h} > ${hMax(A, ns.hMax) - 3}) - počakaj, da se izprazni`);
  const mocA = A.atributi["moc"] ?? 0;
  const mocB = B.atributi["moc"] ?? 0;
  if (A.z < B.z && mocA < mocB + 3) throw new Error(`pogoj ni izpolnjen: ${wa} ima manj znanja (z=${A.z}) kot ${wb} (z=${B.z}) in premalo moči (${mocA} < ${mocB + 3}) - šibkejši ne požre močnejšega`);
  if (B.h < 4) throw new Error(`pogoj ni izpolnjen: ${wb} nima kaj izgubiti (h=${B.h} < 4)`);
  return dodajPotezoSim(root, `pozri: ${wa} požre ${wb}`);
}

/** Celici damo vzdevek (ime je njen original, vzdevek pa iz zgodovine). Zapisano kot poteza v verigi. */
export function vzdevekCelice(root: string, celica: string, ime: string): IgraPoteza {
  const c = normalizirajBesedo(celica);
  const v = normalizirajBesedo(ime);
  if (!v) throw new Error("vzdevek ne sme biti prazen.");
  return dodajPotezoSim(root, `vzdevek: ${c} ${v}`.slice(0, 500));
}

/** Premakni celico na polje (v, s) - poteza v verigi (uporablja Bojišče ob kliku). */
export function premikCelice(root: string, celica: string, v: number, s: number): IgraPoteza {
  const c = normalizirajBesedo(celica);
  if (!Number.isInteger(v) || !Number.isInteger(s) || v < 0 || s < 0) throw new Error("premik: (v,s) morata biti nenegativni celi števili");
  return dodajPotezoSim(root, `premik: ${c} na (${v}, ${s})`.slice(0, 500));
}

/** Interakcija dveh celic: OBE celici dobijta nagrado (učinek se zapiše na obe, npr. "z+1 h+1").
 *  Pogoji: obe celici obstajata v verigi, različni sta, učinek je seznam atribut+N.
 *  Če pogoj ni izpolnjen, poteza NE nastane (veriga ostane nespremenjena). */
export function interakcija(root: string, a: string, b: string, ucinek = "z+1"): IgraPoteza {
  const wa = normalizirajBesedo(a);
  const wb = normalizirajBesedo(b);
  if (wa === wb) throw new Error("celica ne more komunicirati sama s sabo");
  const ns = preberiNastavitveIgre(root);
  const st = stanjeIzVerige(root);
  if (!st.celice[wa]) throw new Error(`celica '${wa}' ne obstaja v verigi`);
  if (!st.celice[wb]) throw new Error(`celica '${wb}' ne obstaja v verigi`);
  const A = st.celice[wa]!;
  const B = st.celice[wb]!;
  if (!vidno(A, B, ns.vidnoPolje)) throw new Error(`pogoj ni izpolnjen: ${wa} in ${wb} sta predaleč narazen (Chebyshev ${chebyshev(A, B)} > ${ns.vidnoPolje}) - najprej se premakni bližje`);
  const deli = ucinek.trim().split(/\s+/).filter(Boolean);
  if (deli.length === 0) throw new Error("učinek ne sme biti prazen (npr. z+1)");
  for (const d of deli) {
    if (!/^(\p{L}+)\+(\d+)$/u.test(d)) throw new Error(`neveljaven učinek '${d}' (pričakovano: atribut+N, npr. z+1 h+1)`);
  }
  return dodajPotezoSim(root, `interakcija: ${wa} ${wb} ${deli.join(" ")}`.slice(0, 500));
}

/** Avtomatska gradnja celic: iz pogostih besed korpusa (>= minZadetkov), največ limit; obstoječe preskoči. */
export async function ustvariAvto(
  root: string,
  limit = 50,
  minZadetkov = 3,
): Promise<{ ustvarjene: string[]; preskocene: number; obravnavane: number }> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error("limit mora biti 1..200");
  if (!Number.isInteger(minZadetkov) || minZadetkov < 1) throw new Error("minZadetkov mora biti >= 1");
  const b = await besedePregled(root);
  const kandidati = b.top.filter(([, n]) => n >= minZadetkov).slice(0, limit);
  const ustvarjene: string[] = [];
  let preskocene = 0;
  for (const [w] of kandidati) {
    try {
      normalizirajBesedo(w);
    } catch {
      continue;
    }
    const p = await slovarPregled(root, w);
    if (p.shranjeno) {
      preskocene += 1;
      continue;
    }
    await slovarShrani(root, w, `avtomatsko ustvarjena celica (pojavitev v korpusu: ${p.steviloZadetrov}×)`);
    ustvarjene.push(w);
  }
  return { ustvarjene, preskocene, obravnavane: kandidati.length };
}

export interface Karakter {
  celica: string;
  ime: string;
  titula: string | null;
  rod: string;
  poklic: string;
  starost: number;
  simboli: string[];
  atributi: Record<string, number>;
  vzdevek: string | null;
  lvl: number;
}

/** Karakterji celic: ime = original, titula/rod iz znaka (implikacije), poklic iz prvega simbola, starost = koraki. */
export function karakterji(stanje: SimulacijaStanje, znaki: Record<string, string | null>): Karakter[] {
  return Object.values(stanje.celice)
    .map((c) => {
      const titula = znaki[c.celica] ?? null;
      return {
        celica: c.celica,
        ime: c.vzdevek ?? c.celica,
        vzdevek: c.vzdevek,
        titula,
        rod: titula ? `rod ${titula}` : "brez roda",
        poklic: c.simboli[0] ? (POKLICI[c.simboli[0]] ?? "učenjak") : "učenjak",
        starost: stanje.steviloKorakov,
        simboli: [...c.simboli],
        atributi: { ...c.atributi },
        lvl: stanje.steviloKorakov,
      };
    })
    .sort((a, b) => b.starost - a.starost || (a.ime < b.ime ? -1 : 1));
}

/** Znak za vsako besedo iz implikacij (slovar). */
export async function znakiZaCelice(root: string, celice: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const c of celice) {
    try {
      const p = await slovarPregled(root, c);
      out[c] = znakIzImplikacij(p.sovpadljive);
    } catch {
      out[c] = null;
    }
  }
  return out;
}

/** Ustvari več shrambe naenkrat (slovar/<beseda>.md za vsako besedo); obstoječe preskoči. */
export async function ustvariCelice(
  root: string,
  besede: string[],
  opis: string,
): Promise<{ ustvarjene: string[]; preskocene: string[] }> {
  const ustvarjene: string[] = [];
  const preskocene: string[] = [];
  for (const b of besede) {
    const w = normalizirajBesedo(b);
    const p = await slovarPregled(root, w);
    if (p.shranjeno) {
      preskocene.push(w);
      continue;
    }
    await slovarShrani(root, w, opis);
    ustvarjene.push(w);
  }
  return { ustvarjene, preskocene };
}
