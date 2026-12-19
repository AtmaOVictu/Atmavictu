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

import { GENESIS_HASH, hashPoteza, preberiPoteze, type IgraPoteza } from "./igraChain.js";
import { normalizirajBesedo, slovarSeznam } from "./slovar.js";

export const PRAG_ZNANJA = 5;
export const H_MAX = 10;
export const SIMBOLI = ["⊙", "⟡", "∴", "∵", "λ", "π", "∑", "∆", "⊕", "∇"];

export interface CelicaStanje {
  celica: string;
  h: number;
  z: number;
  s: number;
  v: number;
  c: number;
  nadgradnje: number;
}

export interface SimulacijaStanje {
  celice: Record<string, CelicaStanje>;
  steviloKorakov: number;
}

function novaCelica(ime: string): CelicaStanje {
  return { celica: ime, h: H_MAX, z: 0, s: 0, v: 0, c: 0, nadgradnje: 0 };
}

/** Stanje iz replaya verige: zadnji korak zmaga; nahrani/simbol/nadgradi/premik se seštevajo. */
export function stanjeIzVerige(root: string): SimulacijaStanje {
  const st: Record<string, CelicaStanje> = {};
  let korakov = 0;
  const vzami = (ime: string): CelicaStanje => (st[ime] ??= novaCelica(ime));
  for (const p of preberiPoteze(root)) {
    const pr = String(p.pravilo ?? "");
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
      c.h = Math.min(H_MAX, c.h + 2);
      continue;
    }
    m = /^simbol:\s*(.+?)\s+(.+?)\s*$/.exec(pr);
    if (m) {
      vzami(m[1]!.trim()).s += 1;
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

/** En korak simulacije za vse celice; vrne število zapisanih potez. */
export async function korakSimulacije(root: string, seed: string): Promise<{ poteze: number; dogodki: string[] }> {
  const rng = mulberry32(createHash("sha256").update(`korak:${seed}`).digest().readUInt32BE(0));
  const st = stanjeIzVerige(root);
  const celice = await celiceSimulacije(root);
  const dogodki: string[] = [];
  let poteze = 0;
  for (const ime of celice) {
    const c = st.celice[ime] ?? novaCelica(ime);
    const h = Math.max(0, c.h - 1);
    let z = h > 0 ? c.z + 1 : c.z - 1;
    let s = c.s;
    if (z >= PRAG_ZNANJA) {
      s += 1;
      z -= PRAG_ZNANJA;
      const simbol = SIMBOLI[Math.floor(rng() * SIMBOLI.length)]!;
      dodajPotezoSim(root, `simbol: ${ime} ${simbol}`);
      poteze += 1;
      const del = c.nadgradnje + 1;
      const sha = await nadgradiShrambo(root, ime, del, st.steviloKorakov + poteze, simbol);
      dodajPotezoSim(root, `nadgradi: ${ime} del=${del}${sha ? ` sha256=${sha.slice(0, 16)}` : ""}`);
      poteze += 1;
      dogodki.push(`${ime}: simbol ${simbol}, nadgradnja ${del}`);
    }
    dodajPotezoSim(root, `korak: ${ime} h=${h} z=${z} s=${s}`);
    poteze += 1;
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
