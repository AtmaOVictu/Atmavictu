/**
 * Slovar: vsaka beseda ima svojo celico (značajni list) v projektu pod slovar/<beseda>.md.
 *
 * - slovarPregled zbira, kaj beseda IMPLICIRA: zadetke po virih, sovpadljive besede
 *   (iz datotek korpusa, ki vsebujejo besedo) in povezane canon celice.
 * - slovarShrani zapiše značajni list kot markdown (pisanje samo prek CLI/service plasti,
 *   pot zavarovana znotraj projekta - notarsko pravilo).
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

import { celicePregled, listCanon, najdiCanonKoren, poisciVse, tokeniziraj } from "./canonPregled.js";

const STOP_BESEDE = new Set([
  "in", "je", "da", "na", "se", "so", "ki", "v", "za", "z", "s", "o", "a", "pa", "še", "že", "kot",
  "ampak", "ter", "bi", "bil", "bila", "bilo", "bom", "boš", "ne", "ni", "tudi", "čez", "pri", "po", "do", "ob",
  "the", "and", "of", "to", "in", "is", "it", "for", "on", "with", "as", "at", "by", "an", "or", "are", "was",
  "were", "be", "been", "has", "have", "had", "do", "does", "did", "but", "not", "this", "that", "these", "those",
  "just", "only", "also", "can", "will", "would", "should", "could", "may", "might", "shall", "from", "into",
  "about", "over", "under", "between", "through", "during", "before", "after", "up", "down", "out", "off",
]);

/** Preslikava pogostih samostalnikov v pridevniško obliko (znak celice iz implikacij). */
const ZNAK_MAPA: Record<string, string> = {
  ogenj: "ognjen",
  voda: "vodn",
  zemlja: "zemeljsk",
  zrak: "zračen",
  led: "leden",
  kamen: "kamnit",
  drevo: "lesnat",
  sonce: "svetel",
  tema: "temen",
  energija: "energijski",
  znanje: "modr",
  veriga: "vezan",
  hash: "zapečaten",
};

export function normalizirajBesedo(beseda: string): string {
  const w = beseda.trim().toLowerCase();
  if (!/^[\p{L}\p{N}_-]{1,64}$/u.test(w)) {
    throw new Error(`neveljavna beseda '${beseda}' (1..64 znakov, črke/številke/_/-)`);
  }
  return w;
}

function zavarovanaPot(projectRoot: string, rel: string): string {
  if (isAbsolute(rel) || /^[A-Za-z]:[\\/]/.test(rel) || rel.split(/[\\/]/).includes("..")) {
    throw new Error(`pot mora biti relativna znotraj projekta: ${rel}`);
  }
  const root = resolve(projectRoot);
  const abs = resolve(root, rel);
  const r = relative(root, abs);
  if (r.startsWith("..") || isAbsolute(r)) throw new Error(`pot ne sme uiti iz projekta: ${rel}`);
  return abs;
}

export interface SlovarPregled {
  beseda: string;
  steviloZadetrov: number;
  zadetki: { vir: string; pot: string; predogled: string }[];
  sovpadljive: Array<[string, number]>;
  znak: string | null;
  celice: { datoteka: string; naslov: string; opis: string; formula: string; kljucneBesede: Array<[string, number]> }[];
  povezane: string[];
  shranjenaPot: string;
  shranjeno: boolean;
}

