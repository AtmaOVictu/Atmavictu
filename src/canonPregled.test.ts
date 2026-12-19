import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { besedePregled, beriDatoteko, celicePregled, drevoOtroci, drevoProjekta, listCanon, poisciVse, tokeniziraj } from "./canonPregled.js";

async function narediProjekt(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "canon-pregled-"));
  await mkdir(join(root, "canon"), { recursive: true });
  await mkdir(join(root, "src"), { recursive: true });
  await mkdir(join(root, ".git"), { recursive: true });
  await mkdir(join(root, "node_modules"), { recursive: true });
  await writeFile(join(root, "canon/a.md"), "# Energija\n\nEnergija je sposobnost opravljanja dela.\n\n```math\nE = m c^2\n```\n");
  await writeFile(join(root, "canon/b.md"), "Entropija raste, energija pa ostaja.\n");
  await writeFile(join(root, "src/main.ts"), "kod");
  await writeFile(join(root, ".git/config"), "skrivaj");
  await writeFile(join(root, "node_modules/x.js"), "odvisnik");
  await writeFile(join(root, "slika.bin"), Buffer.from([0, 1, 2, 0, 3]));
  return root;
}

test("tokeniziraj razbije na besede z velikimi črkami in dolžino >= 2", () => {
  assert.deepEqual(tokeniziraj("Energija ENERGIJA in Gibanje!"), ["energija", "energija", "in", "gibanje"]);
  assert.deepEqual(tokeniziraj("a b xy"), ["xy"]);
});

test("besedePregled vrne vse besede brez omejitve in z zadetki", async () => {
  const root = await narediProjekt();
  try {
    const r = await besedePregled(root);
    const top = Object.fromEntries(r.top);
    assert.equal(top["energija"], 3); // a.md: naslov + tekst = 2, b.md: 1
    assert.equal(r.top[0]?.[0], "energija");
    assert.ok(r.unikatnih >= 4);
    assert.equal(r.top.length, r.unikatnih);
    assert.equal(r.presekano, false);
    const r2 = await besedePregled(root, "energ");
    assert.ok(r2.zadetki.some(([w]) => w === "energija"));
    assert.ok(r2.vrstice.some((v) => v.datoteka === "canon/a.md"));
    assert.equal(r2.prikazanihVrstic, r2.vsehVrstic);
    const r3 = await besedePregled(root, undefined, 2);
    assert.equal(r3.top.length, 2);
    assert.equal(r3.presekano, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("celicePregled izlušči naslov, opis, formulo in ključne besede", async () => {
  const root = await narediProjekt();
  try {
    const r = await celicePregled(root);
    assert.equal(r.stevilo, 2);
    const a = r.celice.find((c) => c.datoteka === "a.md");
    assert.ok(a);
    assert.equal(a.naslov, "Energija");
    assert.ok(a.opis.includes("sposobnost"));
    assert.ok(a.formula.includes("E = m c^2"));
    assert.ok(a.kljucneBesede.some(([w]) => w === "energija"));
    const b = r.celice.find((c) => c.datoteka === "b.md");
    assert.ok(b);
    assert.equal(b.formula, "");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("beriDatoteko zavrne izhod iz projekta, zazna binarno, prebere tekst", async () => {
  const root = await narediProjekt();
  try {
    const a = await beriDatoteko(root, "canon/a.md");
    assert.ok(a.vsebina.includes("Energija"));
    assert.equal(a.binarna, false);
    const bin = await beriDatoteko(root, "slika.bin");
    assert.equal(bin.binarna, true);
    assert.equal(bin.vsebina, "");
    await assert.rejects(beriDatoteko(root, "../ven.txt"));
    await assert.rejects(beriDatoteko(root, "canon"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("drevoProjekta ignorira .git in node_modules", async () => {
  const root = await narediProjekt();
  try {
    const d = await drevoProjekta(root, 5);
    assert.equal(d.presekano, false);
    const json = JSON.stringify(d.drevo);
    assert.ok(json.includes("src"));
    assert.ok(json.includes("canon"));
    assert.ok(!json.includes(".git"));
    assert.ok(!json.includes("node_modules"));
    assert.ok(!json.includes("skrivaj"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("drevoOtroci vrne samo en nivo mape (lenobno nalaganje)", async () => {
  const root = await narediProjekt();
  try {
    const vrh = await drevoOtroci(root, "");
    assert.ok(vrh.some((v) => v.ime === "canon" && v.vrsta === "mapa"));
    assert.ok(vrh.some((v) => v.ime === "src" && v.vrsta === "mapa"));
    assert.ok(!vrh.some((v) => v.ime === ".git" || v.ime === "node_modules"));
    const otrociCanon = await drevoOtroci(root, "canon");
    assert.deepEqual(otrociCanon.map((v) => v.ime), ["a.md", "b.md"]);
    assert.ok(otrociCanon[0]?.velikost !== undefined && (otrociCanon[0]?.velikost ?? 0) > 0);
    await assert.rejects(drevoOtroci(root, "../ven"));
    await assert.rejects(drevoOtroci(root, "canon/a.md"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("poisciVse najde v manifestu, registru, igri in canon", async () => {
  const root = await narediProjekt();
  try {
    await writeFile(join(root, "book.workbench.json"), JSON.stringify({ manifestVersion: "2", incomingTexts: [{ id: "incoming-0001", sourcePath: "incoming/incoming-0001.txt", status: "new", title: "iskalni-pojem v naslovu" }], fragments: [], insertions: [], concepts: [] }));
    await writeFile(join(root, "REGISTER-PREVERJANJ.jsonl"), '{"case_event":{"caseId":"C-1","type":"case.created","payload":{"claim":"iskalni-pojem v registru"}}}\n');
    await writeFile(join(root, "igra.jsonl"), '{"seq":1,"celice":["pogoj"],"pravilo":"iskalni-pojem v potezi","hash":"abc"}\n');
    await writeFile(join(root, "canon/iskalnik.md"), "vsebina z iskalni-pojem noter");
    const r = await poisciVse(root, "ISKALNI-POJEM");
    const viri = new Set(r.zadetki.map((z) => z.vir));
    assert.ok(viri.has("manifest"));
    assert.ok(viri.has("register"));
    assert.ok(viri.has("igra"));
    assert.ok(viri.has("canon"));
    assert.equal((await poisciVse(root, "   ")).stevilo, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("listCanon vrne urejen seznam canon datotek", async () => {
  const root = await narediProjekt();
  try {
    assert.deepEqual(await listCanon(root), ["a.md", "b.md"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
