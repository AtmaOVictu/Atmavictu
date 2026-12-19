import { readdir, readFile, stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

/**
 * Pregled projekta za python (tkinter) okna prek CLI ukazov.
 * Enaka logika kot Rust ukazi v src-tauri: canon branje, besede, celice, drevo, iskanje.
 * Samo branje projekta; pisanje poteze ostane v igraChain (hash-vezano).
 */

export interface DrevoVozlisce {
  ime: string;
  pot: string;
  vrsta: "mapa" | "datoteka";
  velikost?: number;
  otroci?: DrevoVozlisce[];
  globinaPresecena?: boolean;
}

export interface DrevoPregled {
  drevo: DrevoVozlisce;
  presekano: boolean;
  steviloVozlisc: number;
}

export interface DatotekaVsebina {
  pot: string;
  velikost: number;
  vsebina: string;
  binarna: boolean;
  presekano: boolean;
  sporocilo: string | null;
}

export interface CelicaZnanja {
  datoteka: string;
  naslov: string;
  opis: string;
  formula: string;
  vrstic: number;
  kljucneBesede: Array<[string, number]>;
}

export interface CelicePregled {
  celice: CelicaZnanja[];
  stevilo: number;
}

export interface BesedePregled {
  skupajBesed: number;
  unikatnih: number;
  top: Array<[string, number]>;
  zadetki: Array<[string, number]>;
  vrstice: Array<{ datoteka: string; vrstica: number; predogled: string }>;
  vsehZadetkov: number;
  prikazanihZadetkov: number;
  vsehVrstic: number;
  prikazanihVrstic: number;
  presekano: boolean;
  datotekPrebranih: number;
  datotekPresekanih: number;
}

export interface ZadetekIskanja {
  vir: string;
  pot: string;
  predogled: string;
}

const MAX_DATOTEK_BRANJE = 2000;
const MAX_BAJTOV_DATOTEKE = 1_000_000;
const MAX_DREVO_VOZLISCEV = 5000;
const SKIP_DIRS = new Set([".git", "node_modules", "target", "__pycache__"]);

function jeVarnostnoIgnoriranaMapa(ime: string): boolean {
  return SKIP_DIRS.has(ime) || ime.startsWith(".wt");
}

/** Poišče canon mapo: najprej <root>/canon, potem navzgor po starših mapah (kot Rust find_canon). */
export async function najdiCanonKoren(root: string): Promise<string> {
  let dir = resolve(root);
  for (;;) {
    const candidate = join(dir, "canon");
    try {
      const s = await stat(candidate);
      if (s.isDirectory()) return candidate;
    } catch {
      // ni mape canon tukaj, pojdi navzgor
    }
    const parent = resolve(dir, "..");
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error("canon directory not found");
}

/** Seznam canon datotek (rekurzivno, relativne poti s /, urejeno). */
export async function listCanon(root: string): Promise<string[]> {
  const canonRoot = await najdiCanonKoren(root);
  const out: string[] = [];
  const walk = async (dir: string, rel: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      const childRel = rel.length === 0 ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) {
        if (jeVarnostnoIgnoriranaMapa(e.name)) continue;
        await walk(join(dir, e.name), childRel);
      } else if (e.isFile()) {
        out.push(childRel);
      }
    }
  };
  await walk(canonRoot, "");
  return out;
}

function zavrniIzhodIzKorena(root: string, rel: string): string {
  const absRoot = resolve(root);
  const abs = resolve(absRoot, rel);
  if (abs !== absRoot && !abs.startsWith(absRoot + sep)) {
    throw new Error("Path escapes project root");
  }
  return abs;
}

/** Varno branje katerekoli projektne datoteke (za okna za branje dokumentov). */
export async function beriDatoteko(root: string, rel: string): Promise<DatotekaVsebina> {
  const abs = zavrniIzhodIzKorena(root, rel);
  const s = await stat(abs);
  if (s.isDirectory()) throw new Error("podana pot je mapa, ne datoteka");
  const velikost = s.size;
  const bytes = await readFile(abs);
  const binarna = bytes.subarray(0, 8192).includes(0);
  if (velikost > MAX_BAJTOV_DATOTEKE) {
    return { pot: rel, velikost, vsebina: "", binarna: false, presekano: true, sporocilo: "datoteka vecja od 1 MB - vsebina ni prebrana" };
  }
  const vsebina = binarna ? "" : bytes.toString("utf8");
  return { pot: rel, velikost, vsebina, binarna, presekano: false, sporocilo: null };
}

