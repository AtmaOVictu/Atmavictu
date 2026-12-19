/**
 * Materializacija poglavij: vstavitve iz manifesta (Insertion -> targetChapterPath)
 * se zapišejo kot prava markdown datoteka v projektu, da knjiga postane otipljiv,
 * preverljiv artefakt (notarsko pravilo: cilj je v manifestu, datoteka je izvoz).
 *
 * Pisanje poteka samo prek service plasti (CLI), pot je zavarovana znotraj projekta.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve, isAbsolute, relative, basename, extname } from "node:path";
import { getManifestPath, readManifestFromFile } from "./workbenchManifestRepository.js";

export interface Materializacija {
  datoteka: string;
  steviloVstavitev: number;
  vrstic: number;
  sha256: string;
}

function zavarovanaPot(projectRoot: string, chapterPath: string): string {
  if (
    isAbsolute(chapterPath) ||
    /^[A-Za-z]:[\\/]/.test(chapterPath) || // Windows pogon (npr. C:/...) na katerikoli platformi
    chapterPath.split(/[\\/]/).includes("..")
  ) {
    throw new Error(`targetChapterPath mora biti relativna pot znotraj projekta: ${chapterPath}`);
  }
  const root = resolve(projectRoot);
  const abs = resolve(root, chapterPath);
  const rel = relative(root, abs);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`targetChapterPath ne sme uiti iz projekta: ${chapterPath}`);
  }
  return abs;
}

export async function materializirajPoglavje(projectRoot: string, chapterPath: string): Promise<Materializacija> {
  if (!chapterPath || chapterPath.trim().length === 0) {
    throw new Error("materializiraj potrebuje <chapterPath> (npr. knjiga/poglavje-1.md)");
  }
  const manifest = await readManifestFromFile(getManifestPath(projectRoot));
  const vstavitve = manifest.insertions.filter((i) => i.targetChapterPath === chapterPath);
  const fragmentPoId = new Map(manifest.fragments.map((f) => [f.id, f] as const));
  const deli: string[] = [];
  for (const v of vstavitve) {
    const f = fragmentPoId.get(v.fragmentId);
    if (f) deli.push(f.title ? `## ${f.title}\n\n${f.text}` : f.text);
  }
  const naslov = basename(chapterPath, extname(chapterPath)).replace(/[-_]+/g, " ");
  const vsebina = `# ${naslov}\n\n${deli.join("\n\n")}\n`;
  const abs = zavarovanaPot(projectRoot, chapterPath);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, vsebina, "utf8");
  return {
    datoteka: chapterPath,
    steviloVstavitev: vstavitve.length,
    vrstic: vsebina.split("\n").length,
    sha256: createHash("sha256").update(vsebina, "utf8").digest("hex"),
  };
}
