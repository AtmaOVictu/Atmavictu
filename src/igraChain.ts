import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Igra "gojišče" (ward: ai stem cells) — preverjanje verige potez in pečata OSNOVE.
 * Brez AI, brez strežnika: samo hash-veriga nad igra.jsonl + pečat LICENSE-OSNOVA.md
 * v LICENSE-MANIFEST (LF-normalizirano, kot wreath).
 */

export interface IgraPravila {
  poteza_rabiti_celice: string[];
  poteza_najvec_celic: number;
  pravilo_najvec_znakov: number;
  veriga_datoteka: string;
  zacetni_hash: string;
  dokaz_mora_biti_v_verigi?: boolean;
}

export interface Osnova {
  osnova: string;
  verzija: number;
  celice: string[];
  pravila: IgraPravila;
}

export interface IgraPoteza {
  seq: number;
  celice: string[];
  pravilo: string;
  occurredAt: string;
  previousHash: string;
  hash: string;
  dokaz?: string[];
}

export interface IgraChainResult {
  status: "PASS" | "FAIL";
  steviloPotez: number;
  zadnjiHash: string | null;
  napake: string[];
}

export interface OsnovaSealResult {
  status: "PASS" | "FAIL" | "NI_V_MANIFESTU" | "MANJKA" | "NI_V_UPORABI";
  sha256: string | null;
}

export const OSNOVA_FILE = "LICENSE-OSNOVA.md";
export const IGRA_CHAIN_FILE = "igra.jsonl";
export const GENESIS_HASH = "0".repeat(64);

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** LF-normalizacija delovnega checkouta — bajti, ki jih veriga objavlja (PADC-66). */
function normalizeLf(text: string): Buffer {
  return Buffer.from(text.replace(/\r\n/g, "\n"), "utf8");
}

/** Kanonični JSON (sortirani ključi, rekurzivno) — enako kot Rust canonical(). */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const keys = Object.keys(value as Record<string, unknown>).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function hashPoteza(previousHash: string, payload: unknown): string {
  return sha256Hex(Buffer.from(previousHash + canonicalJson(payload), "utf8"));
}

/** Prebere LICENSE-OSNOVA.md in izloči strojno berljiv json blok. */
export function loadOsnova(root: string): Osnova {
  const file = path.join(root, OSNOVA_FILE);
  const text = fs.readFileSync(file, "utf8");
  const start = text.indexOf("```json");
  if (start < 0) throw new Error(`${OSNOVA_FILE} nima strojno berljivega json bloka`);
  const rest = text.slice(start + 7);
  const end = rest.indexOf("```");
  if (end < 0) throw new Error(`${OSNOVA_FILE} json blok ni zaprt`);
  return JSON.parse(rest.slice(0, end)) as Osnova;
}

/** Preveri hash-verigo igra.jsonl (vsaka vrstica: hash = sha256(previousHash + kanonicni payload brez hash)). */
export function verifyIgraChain(root: string): IgraChainResult {
  const file = path.join(root, IGRA_CHAIN_FILE);
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return { status: "PASS", steviloPotez: 0, zadnjiHash: null, napake: [] };
  }
  let prev = GENESIS_HASH;
  let count = 0;
  const napake: string[] = [];
  const znaniHashi = new Set<string>();
  for (const [i, line] of text.split("\n").entries()) {
    if (line.trim().length === 0) continue;
    count += 1;
    let row: Record<string, unknown>;
    try {
      row = JSON.parse(line) as Record<string, unknown>;
    } catch (error) {
      napake.push(`igra.jsonl vrstica ${i + 1}: neveljaven JSON (${String(error)})`);
      continue;
    }
    const hash = typeof row.hash === "string" ? row.hash : "";
    const { hash: _omit, ...payload } = row;
    const expect = hashPoteza(prev, payload);
    if (hash !== expect) {
      napake.push(`igra.jsonl vrstica ${i + 1}: hash se ne ujema (pričakovano ${expect.slice(0, 12)}…, dobljeno ${hash.slice(0, 12)}…)`);
    }
    // dokaz reference smejo kazati samo na hash obstoječih potez
    if (Array.isArray(row.dokaz)) {
      for (const d of row.dokaz) {
        if (typeof d === "string" && !znaniHashi.has(d)) {
          napake.push(`igra.jsonl vrstica ${i + 1}: dokaz ${d.slice(0, 12)}… ni hash nobene prejšnje poteze`);
        }
      }
    }
    if (hash) znaniHashi.add(hash);
    prev = hash || expect;
  }
  return {
    status: napake.length === 0 ? "PASS" : "FAIL",
    steviloPotez: count,
    zadnjiHash: count === 0 ? null : prev,
    napake,
  };
}

