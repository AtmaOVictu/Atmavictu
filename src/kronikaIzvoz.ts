/**
 * Izvoz zgodbe (kronike) v poglavje: veriga igra.jsonl se renderira v berljiv markdown,
 * zapiše skozi manifest (incoming -> fragment -> insertion na targetChapterPath) in nato
 * materializira kot pravo datoteko poglavja (notarsko pravilo: cilj je v manifestu,
 * datoteka je izvoz). Vse je preverljivo: vsaka poteza ima hash, poglavje ima sha256.
 */
import { createHash } from "node:crypto";

import { preberiPoteze, type IgraPoteza } from "./igraChain.js";
import { stanjeIzVerige, type SimulacijaStanje } from "./simulacija.js";
import {
  addIncomingText,
  createFragmentFromIncoming,
  insertFragmentIntoChapter,
  startProcessingIncoming,
} from "./workbenchManifest.js";
import { ensureManifestFile, getManifestPath, writeManifestToFile } from "./workbenchManifestRepository.js";
import { materializirajPoglavje, type Materializacija } from "./knjigaIzvoz.js";

/** Berljiv opis poteze za kroniko. */
export function opisiPotezo(p: IgraPoteza): string {
  const pr = String(p.pravilo ?? "");
  if (pr.startsWith("korak:")) return `korak: ${pr.slice(6)}`;
  if (pr.startsWith("dogodek:")) return `DOGODEK ${pr.slice(8)}`;
  if (pr.startsWith("senca:")) return `SENCA ${pr.slice(6)}`;
  if (pr.startsWith("simbol:")) return `simbol: ${pr.slice(8)}`;
  if (pr.startsWith("nadgradi:")) return `nadgradnja shrambe: ${pr.slice(9)}`;
  if (pr.startsWith("zmaga:")) return `ZMAGA ${pr.slice(6)}`;
  if (pr.startsWith("interakcija:")) return `interakcija: ${pr.slice(12)}`;
  if (pr.startsWith("uganke:")) return `uganaka: ${pr.slice(8)}`;
  if (pr.startsWith("nagrada-ucinek:")) return `nagrada: ${pr.slice(15)}`;
  if (pr.startsWith("nagrada:")) return `nagrada: ${pr.slice(8)}`;
  if (pr.startsWith("nova celica:")) return `nova celica: ${pr.slice(13)}`;
  if (pr.startsWith("vzdevek:")) return `vzdevek: ${pr.slice(8)}`;
  if (pr.startsWith("premik:")) return `premik: ${pr.slice(7)}`;
  if (pr.startsWith("checkpoint:")) return `(checkpoint ${pr.slice(11)})`;
  return pr;
}

/** Renderiraj celotno verigo v markdown kroniko. */
export function renderKronika(poteze: IgraPoteza[], st: SimulacijaStanje): string {
  const zadnji = poteze.length > 0 ? poteze[poteze.length - 1]!.hash : "0".repeat(64);
  const vrstice: string[] = [
    `# Kronika poti skozi svet`,
    ``,
    `- potez v verigi: ${poteze.length}`,
    `- zadnji hash verige: \`${zadnji.slice(0, 16)}...\``,
    `- celic: ${Object.keys(st.celice).length}, korakov: ${st.steviloKorakov}`,
    ``,
    `## Zgodba (poteze po vrsti)`,
    ``,
  ];
  for (const p of poteze) {
    vrstice.push(`${p.seq}. ${opisiPotezo(p)}  _(${String(p.hash).slice(0, 8)})_`);
  }
  vrstice.push(``, `## Stanje na koncu`, ``, `| celica | ime | h | z | s | simboli | atributi |`, `|---|---|---|---|---|---|---|`);
  for (const [ime, c] of Object.entries(st.celice).sort()) {
    const atr = Object.entries(c.atributi)
      .map(([k, v]) => `${k}:${v}`)
      .join(", ");
    vrstice.push(`| ${ime} | ${c.vzdevek ?? ime} | ${c.h} | ${c.z} | ${c.s} | ${c.simboli.join("") || "-"} | ${atr || "-"} |`);
  }
  vrstice.push(``);
  return vrstice.join("\n");
}

export interface KronikaIzvoz {
  materializacija: Materializacija;
  poteze: number;
  hashVerige: string;
  vsebinaSha256: string;
}

/** Izvozi verigo igra.jsonl v poglavje: manifest (insertion) + materializirana datoteka. */
export async function izvoziKroniko(projectRoot: string, chapterPath: string): Promise<KronikaIzvoz> {
  if (!chapterPath || !chapterPath.endsWith(".md")) {
    throw new Error("kronika-izvoz potrebuje <chapterPath> (npr. knjiga/kronika.md)");
  }
  const poteze = preberiPoteze(projectRoot);
  if (poteze.length === 0) throw new Error("veriga igra.jsonl je prazna - najprej poženi simulacijo");
  const st = stanjeIzVerige(projectRoot);
  const vsebina = renderKronika(poteze, st);
  const vsebinaSha256 = createHash("sha256").update(vsebina, "utf8").digest("hex");

  let manifest = await ensureManifestFile(projectRoot, "Atmavictu kronika");
  const r1 = addIncomingText(manifest, {
    body: vsebina,
    title: `Kronika (${poteze.length} potez)`,
    note: `izvoz iz igra.jsonl, hash verige ${poteze[poteze.length - 1]!.hash.slice(0, 16)}`,
    sourcePath: "kronika/igra.jsonl",
  });
  manifest = r1.manifest;
  const r2 = startProcessingIncoming(manifest, r1.value.id);
  manifest = r2.manifest;
  const r3 = createFragmentFromIncoming(manifest, r1.value.id, vsebina, { title: "Kronika poti skozi svet" });
  manifest = r3.manifest;
  const r4 = insertFragmentIntoChapter(manifest, r3.value.id, chapterPath);
  manifest = r4.manifest;
  await writeManifestToFile(getManifestPath(projectRoot), manifest);

  const materializacija = await materializirajPoglavje(projectRoot, chapterPath);
  return {
    materializacija,
    poteze: poteze.length,
    hashVerige: poteze[poteze.length - 1]!.hash,
    vsebinaSha256,
  };
}