/** Preberi eksplicitne povezave iz shranjenega značajnega lista (sekcija '## Povezane besede'). */
export function parsePovezane(vsebina: string): string[] {
  const del = vsebina.split(/^## /m).find((d) => d.startsWith("Povezane besede"));
  if (!del) return [];
  return del
    .split("\n")
    .map((l) => /^-\s+(.+?)\s*$/.exec(l)?.[1]?.trim())
    .filter((x): x is string => !!x && !x.startsWith("("));
}

/** Znak celice iz implikacij: najpogostejša sovpadajoča beseda -> pridevnik (če je v zemljevidu, sicer ~beseda). */
export function znakIzImplikacij(sovpadljive: Array<[string, number]>): string | null {
  const top = sovpadljive[0];
  if (!top) return null;
  return ZNAK_MAPA[top[0]] ?? `~${top[0]}`;
}

export async function slovarPregled(root: string, beseda: string): Promise<SlovarPregled> {
  const w = normalizirajBesedo(beseda);
  const iskanje = await poisciVse(root, w);
  const vseCelice = await celicePregled(root);
  const celice = vseCelice.celice.filter(
    (c) =>
      c.naslov.toLowerCase().includes(w) ||
      c.opis.toLowerCase().includes(w) ||
      c.formula.toLowerCase().includes(w) ||
      c.kljucneBesede.some(([kb]) => kb.includes(w)),
  );
  // sovpadljive besede: iz datotek korpusa, ki vsebujejo besedo (kaj beseda implicira)
  const files = await listCanon(root);
  const canonRoot = await najdiCanonKoren(root);
  const counts = new Map<string, number>();
  for (const f of files) {
    let vsebina: string;
    try {
      vsebina = await readFile(join(canonRoot, f), "utf8");
    } catch {
      continue;
    }
    if (!vsebina.toLowerCase().includes(w)) continue;
    for (const line of vsebina.split("\n")) {
      for (const t of tokeniziraj(line)) {
        if (t === w || STOP_BESEDE.has(t)) continue;
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
  }
  const sovpadljive = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 25);
  const shranjenaPot = `slovar/${w}.md`;
  let shranjeno = false;
  let povezane: string[] = [];
  try {
    const vsebina = await readFile(zavarovanaPot(root, shranjenaPot), "utf8");
    shranjeno = true;
    povezane = parsePovezane(vsebina);
  } catch {
    shranjeno = false;
  }
  return {
    beseda: w,
    steviloZadetrov: iskanje.stevilo,
    zadetki: iskanje.zadetki.slice(0, 30),
    sovpadljive,
    znak: znakIzImplikacij(sovpadljive),
    celice,
    povezane,
    shranjenaPot,
    shranjeno,
  };
}

export async function slovarSeznam(root: string): Promise<{ datoteke: string[]; stevilo: number }> {
  const mapa = join(resolve(root), "slovar");
  try {
    const vnosi = await readdir(mapa);
    const datoteke = vnosi.filter((f) => f.endsWith(".md")).sort();
    return { datoteke, stevilo: datoteke.length };
  } catch {
    return { datoteke: [], stevilo: 0 };
  }
}

export function značajniListMarkdown(p: SlovarPregled, opis: string): string {
  const vrstice: string[] = [];
  vrstice.push(`# ${p.beseda}`, "", "> značajni list besede (Atmavictu slovar)", "");
  vrstice.push("## Opis", "", opis.trim() || "(še ni opisa - dopolni ga ob shranjevanju)", "");
  vrstice.push("## Znak (iz implikacij)", "", p.znak ? `**${p.znak}**` : "(še ni znaka - premalo podatkov)", "");
  vrstice.push("## Lastnosti (sovpadajoče besede v korpusu - kaj beseda implicira)", "");
  for (const [w, n] of p.sovpadljive) vrstice.push(`- ${w} ×${n}`);
  if (p.sovpadljive.length === 0) vrstice.push("- (v korpusu ni sovpadajočih besed)");
  vrstice.push("", "## Povezane besede (eksplicitne povezave)", "");
  for (const pv of p.povezane) vrstice.push(`- ${pv}`);
  if (p.povezane.length === 0) vrstice.push("- (ni eksplicitnih povezav - dodaj prek slovar-povezi)");
  vrstice.push("", "## Povezane celice znanja (canon)", "");
  for (const c of p.celice) {
    vrstice.push(`- canon/${c.datoteka} - ${c.naslov || "(brez naslova)"}${c.formula ? ` (formula: ${c.formula})` : ""}`);
  }
  if (p.celice.length === 0) vrstice.push("- (ni povezanih canon celic)");
  vrstice.push("", "## Zadetki v virih", "");
  for (const z of p.zadetki) vrstice.push(`- [${z.vir}] ${z.pot}: ${z.predogled}`);
  if (p.zadetki.length === 0) vrstice.push("- (ni zadetkov)");
  vrstice.push("");
  return vrstice.join("\n");
}

export async function slovarShrani(
  root: string,
  beseda: string,
  opis: string,
): Promise<{ pot: string; vrstic: number; sha256: string }> {
  const p = await slovarPregled(root, beseda);
  const vsebina = značajniListMarkdown(p, opis);
  const abs = zavarovanaPot(root, p.shranjenaPot);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, vsebina, "utf8");
  return {
    pot: p.shranjenaPot,
    vrstic: vsebina.split("\n").length,
    sha256: createHash("sha256").update(vsebina, "utf8").digest("hex"),
  };
}

/** Dvosmerno poveži besedi: slovar-povezi <root> <beseda> <b1,b2,...>.
 *  Povezave se zapišejo v obe značajna lista (ohranijo se ob ponovnem shranjevanju). */
export async function slovarPovezi(
  root: string,
  beseda: string,
  cilji: string[],
): Promise<{ posodobljene: string[]; povezane: string[] }> {
  const w = normalizirajBesedo(beseda);
  const ciljNormalizirani = [...new Set(cilji.map((c) => normalizirajBesedo(c)).filter((c) => c !== w))];
  const posodobljene: string[] = [];
  async function dodajPovezavo(ciljna: string, nazaj: string): Promise<void> {
    const pot = `slovar/${ciljna}.md`;
    const abs = zavarovanaPot(root, pot);
    let vsebina = "";
    try {
      vsebina = await readFile(abs, "utf8");
    } catch {
      // manjkajoč značajni list: ustvarimo ga prek pregleda
      const p = await slovarPregled(root, ciljna);
      vsebina = značajniListMarkdown(p, "");
    }
    const obstojece = new Set(parsePovezane(vsebina));
    if (obstojece.has(nazaj)) return;
    obstojece.add(nazaj);
    const nove = [...obstojece].sort();
    const sekcija = "## Povezane besede (eksplicitne povezave)\n" + nove.map((x) => `- ${x}`).join("\n") + "\n";
    // razdeli po naslovih '## ' in zamenjaj/ dodaj samo to sekcijo (ohrani ostale)
    const deli = vsebina.split(/^(?=## )/m);
    const idx = deli.findIndex((d) => d.startsWith("## Povezane besede"));
    if (idx >= 0) deli[idx] = sekcija;
    else deli.push(sekcija);
    const novaVsebina = deli.join("").replace(/\n{3,}/g, "\n\n");
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, novaVsebina, "utf8");
    posodobljene.push(pot);
  }
  for (const c of ciljNormalizirani) {
    await dodajPovezavo(w, c);
    await dodajPovezavo(c, w);
  }
  return { posodobljene, povezane: ciljNormalizirani };
}