/** Preveri pečat LICENSE-OSNOVA.md proti LICENSE-MANIFEST (LF-normalizirani bajti). */
export function verifyOsnovaSeal(root: string): OsnovaSealResult {
  const file = path.join(root, OSNOVA_FILE);
  let bytes: Buffer;
  try {
    bytes = normalizeLf(fs.readFileSync(file, "utf8"));
  } catch {
    return { status: "MANJKA", sha256: null };
  }
  const actual = sha256Hex(bytes);
  let manifest: { items?: unknown[] };
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(root, "LICENSE-MANIFEST"), "utf8")) as { items?: unknown[] };
  } catch {
    return { status: "NI_V_MANIFESTU", sha256: actual };
  }
  const slot = (manifest.items ?? []).find(
    (item): item is { path: string; sha256: string } =>
      typeof item === "object" && item !== null && (item as { path?: unknown }).path === OSNOVA_FILE && typeof (item as { sha256?: unknown }).sha256 === "string",
  );
  if (!slot) return { status: "NI_V_MANIFESTU", sha256: actual };
  return { status: slot.sha256.toLowerCase() === actual ? "PASS" : "FAIL", sha256: actual };
}

/** Prebere vse poteze iz igra.jsonl (brez preverjanja verige). */
export function preberiPoteze(root: string): IgraPoteza[] {
  const file = path.join(root, IGRA_CHAIN_FILE);
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const out: IgraPoteza[] = [];
  for (const line of text.split("\n")) {
    if (line.trim().length === 0) continue;
    out.push(JSON.parse(line) as IgraPoteza);
  }
  return out;
}

/** Meta-celice, ki so jih že zapisane poteze dodale igri od znotraj ("nova celica: X"). */
export function metaCelice(root: string): string[] {
  const out: string[] = [];
  for (const p of preberiPoteze(root)) {
    const pravilo = typeof p.pravilo === "string" ? p.pravilo : "";
    if (pravilo.startsWith("nova celica:")) {
      const ime = pravilo.slice("nova celica:".length).trim();
      if (ime.length > 0 && !out.includes(ime)) out.push(ime);
    }
  }
  return out;
}

/** Validacija poteze po pravilih OSNOVE (skupna za dodajPotezo in simulirajPotezo).
 *  Dovoljene celice = zapečatene v OSNOVI + meta-celice, ki so jih prejšnje poteze dodale igri. */
export function validirajPotezo(root: string, celice: string[], pravilo: string, dokaz: string[], znani: string[]): void {
  const osnova = loadOsnova(root);
  const dovoljene = [...osnova.celice, ...metaCelice(root)];
  if (celice.length === 0) throw new Error("poteza potrebuje vsaj eno celico");
  for (const c of celice) {
    if (!dovoljene.includes(c)) throw new Error(`neznana celica '${c}' - ni v ${OSNOVA_FILE} niti med meta-celicami verige`);
  }
  const pravila = osnova.pravila;
  for (const r of pravila.poteza_rabiti_celice ?? []) {
    if (!celice.includes(r)) throw new Error(`poteza mora vsebovati celico '${r}' (pravilo OSNOVE)`);
  }
  const maxC = pravila.poteza_najvec_celic ?? 6;
  if (celice.length > maxC) throw new Error(`preveč celic: ${celice.length} > ${maxC}`);
  const nZnakov = [...pravilo].length;
  const maxZ = pravila.pravilo_najvec_znakov ?? 500;
  if (nZnakov === 0 || nZnakov > maxZ) throw new Error(`pravilo mora imeti 1..${maxZ} znakov (ima ${nZnakov})`);
  if (celice.includes("dokaz") && pravila.dokaz_mora_biti_v_verigi) {
    if (dokaz.length === 0) throw new Error("poteza s celico 'dokaz' potrebuje vsaj en hash obstoječe poteze v verigi");
    const znaniSet = new Set(znani);
    for (const d of dokaz) {
      if (!znaniSet.has(d)) throw new Error(`dokaz '${d}' ni hash nobene poteze v verigi`);
    }
  }
}

