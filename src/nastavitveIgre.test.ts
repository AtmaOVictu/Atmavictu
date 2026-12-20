import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { preberiNastavitveIgre, shraniNastavitveIgre, PRIVZETE_NASTAVITVE } from "./nastavitveIgre.js";
import { simuliraj, ustvariCelice, stanjeIzVerige, interakcija, premikCelice, pozri } from "./simulacija.js";
import { verifyIgraChain } from "./igraChain.js";
import { slovarShrani } from "./slovar.js";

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
  const root = await mkdtemp(join(tmpdir(), "atma-nastavitve-"));
  await writeFile(join(root, "LICENSE-OSNOVA.md"), OSNOVA_MD, "utf8");
  await mkdir(join(root, "canon"), { recursive: true });
  await writeFile(join(root, "canon", "a.md"), "# Energija\n\nEnergija je sposobnost opravljanja dela.\n", "utf8");
  await slovarShrani(root, "energija", "Sposobnost opravljanja dela.");
  return root;
}

test("nastavitveIgre: privzete vrednosti, shranjevanje in branje (nastavitve.json v projektu)", async () => {
  const root = await pripraviProjekt();
  try {
    const n0 = preberiNastavitveIgre(root);
    assert.deepEqual(n0, PRIVZETE_NASTAVITVE);
    const n1 = shraniNastavitveIgre(root, { pragZnanja: 2, vidnoPolje: 1, hMax: 20 });
    assert.equal(n1.pragZnanja, 2);
    assert.equal(n1.vidnoPolje, 1);
    assert.equal(n1.hMax, 20);
    assert.equal(n1.dogodekVerjetnost, PRIVZETE_NASTAVITVE.dogodekVerjetnost);
    const raw = JSON.parse(await readFile(join(root, "nastavitve.json"), "utf8")) as Record<string, number>;
    assert.equal(raw["pragZnanja"], 2);
    // pokvarjen JSON -> privzete
    await writeFile(join(root, "nastavitve.json"), "{pokvarjen", "utf8");
    assert.deepEqual(preberiNastavitveIgre(root), PRIVZETE_NASTAVITVE);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("nastavitve igre dejansko spremenijo pravila: pragZnanja=2 -> simbol že po 2 korakih", async () => {
  const root = await pripraviProjekt();
  try {
    shraniNastavitveIgre(root, { pragZnanja: 2 });
    await ustvariCelice(root, ["energija"], "");
    await simuliraj(root, "prag2", 2);
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.s, 1, "po 2 korakih mora biti simbol (prag=2)");
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("nastavitve: vidnoPolje=1 -> interakcija/pozri samo na sosednjih poljih", async () => {
  const root = await pripraviProjekt();
  try {
    shraniNastavitveIgre(root, { vidnoPolje: 1, hMax: 10 });
    await ustvariCelice(root, ["energija", "delo"], "");
    await simuliraj(root, "polje1", 1);
    premikCelice(root, "delo", 1, 0); // Chebyshev 1 -> dovoljeno
    interakcija(root, "energija", "delo", "z+1");
    premikCelice(root, "delo", 2, 0); // Chebyshev 2 -> zavrnjeno
    assert.throws(() => interakcija(root, "energija", "delo", "z+1"), /predaleč/);
    assert.throws(() => pozri(root, "energija", "delo"), /predaleč/);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