/** Razbije vrstico na besede: zaporedja črk (dolžina >= 2), male črke. */
export function tokeniziraj(vrstica: string): string[] {
  const matches = vrstica.match(/[\p{L}]+/gu) ?? [];
  return matches.map((w) => w.toLowerCase()).filter((w) => [...w].length >= 2);
}

/** Zbiranje in luščenje besed iz canon datotek: VSE besede/zadetki/vrstice (limit samo na zahtevo). */
export async function besedePregled(
  root: string,
  query?: string,
  limit?: number,
): Promise<BesedePregled & { datotekPresekanih: number }> {
  const files = await listCanon(root);
  const cap = Math.min(files.length, MAX_DATOTEK_BRANJE);
  const presekanihDatotek = files.length - cap;
  const q = (query ?? "").trim().toLowerCase();
  const canonRoot = await najdiCanonKoren(root);
  const counts = new Map<string, number>();
  const zadetki = new Map<string, number>();
  const vrstice: BesedePregled["vrstice"] = [];
  let skupaj = 0;
  let vsehVrstic = 0;
  let prebranih = 0;
  for (const f of files.slice(0, cap)) {
    let vsebina: string;
    try {
      vsebina = await readFile(join(canonRoot, f), "utf8");
    } catch {
      continue;
    }
    if (vsebina.length > MAX_BAJTOV_DATOTEKE) continue;
    prebranih += 1;
    const lines = vsebina.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const word of tokeniziraj(line)) {
        skupaj += 1;
        counts.set(word, (counts.get(word) ?? 0) + 1);
        if (q.length > 0 && word.includes(q)) {
          zadetki.set(word, (zadetki.get(word) ?? 0) + 1);
          vsehVrstic += 1;
          vrstice.push({ datoteka: `canon/${f}`, vrstica: i + 1, predogled: line.trim().slice(0, 200) });
        }
      }
    }
  }
  const sortByCount = (a: [string, number], b: [string, number]): number => b[1] - a[1] || (a[0] < b[0] ? -1 : 1);
  const top = [...counts.entries()].sort(sortByCount);
  const zad = [...zadetki.entries()].sort(sortByCount);
  const vsehZad = zad.length;
  const vsehTop = top.length;
  const lim = limit ?? 0;
  if (lim > 0) {
    top.length = Math.min(top.length, lim);
    zad.length = Math.min(zad.length, lim);
    vrstice.length = Math.min(vrstice.length, lim);
  }
  return {
    skupajBesed: skupaj,
    unikatnih: counts.size,
    top,
    zadetki: zad,
    vrstice,
    vsehZadetkov: vsehZad,
    prikazanihZadetkov: zad.length,
    vsehVrstic,
    prikazanihVrstic: vrstice.length,
    presekano: lim > 0 && (zad.length < vsehZad || top.length < vsehTop || vrstice.length < vsehVrstic),
    datotekPrebranih: prebranih,
    datotekPresekanih: presekanihDatotek,
  };
}