export interface SimulacijaPoteze {
  veljavna: boolean;
  napaka: string | null;
  predvidenHash: string | null;
  steviloPotez: number;
}

/** Simulacija "kaj če": validira in izračuna predviden hash, NE zapiše v verigo. */
export function simulirajPotezo(root: string, celice: string[], pravilo: string, dokaz: string[] = []): SimulacijaPoteze {
  const poteze = preberiPoteze(root);
  const znani = poteze.map((p) => p.hash);
  try {
    validirajPotezo(root, celice, pravilo, dokaz, znani);
  } catch (error) {
    return { veljavna: false, napaka: error instanceof Error ? error.message : String(error), predvidenHash: null, steviloPotez: poteze.length };
  }
  const prev = poteze.length > 0 ? poteze[poteze.length - 1]!.hash : GENESIS_HASH;
  const payload: Record<string, unknown> = {
    seq: poteze.length + 1,
    celice,
    pravilo,
    occurredAt: new Date().toISOString(),
    previousHash: prev,
  };
  if (dokaz.length > 0) payload.dokaz = dokaz;
  return { veljavna: true, napaka: null, predvidenHash: hashPoteza(prev, payload), steviloPotez: poteze.length };
}

/**
 * Zapiše novo potezo v igra.jsonl (hash-vezano). Validacija po pravilih OSNOVE,
 * enaka kot v Rust ukazu igra_poteza. Vrne zapisano potezo.
 */
export function dodajPotezo(root: string, celice: string[], pravilo: string, dokaz: string[] = []): IgraPoteza {
  const poteze = preberiPoteze(root);
  const znani = poteze.map((p) => p.hash);
  validirajPotezo(root, celice, pravilo, dokaz, znani);
  const prev = poteze.length > 0 ? poteze[poteze.length - 1]!.hash : GENESIS_HASH;
  const payload: Record<string, unknown> = {
    seq: poteze.length + 1,
    celice,
    pravilo,
    occurredAt: new Date().toISOString(),
    previousHash: prev,
  };
  if (dokaz.length > 0) payload.dokaz = dokaz;
  const hash = hashPoteza(prev, payload);
  const entry = { ...payload, hash } as IgraPoteza;
  fs.appendFileSync(path.join(root, IGRA_CHAIN_FILE), JSON.stringify(entry) + "\n", "utf8");
  return entry;
}

/** Skupni pregled igre za `verify`: veriga potez + pečat OSNOVE.
 *  Če projekt igre ne uporablja (ni igra.jsonl in ni LICENSE-OSNOVA.md), to ni napaka. */
export function verifyIgra(root: string): { ok: boolean; chain: IgraChainResult; seal: OsnovaSealResult; lines: string[] } {
  const chain = verifyIgraChain(root);
  const seal = verifyOsnovaSeal(root);
  const igraFileExists = fs.existsSync(path.join(root, IGRA_CHAIN_FILE));
  const sealStatus = seal.status === "MANJKA" && !igraFileExists ? "NI_V_UPORABI" : seal.status;
  const errors = [...chain.napake];
  if (sealStatus === "FAIL") errors.push(`${OSNOVA_FILE} hash se ne ujema s pečatom v LICENSE-MANIFEST`);
  if (sealStatus === "NI_V_MANIFESTU") errors.push(`${OSNOVA_FILE} ni navedena v LICENSE-MANIFEST`);
  if (sealStatus === "MANJKA") errors.push(`${OSNOVA_FILE} manjka, čeprav igra.jsonl obstaja`);
  const ok = chain.status === "PASS" && (sealStatus === "PASS" || sealStatus === "NI_V_UPORABI");
  const lines = [
    `IGRA VERIGA: ${chain.status} (potez: ${chain.steviloPotez})`,
    sealStatus === "NI_V_UPORABI" ? "OSNOVA PECAT: NI_V_UPORABI (projekt nima igre)" : `OSNOVA PECAT: ${sealStatus}`,
  ];
  return { ok, chain, seal: { status: sealStatus, sha256: seal.sha256 }, lines };
}
