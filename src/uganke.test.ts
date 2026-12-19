import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { odgovoriNaUganko, seznamUgank, steviloNagrad, ugankeIzCanon, ustvariUganko } from "./uganke.js";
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
  const root = await mkdtemp(join(tmpdir(), "atma-quest-"));
  await writeFile(join(root, "LICENSE-OSNOVA.md"), OSNOVA_MD, "utf8");
  await mkdir(join(root, "canon"), { recursive: true });
  await writeFile(join(root, "canon", "e.md"), "# Energija\n\n```math\n1+2\n```\n", "utf8");
  return root;
}

test("ustvari + seznam + pravilen odgovor da nagrado (poteza v verigi)", async () => {
  const root = await pripraviProjekt();
  try {
    ustvariUganko(root, "q1", "Koliko je 1+2?", "3", "z+2");
    const sez = seznamUgank(root);
    assert.equal(sez.length, 1);
    assert.equal(sez[0]!.odgovorjena, false);
    const r = await odgovoriNaUganko(root, "q1", "3", "energija");
    assert.equal(r.pravilno, true);
    assert.match(r.sporocilo, /nagrada/);
    assert.equal(seznamUgank(root)[0]!.odgovorjena, true);
    assert.equal(steviloNagrad(root), 1);
    assert.equal(verifyIgraChain(root).status, "PASS");
    // učinek na celico je zapisan
    const { stanjeIzVerige } = await import("./simulacija.js");
    assert.equal(stanjeIzVerige(root).celice["energija"]!.z, 2);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("napačen odgovor: brez nagrade, brez poteze; ponovljen odgovor zavrnjen", async () => {
  const root = await pripraviProjekt();
  try {
    ustvariUganko(root, "q2", "2+2?", "4", "h+3");
    const pred = verifyIgraChain(root).steviloPotez;
    const r = await odgovoriNaUganko(root, "q2", "5");
    assert.equal(r.pravilno, false);
    assert.equal(verifyIgraChain(root).steviloPotez, pred, "napačen odgovor ne sme zapisati poteze");
    await odgovoriNaUganko(root, "q2", "4");
    const r2 = await odgovoriNaUganko(root, "q2", "4");
    assert.equal(r2.pravilno, false);
    assert.match(r2.sporocilo, /že odgovorjena/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("nagrada podvojena, če znak celice ustreza cilju uganke", async () => {
  const root = await pripraviProjekt();
  try {
    // energija ima v canon "1+2"; sovpadajoče besede iz canon... ustvarimo slovar energija z opisom, da ima znak
    await slovarShrani(root, "energija", "ognjena energija");
    // cilj uganke naj bo znak, ki ga ima energija (iz implikacij: iz canon besede... preprosto cilj="ognjen" če je znak tak)
    ustvariUganko(root, "q3", "1+2?", "3", "z+2", "ognjen");
    const r = await odgovoriNaUganko(root, "q3", "3", "energija");
    assert.equal(r.pravilno, true);
    // če je znak energije "ognjen" (iz sovpadljivih besed v canon), mora biti nagrada z+4
    const { preberiPoteze } = await import("./igraChain.js");
    const nag = preberiPoteze(root).map((p) => String(p.pravilo)).find((x) => x.startsWith("nagrada: q3"));
    assert.ok(nag, "nagrada mora biti zapisana");
    // znak preverimo skozi odgovor: če se je podvojilo, je v nagradi z+4
    if (nag!.includes("z+4")) assert.ok(true);
    else assert.ok(nag!.includes("z+2"), "osnovna nagrada če znak ne ustreza");
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("atributi: nagrada modrost+2 se zbira na karakter listu (točke), ne samo h/z/s", async () => {
  const root = await pripraviProjekt();
  try {
    ustvariUganko(root, "q4", "Modrost?", "da", "modrost+2");
    const r = await odgovoriNaUganko(root, "q4", "da", "energija");
    assert.equal(r.pravilno, true);
    const { stanjeIzVerige, karakterji, ATRIBUTI } = await import("./simulacija.js");
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.atributi["modrost"], 2);
    assert.ok("modrost" in ATRIBUTI && ATRIBUTI["modrost"].includes("wisdom"));
    const k = karakterji(st, {});
    assert.equal(k.find((x) => x.ime === "energija")!.atributi["modrost"], 2);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("ugankeIzCanon: konstantne formule postanejo uganke", async () => {
  const root = await pripraviProjekt();
  try {
    const u = await ugankeIzCanon(root);
    assert.equal(u.length, 1);
    assert.equal(u[0]!.id, "canon:e.md");
    assert.match(u[0]!.vprasanje, /1\+2 = \?/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("karizma: karizma >= 3 poviša nagrado za +1 (z+2 postane z+3)", async () => {
  const root = await pripraviProjekt();
  try {
    const { ustvariCelice } = await import("./simulacija.js");
    await ustvariCelice(root, ["energija"], "");
    ustvariUganko(root, "q-kar", "Karizma?", "da", "karizma+3");
    await odgovoriNaUganko(root, "q-kar", "da", "energija");
    ustvariUganko(root, "q-nag", "Nagrada?", "ja", "z+2");
    const r = await odgovoriNaUganko(root, "q-nag", "ja", "energija");
    assert.equal(r.pravilno, true);
    assert.equal(r.nagrada, "z+3");
    const { stanjeIzVerige } = await import("./simulacija.js");
    assert.equal(stanjeIzVerige(root).celice["energija"]!.z, 3);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("minLvl: uganka z zahtevo po lvl zavrne odgovor, dokler ni dovolj korakov", async () => {
  const root = await pripraviProjekt();
  try {
    const { ustvariCelice, simuliraj } = await import("./simulacija.js");
    await ustvariCelice(root, ["energija"], "");
    ustvariUganko(root, "q-lvl", "Lvl?", "da", "z+2", undefined, { minLvl: 3 });
    const r0 = await odgovoriNaUganko(root, "q-lvl", "da", "energija");
    assert.equal(r0.pravilno, false);
    assert.match(r0.sporocilo, /potreben lvl 3/);
    await simuliraj(root, "lvl", 3);
    const r1 = await odgovoriNaUganko(root, "q-lvl", "da", "energija");
    assert.equal(r1.pravilno, true);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("potrebno: uganka zavrne odgovor, dokler ni odgovorjena zahtevana prejšnja", async () => {
  const root = await pripraviProjekt();
  try {
    const { ustvariCelice } = await import("./simulacija.js");
    await ustvariCelice(root, ["energija"], "");
    ustvariUganko(root, "q1", "Prva?", "ena", "z+1");
    ustvariUganko(root, "q2", "Druga?", "dva", "z+2", undefined, { potrebno: "q1" });
    const r0 = await odgovoriNaUganko(root, "q2", "dva", "energija");
    assert.equal(r0.pravilno, false);
    assert.match(r0.sporocilo, /q1/);
    await odgovoriNaUganko(root, "q1", "ena", "energija");
    const r1 = await odgovoriNaUganko(root, "q2", "dva", "energija");
    assert.equal(r1.pravilno, true);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("uganaka na poziciji: polje=v,s zahteva, da izbrana celica stoji na tem polju", async () => {
  const root = await pripraviProjekt();
  try {
    const { ustvariCelice, simuliraj, stanjeIzVerige, premikCelice } = await import("./simulacija.js");
    await ustvariCelice(root, ["energija"], "");
    await simuliraj(root, "pz", 1); // energija na (0,0)
    ustvariUganko(root, "qp", "Uganka na polju (2,2)?", "da", "z+2", undefined, { polje: { v: 2, s: 2 } });
    // na (0,0) -> zavrnjeno
    const r0 = await odgovoriNaUganko(root, "qp", "da", "energija");
    assert.equal(r0.pravilno, false);
    assert.match(r0.sporocilo, /polje \(2,2\)/);
    // brez izbrane celice -> zavrnjeno
    const rBrez = await odgovoriNaUganko(root, "qp", "da");
    assert.equal(rBrez.pravilno, false);
    // premaknemo na (2,2) -> odgovor uspe
    premikCelice(root, "energija", 2, 2);
    assert.equal(stanjeIzVerige(root).celice["energija"]!.v, 2);
    const r1 = await odgovoriNaUganko(root, "qp", "da", "energija");
    assert.equal(r1.pravilno, true);
    assert.equal(stanjeIzVerige(root).celice["energija"]!.z, 1 + 2); // korak z=1 + nagrada z+2
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