/** Pregled celic znanja (canon datoteke): naslov, opis, formula, ključne besede — izluščeno samo kar je zapisano. */
export async function celicePregled(root: string): Promise<CelicePregled> {
  const files = await listCanon(root);
  const canonRoot = await najdiCanonKoren(root);
  const celice: CelicaZnanja[] = [];
  for (const f of files.slice(0, MAX_DATOTEK_BRANJE)) {
    let vsebina: string;
    try {
      vsebina = await readFile(join(canonRoot, f), "utf8");
    } catch {
      continue;
    }
    if (vsebina.length > MAX_BAJTOV_DATOTEKE) continue;
    const vrstic = vsebina.split("\n").length;
    let naslov = "";
    const opisVrstice: string[] = [];
    let formula = "";
    let vBloku = false;
    for (const line of vsebina.split("\n")) {
      const t = line.trim();
      if (vBloku) {
        if (t.startsWith("```")) vBloku = false;
        else if (formula.length === 0 && t.length > 0) formula = t;
        continue;
      }
      const low = t.toLowerCase();
      if (low.startsWith("```math") || low.startsWith("```latex") || low.startsWith("```formula")) {
        vBloku = true;
        continue;
      }
      if (formula.length === 0 && t.includes("$") && t.length < 400) {
        formula = t;
        continue;
      }
      if (naslov.length === 0 && t.startsWith("#")) {
        naslov = t.replace(/^#+\s*/, "").trim();
        continue;
      }
      if (naslov.length === 0) continue;
      if (t.length === 0) continue;
      if (t.startsWith("#")) continue;
      if (opisVrstice.join(" ").length <= 280) opisVrstice.push(t);
    }
    let opis = opisVrstice.join(" ");
    if ([...opis].length > 280) opis = [...opis].slice(0, 280).join("") + "…";
    const stevila = new Map<string, number>();
    for (const line of vsebina.split("\n")) {
      for (const w of tokeniziraj(line)) {
        if ([...w].length >= 3) stevila.set(w, (stevila.get(w) ?? 0) + 1);
      }
    }
    const kljucne = [...stevila.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    celice.push({ datoteka: f, naslov, opis, formula, vrstic, kljucneBesede: kljucne });
  }
  return { celice, stevilo: celice.length };
}

/** Drevo projekta (kot na GitHubu): rekurzivno, ignorira .git/node_modules/target/__pycache__/.wt-*. */
export async function drevoProjekta(root: string, maxGlobina = 12): Promise<DrevoPregled> {
  const absRoot = resolve(root);
  let stevilo = 0;
  let presekano = false;
  const mg = Math.min(maxGlobina, 20);
  const build = async (abs: string, rel: string, globina: number): Promise<DrevoVozlisce> => {
    const ime = rel.length === 0 ? absRoot : rel.split("/").pop() ?? "";
    const s = await stat(abs);
    if (s.isDirectory()) {
      if (globina >= mg) {
        presekano = true;
        return { ime, pot: rel, vrsta: "mapa", otroci: [], globinaPresecena: true };
      }
      const otroci: DrevoVozlisce[] = [];
      const entries = await readdir(abs, { withFileTypes: true });
      entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      for (const e of entries) {
        if (e.isDirectory() && jeVarnostnoIgnoriranaMapa(e.name)) continue;
        if (stevilo >= MAX_DREVO_VOZLISCEV) {
          presekano = true;
          break;
        }
        stevilo += 1;
        otroci.push(await build(join(abs, e.name), rel.length === 0 ? e.name : `${rel}/${e.name}`, globina + 1));
      }
      return { ime, pot: rel, vrsta: "mapa", otroci };
    }
    return { ime, pot: rel, vrsta: "datoteka", velikost: s.size };
  };
  const drevo = await build(absRoot, "", 0);
  return { drevo, presekano, steviloVozlisc: stevilo };
}

/** Otroci ene mape (en nivo) za lenobno nalaganje drevesa. */
export async function drevoOtroci(root: string, rel: string): Promise<DrevoVozlisce[]> {
  const absRoot = resolve(root);
  const abs = rel.length === 0 ? absRoot : zavrniIzhodIzKorena(root, rel);
  const s = await stat(abs);
  if (!s.isDirectory()) throw new Error("podana pot je datoteka, ne mapa");
  const entries = await readdir(abs, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const out: DrevoVozlisce[] = [];
  for (const e of entries) {
    if (e.isDirectory() && jeVarnostnoIgnoriranaMapa(e.name)) continue;
    const childRel = rel.length === 0 ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) {
      out.push({ ime: e.name, pot: childRel, vrsta: "mapa", otroci: [] });
    } else {
      const cs = await stat(join(abs, e.name));
      out.push({ ime: e.name, pot: childRel, vrsta: "datoteka", velikost: cs.size });
    }
  }
  return out;
}

/** Iskanje čez vse projektne vire hkrati (manifest, register, igra, canon). */
export async function poisciVse(root: string, query: string): Promise<{ zadetki: ZadetekIskanja[]; stevilo: number }> {
  const q = query.trim().toLowerCase();
  const zadetki: ZadetekIskanja[] = [];
  if (q.length === 0) return { zadetki, stevilo: 0 };
  const push = (vir: string, pot: string, line: string): void => {
    const l = line.trim();
    if (l.length === 0) return;
    const low = l.toLowerCase();
    if (low.includes(q)) {
      const idx = low.indexOf(q);
      const start = Math.max(0, idx - 40);
      const end = Math.min(l.length, start + 160);
      zadetki.push({ vir, pot, predogled: `…${l.slice(start, end)}…` });
    }
  };
  const absRoot = resolve(root);
  const tryFile = async (rel: string, vir: string): Promise<void> => {
    try {
      const t = await readFile(join(absRoot, rel), "utf8");
      if (t.length <= 1_000_000) {
        for (const line of t.split("\n")) {
          push(vir, rel, line);
          if (zadetki.length >= 200) return;
        }
      }
    } catch {
      // ni datoteke
    }
  };
  await tryFile("book.workbench.json", "manifest");
  await tryFile("REGISTER-PREVERJANJ.jsonl", "register");
  await tryFile("igra.jsonl", "igra");
  try {
    for (const f of await listCanon(root)) {
      if (zadetki.length >= 200) break;
      await tryFile(`canon/${f}`, "canon");
    }
  } catch {
    // brez canon mape
  }
  return { zadetki, stevilo: zadetki.length };
}
