import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { normalizirajBesedo, parsePovezane, slovarPregled, slovarPovezi, slovarSeznam, slovarShrani, znakIzImplikacij, značajniListMarkdown } from "./slovar.js";

async function pripraviProjekt(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "atma-slovar-"));
  await mkdir(join(root, "canon"), { recursive: true });
  await writeFile(
    join(root, "canon", "energija.md"),
    [
      "# Energija",
      "",
      "Energija je sposobnost opravljanja dela. Energija se ohranja.",
      "",
      "```math",
      "E = m c^2",
      "```",
      "",
      "Ključne besede: energija, delo, masa",
      "",
    ].join("\n"),
    "utf8",
  );
  await writeFile(
    join(root, "canon", "delo.md"),
    "# Delo\n\nDelo je prenos energije. Energija omogoča delo.\n",
    "utf8",
  );
  return root;
}

test("normalizirajBesedo: sprejme/ zavrne", () => {
  assert.equal(normalizirajBesedo("  Energija "), "energija");
  assert.throws(() => normalizirajBesedo(""), /neveljavna/);
  assert.throws(() => normalizirajBesedo("a".repeat(65)), /neveljavna/);
  assert.throws(() => normalizirajBesedo("../x"), /neveljavna/);
});

test("slovarPregled: beseda implicira sovpadljive besede in celice", async () => {
  const root = await pripraviProjekt();
  try {
    const p = await slovarPregled(root, "energija");
    assert.equal(p.beseda, "energija");
    assert.ok(p.steviloZadetrov >= 3, `zadetkov: ${p.steviloZadetrov}`);
    // energija se pojavlja skupaj z delo/masa -> to je implikacija
    const sov = new Map(p.sovpadljive);
    assert.ok((sov.get("delo") ?? 0) >= 1, "delo mora biti med sovpadljivimi");
    assert.ok(p.celice.some((c) => c.datoteka === "energija.md"), "povezana celica energija.md");
    assert.equal(p.shranjenaPot, "slovar/energija.md");
    assert.equal(p.shranjeno, false);
    // energija se najpogosteje pojavlja z "delo" -> znak iz implikacij mora obstajati
    assert.ok(p.znak, "znak mora biti izpeljan iz implikacij");
    assert.equal(znakIzImplikacij([["ogenj", 5], ["voda", 2]]), "ognjen");
    assert.equal(znakIzImplikacij([["xyz", 3]]), "~xyz");
    assert.equal(znakIzImplikacij([]), null);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("slovarShrani: značajni list se zapiše v slovar/<beseda>.md in je na seznamu", async () => {
  const root = await pripraviProjekt();
  try {
    const r = await slovarShrani(root, "energija", "Sposobnost opravljanja dela.");
    assert.equal(r.pot, "slovar/energija.md");
    assert.match(r.sha256, /^[0-9a-f]{64}$/);
    const vsebina = await readFile(join(root, "slovar", "energija.md"), "utf8");
    assert.match(vsebina, /^# energija/m);
    assert.ok(vsebina.includes("Sposobnost opravljanja dela."));
    assert.ok(vsebina.includes("delo ×"), "značajni list vsebuje sovpadljive besede");
    const p2 = await slovarPregled(root, "energija");
    assert.equal(p2.shranjeno, true);
    const sez = await slovarSeznam(root);
    assert.deepEqual(sez.datoteke, ["energija.md"]);
    // ponovno shranjevanje posodobi isti fajl
    const r2 = await slovarShrani(root, "energija", "Drugi opis.");
    assert.equal(r2.pot, r.pot);
    const sez2 = await slovarSeznam(root);
    assert.equal(sez2.stevilo, 1);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("slovarShrani: pot izven projekta je zavrnjena (prek neveljavne besede)", async () => {
  const root = await pripraviProjekt();
  try {
    await assert.rejects(() => slovarShrani(root, "../ven", ""), /neveljavna beseda/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("slovarPovezi: dvosmerne povezave, berljive nazaj, ohranijo se ob ponovnem shranjevanju", async () => {
  const root = await pripraviProjekt();
  try {
    await slovarShrani(root, "plazma", "opis plazme");
    await slovarShrani(root, "vajra", "opis vajre");
    await slovarShrani(root, "petroglyph", "opis petroglypha");
    const r = await slovarPovezi(root, "plazma", ["vajra", "petroglyph"]);
    assert.deepEqual(r.povezane.sort(), ["petroglyph", "vajra"]);
    assert.ok(r.posodobljene.includes("slovar/plazma.md"));
    assert.ok(r.posodobljene.includes("slovar/vajra.md"));
    // dvosmerno: vajra ima nazaj plazmo
    const pVajra = await slovarPregled(root, "vajra");
    assert.deepEqual(pVajra.povezane, ["plazma"]);
    const pPlazma = await slovarPregled(root, "plazma");
    assert.deepEqual(pPlazma.povezane.sort(), ["petroglyph", "vajra"]);
    // ponovno shranjevanje ohrani povezave
    await slovarShrani(root, "plazma", "nov opis");
    const p2 = await slovarPregled(root, "plazma");
    assert.deepEqual(p2.povezane.sort(), ["petroglyph", "vajra"]);
    // parsePovezane iz surovega md
    const raw = await readFile(join(root, "slovar", "vajra.md"), "utf8");
    assert.deepEqual(parsePovezane(raw), ["plazma"]);
    // značajni list vsebuje sekcijo
    const md = značajniListMarkdown(p2, "x");
    assert.ok(md.includes("## Povezane besede"));
    assert.ok(md.includes("- vajra"));
    // podvojena povezava se ne ponovi
    await slovarPovezi(root, "plazma", ["vajra"]);
    const p3 = await slovarPregled(root, "plazma");
    assert.deepEqual(p3.povezane.sort(), ["petroglyph", "vajra"]);
    // neveljavna beseda zavrnjena
    await assert.rejects(() => slovarPovezi(root, "plazma", ["!!"]), /neveljavna/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("značajniListMarkdown: struktura značajnega lista", async () => {
  const root = await pripraviProjekt();
  try {
    const p = await slovarPregled(root, "energija");
    const md = značajniListMarkdown(p, "opis X");
    for (const del of ["# energija", "## Opis", "## Znak", "## Lastnosti", "## Povezane celice znanja", "## Zadetki v virih"]) {
      assert.ok(md.includes(del), `manjka razdelek ${del}`);
    }
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
