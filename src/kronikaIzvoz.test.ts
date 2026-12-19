import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { izvoziKroniko, renderKronika, opisiPotezo } from "./kronikaIzvoz.js";
import { simuliraj, ustvariCelice, stanjeIzVerige } from "./simulacija.js";
import { preberiPoteze, verifyIgraChain } from "./igraChain.js";
import { slovarShrani } from "./slovar.js";
import { readManifestFromFile, getManifestPath } from "./workbenchManifestRepository.js";

const OSNOVA_MD = [
  "# LICENSE-OSNOVA",
  "```json",
  JSON.stringify({
    osnova: "test",
    verzija: 1,
    celice: ["pogoj", "posledica", "trditev", "dokaz"],
    pravila: {
      poteza_rabiti_celice: ["pogoj", "posledica"],
      poteza_najvec_celic: 4,
      pravilo_najvec_znakov: 500,
      dokaz_mora_biti_v_verigi: true,
      veriga_datoteka: "igra.jsonl",
      zacetni_hash: "0".repeat(64),
    },
  }),
  "```",
].join("\n");

async function pripraviProjekt(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "atma-kronika-"));
  await writeFile(join(root, "LICENSE-OSNOVA.md"), OSNOVA_MD, "utf8");
  await mkdir(join(root, "canon"), { recursive: true });
  await writeFile(join(root, "canon", "a.md"), "# Energija\n\nEnergija je sposobnost opravljanja dela.\n", "utf8");
  await slovarShrani(root, "energija", "Sposobnost opravljanja dela.");
  return root;
}

test("izvoziKroniko: veriga -> manifest (insertion) + materializirano poglavje z zgodbo", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija", "delo"], "");
    await simuliraj(root, "kronika-seed", 12); // dogodki + morebitne senca/uganke
    const r = await izvoziKroniko(root, "knjiga/kronika.md");
    assert.equal(r.poteze, preberiPoteze(root).length);
    assert.ok(r.poteze > 0);
    // datoteka poglavja obstaja in vsebuje zgodbo
    const vsebina = await readFile(join(root, "knjiga", "kronika.md"), "utf8");
    assert.match(vsebina, /# Kronika poti skozi svet/);
    assert.match(vsebina, /## Zgodba \(poteze po vrsti\)/);
    assert.match(vsebina, /## Stanje na koncu/);
    assert.ok(vsebina.includes("korak:"), "v kroniki so koraki");
    assert.equal(r.materializacija.steviloVstavitev, 1);
    assert.equal(r.materializacija.sha256.length, 64);
    // manifest ima insertion na chapterPath (notarsko pravilo)
    const manifest = await readManifestFromFile(getManifestPath(root));
    const ins = manifest.insertions.filter((i) => i.targetChapterPath === "knjiga/kronika.md");
    assert.equal(ins.length, 1);
    const frag = manifest.fragments.find((f) => f.id === ins[0]!.fragmentId)!;
    assert.equal(frag.status, "inserted");
    assert.match(frag.text, /Kronika/);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("izvoziKroniko zavrne prazno verigo in ne-.md pot", async () => {
  const root = await pripraviProjekt();
  try {
    await assert.rejects(() => izvoziKroniko(root, "knjiga/kronika.md"), /prazna/);
    await ustvariCelice(root, ["energija"], "");
    await simuliraj(root, "k", 2);
    await assert.rejects(() => izvoziKroniko(root, "knjiga/kronika.txt"), /\.md/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("renderKronika/opisiPotezo: berljivi opisi za vse vrste potez", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija"], "");
    await simuliraj(root, "opisi", 6);
    const poteze = preberiPoteze(root);
    const rendered = renderKronika(poteze, stanjeIzVerige(root));
    assert.match(rendered, /zadnji hash verige/);
    for (const p of poteze) {
      const opis = opisiPotezo(p);
      assert.ok(!opis.startsWith("korak:") || p.pravilo!.startsWith("korak:"), "korak ostane korak");
    }
    assert.match(rendered, /\| energija \|/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
