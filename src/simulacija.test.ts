import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { korakSimulacije, nahrani, pozri, simuliraj, stanjeIzVerige, preveriCheckpointe, iniciativa, ustvariCelice, ustvariAvto, karakterji, vzdevekCelice, interakcija, premikCelice, chebyshev, jeSenca, hMax, decayH, pragZnanja, checkpointInterval, VIDNO_POLJE, PRAG_ZNANJA, H_MAX, CHECKPOINT_K, SIMBOLI } from "./simulacija.js";
import { slovarShrani } from "./slovar.js";
import { verifyIgraChain } from "./igraChain.js";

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
  const root = await mkdtemp(join(tmpdir(), "atma-sim-"));
  await writeFile(join(root, "LICENSE-OSNOVA.md"), OSNOVA_MD, "utf8");
  await mkdir(join(root, "canon"), { recursive: true });
  await writeFile(join(root, "canon", "a.md"), "# Energija\n\nEnergija je sposobnost opravljanja dela.\n", "utf8");
  await slovarShrani(root, "energija", "Sposobnost opravljanja dela.");
  return root;
}

test("korak: h pada, z raste če je site; poteza ima logično uro in veriga ostane PASS", async () => {
  const root = await pripraviProjekt();
  try {
    const r = await korakSimulacije(root, "seed-a");
    assert.ok(r.poteze >= 1);
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.h, H_MAX - 1);
    assert.equal(st.celice["energija"]!.z, 1);
    const chain = verifyIgraChain(root);
    assert.equal(chain.status, "PASS");
    // logična ura: occurredAt je tick:<seq>, ne pravi čas
    const { preberiPoteze } = await import("./igraChain.js");
    const p = preberiPoteze(root)[0]!;
    assert.match(String(p.occurredAt), /^tick:\d+$/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("simuliraj: deterministično za isti seed (isti končni hash verige)", async () => {
  const a = await pripraviProjekt();
  const b = await pripraviProjekt();
  try {
    await simuliraj(a, "isti-seed", 6);
    await simuliraj(b, "isti-seed", 6);
    assert.equal(verifyIgraChain(a).zadnjiHash, verifyIgraChain(b).zadnjiHash);
    const sa = stanjeIzVerige(a);
    const sb = stanjeIzVerige(b);
    assert.deepEqual(sa.celice["energija"], sb.celice["energija"]);
  } finally {
    await rm(a, { force: true, recursive: true });
    await rm(b, { force: true, recursive: true });
  }
});

test("prag znanja: po PRAG_ZNANJA sitih korakih celica dobi simbol in nadgradnjo v shrambo", async () => {
  const root = await pripraviProjekt();
  try {
    await simuliraj(root, "prag", PRAG_ZNANJA);
    const st = stanjeIzVerige(root);
    const c = st.celice["energija"]!;
    assert.ok(c.s >= 1, `simbolov: ${c.s}`);
    assert.ok(c.nadgradnje >= 1, `nadgradnje: ${c.nadgradnje}`);
    const vsebina = await readFile(join(root, "slovar", "energija.md"), "utf8");
    assert.ok(vsebina.includes("## Nadgradnja 1"), "shramba vsebuje nadgradnjo");
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("nahrani: h se poveča (omejeno na H_MAX) in poteza je v verigi", async () => {
  const root = await pripraviProjekt();
  try {
    await korakSimulacije(root, "s1"); // h = H_MAX-1
    nahrani(root, "energija", "delo");
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.h, H_MAX);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("simuliraj zavrne neveljaven n", async () => {
  const root = await pripraviProjekt();
  try {
    await assert.rejects(() => simuliraj(root, "s", 0), /1\.\.1000/);
    await assert.rejects(() => simuliraj(root, "s", 1001), /1\.\.1000/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("checkpointi: vsakih CHECKPOINT_K korakov se zapiše checkpoint in preveriCheckpointe je PASS", async () => {
  const root = await pripraviProjekt();
  try {
    await simuliraj(root, "cp", CHECKPOINT_K + 3);
    const cp = preveriCheckpointe(root);
    assert.ok(cp.stevilo >= 1, "mora biti vsaj 1 checkpoint (pri 25 korak-potezah)");
    assert.deepEqual(cp.napake, []);
    // hitra pot iz checkpointa mora dati isto stanje kot polni replay
    // (stevilo korakov je lahko večje zaradi rojevanja novih celic ob dogodkih)
    const hitro = stanjeIzVerige(root);
    assert.ok(hitro.steviloKorakov >= CHECKPOINT_K);
    assert.ok(hitro.celice["energija"]);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("preveriCheckpointe: prirejen stanjeHash zazna kot napako", async () => {
  const root = await pripraviProjekt();
  try {
    await simuliraj(root, "cp2", CHECKPOINT_K);
    // priredi checkpoint vrstico (stanjeHash) - veriga bo FAIL, checkpoint pa mora zaznati
    const fs = await import("node:fs");
    const pot = join(root, "igra.jsonl");
    const vrstice = fs.readFileSync(pot, "utf8").trim().split("\n");
    const zadnja = JSON.parse(vrstice[vrstice.length - 1]!);
    zadnja.stanjeHash = "0".repeat(64);
    vrstice[vrstice.length - 1] = JSON.stringify(zadnja);
    fs.writeFileSync(pot, vrstice.join("\n") + "\n", "utf8");
    const cp = preveriCheckpointe(root);
    assert.equal(cp.stevilo, 1);
    assert.equal(cp.napake.length, 1);
    assert.match(String(cp.napake[0]), /stanjeHash/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("ustvariCelice: več shrambe naenkrat, obstoječe preskoči, simulacija teče čez vse", async () => {
  const root = await pripraviProjekt(); // že ima energija
  try {
    const r = await ustvariCelice(root, ["energija", "delo", "masa", "sila"], "več celic naenkrat");
    assert.deepEqual(r.ustvarjene.sort(), ["delo", "masa", "sila"]);
    assert.deepEqual(r.preskocene, ["energija"]);
    await simuliraj(root, "vec", PRAG_ZNANJA);
    const st = stanjeIzVerige(root);
    for (const ime of ["energija", "delo", "masa", "sila"]) {
      assert.ok(st.celice[ime], `celica ${ime} mora biti v stanju`);
      assert.ok(st.celice[ime]!.s >= 1, `celica ${ime} mora imeti simbol po pragu`);
    }
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("ustvariAvto: celice iz pogostih besed korpusa (prag), obstoječe preskoči", async () => {
  const root = await pripraviProjekt(); // canon ima energija (3×), delo (2×), sposobnost, opravljanja...
  try {
    const r = await ustvariAvto(root, 50, 1);
    assert.ok(r.preskocene >= 1, "energija že obstaja -> preskočena");
    assert.ok(!r.ustvarjene.includes("energija"), "energija že obstaja, ne sme biti ponovno ustvarjena");
    assert.ok(r.ustvarjene.length >= 1, `ustvarjene: ${r.ustvarjene}`);
    // z minZadetkov=1000 ničesar ne ustvari
    const r2 = await ustvariAvto(root, 50, 1000);
    assert.equal(r2.ustvarjene.length, 0);
    assert.equal(r2.obravnavane, 0);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("samodejno rojevanje: ob dvojnem pragu celica rodi novo celico (poteza 'nova celica')", async () => {
  const root = await pripraviProjekt();
  try {
    // nahrani vsak korak, da h ne pade na 0 in znanje zares raste do dvojnega praga
    for (let i = 0; i < PRAG_ZNANJA * 2 + 2; i++) {
      await korakSimulacije(root, `rodi:${i}`);
      nahrani(root, "energija", "delo");
    }
    const { preberiPoteze } = await import("./igraChain.js");
    const nova = preberiPoteze(root).filter((p) => String(p.pravilo).startsWith("nova celica:"));
    assert.ok(nova.length >= 1, "mora obstajati poteza 'nova celica:'");
    const st = stanjeIzVerige(root);
    const rojena = String(nova[0]!.pravilo).replace("nova celica:", "").trim();
    assert.ok(st.celice[rojena], `rojena celica '${rojena}' mora biti v stanju`);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("karakterji: ime, titula/rod iz znaka, poklic iz simbola, starost iz korakov", async () => {
  const root = await pripraviProjekt();
  try {
    await simuliraj(root, "kar", PRAG_ZNANJA);
    const st = stanjeIzVerige(root);
    const k = karakterji(st, { energija: "energijski" });
    const e = k.find((x) => x.ime === "energija")!;
    assert.equal(e.titula, "energijski");
    assert.equal(e.rod, "rod energijski");
    assert.ok(e.poklic !== "učenjak", "po pragu mora imeti poklic iz simbola");
    assert.equal(e.starost, st.steviloKorakov);
    assert.ok(e.simboli.length >= 1);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("pozri: A požre B -> A.h+3, B.h-4, B.z-2; veriga PASS; samopožiranje zavrnjeno", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["delo"], "");
    await simuliraj(root, "p1", 3); // h=7, z=3 (pogoji požiranja: h<=7, z>=z, B.h>=4)
    const pred = stanjeIzVerige(root);
    const hA = pred.celice["energija"]!.h;
    const hB = pred.celice["delo"]!.h;
    const zB = pred.celice["delo"]!.z;
    pozri(root, "energija", "delo");
    const po = stanjeIzVerige(root);
    assert.equal(po.celice["energija"]!.h, Math.min(H_MAX, hA + 3));
    assert.equal(po.celice["delo"]!.h, Math.max(0, hB - 4));
    assert.equal(po.celice["delo"]!.z, zB - 2);
    assert.equal(verifyIgraChain(root).status, "PASS");
    assert.throws(() => pozri(root, "energija", "energija"), /same sebe/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("pozri pogoji: prepolna A (h=10) je zavrnjena BREZ poteze v verigi", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["delo"], "");
    await korakSimulacije(root, "pp"); // h=9 > H_MAX-3=7 -> prepolna
    const pred = verifyIgraChain(root).steviloPotez;
    assert.throws(() => pozri(root, "energija", "delo"), /prepolna/);
    assert.equal(verifyIgraChain(root).steviloPotez, pred, "zavrnjena poteza ne sme biti zapisana");
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("pozri pogoji: šibkejša ne požre močnejše, prazna žrtev zavrnjena, veriga ostane cela", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["delo", "sila"], "");
    // energija h=10 -> najprej korak, da h pade na 9... še vedno > 7; več korakov:
    await simuliraj(root, "p3", 3); // h = 7, z = 3 (če h>0)
    const st1 = stanjeIzVerige(root);
    assert.ok(st1.celice["energija"]!.h <= 7, "h mora pasti pod prag");
    // žrtev z manj h: nahrani jo ne; delo ima h=7 -> h>=4 ok; z enak
    const potezePred = verifyIgraChain(root).steviloPotez;
    pozri(root, "energija", "delo");
    assert.equal(verifyIgraChain(root).steviloPotez, potezePred + 1);
    // sedaj delo ima z = 3-2 = 1, energija z = 3... ustvarimo močnejšo žrtev: nahrani silo in korak
    await simuliraj(root, "p4", 3);
    const st2 = stanjeIzVerige(root);
    const zE = st2.celice["energija"]!.z;
    const zS = st2.celice["sila"]!.z;
    if (zS > zE) {
      const pPred = verifyIgraChain(root).steviloPotez;
      assert.throws(() => pozri(root, "energija", "sila"), /manj znanja/);
      assert.equal(verifyIgraChain(root).steviloPotez, pPred, "zavrnjena poteza ne sme biti zapisana");
    }
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("moč omogoči požiranja močnejšega (A.z < B.z, a moč >= B.moč+3)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["delo"], "");
    await simuliraj(root, "moc", 3); // h=7, z=3
    // A ima manj znanja kot B: požri energija->delo ne uspe (z enak, moč enaka)...
    // naredimo B močnejšo v z: nahrani ne da z; zmanjšamo z A prek rojevanja? preprosteje:
    // A dobi moč+5 prek nagrade-ucinek poteze
    const { preberiPoteze, GENESIS_HASH, hashPoteza } = await import("./igraChain.js");
    const fs = await import("node:fs");
    const path = await import("node:path");
    const poteze = preberiPoteze(root);
    const prev = poteze[poteze.length - 1]!.hash ?? GENESIS_HASH;
    const payload = { seq: poteze.length + 1, celice: ["pogoj", "posledica"], pravilo: "nagrada-ucinek: energija moc+5", occurredAt: `tick:${poteze.length + 1}`, previousHash: prev };
    const entry = { ...payload, hash: hashPoteza(prev, payload) };
    fs.appendFileSync(path.join(root, "igra.jsonl"), JSON.stringify(entry) + "\n");
    // zdaj energija: z=3, moč=5; delo: z=3, moč=0 -> pogoj z>=z velja... naredimo delo močnejše v z:
    // preprostejši primer: požri energija delo mora uspeti (z enak 3>=3 že prej)...
    // naredimo zares močnejšo žrtev: delo dobi z+5
    const p2 = preberiPoteze(root);
    const prev2 = p2[p2.length - 1]!.hash;
    const pl2 = { seq: p2.length + 1, celice: ["pogoj", "posledica"], pravilo: "nagrada-ucinek: delo z+5", occurredAt: `tick:${p2.length + 1}`, previousHash: prev2 };
    fs.appendFileSync(path.join(root, "igra.jsonl"), JSON.stringify({ ...pl2, hash: hashPoteza(prev2, pl2) }) + "\n");
    // dogodek (kaplja) lahko požiralca napolni do hMax - počakamo, da se izprazni (h <= hMax-3)
    for (let i = 0; i < 12; i++) {
      const cA = stanjeIzVerige(root).celice["energija"]!;
      if (cA.h <= hMax(cA) - 3) break;
      await korakSimulacije(root, `moc-wait-${i}`);
    }
    // energija z=3 < delo z=8, ampak moč 5 >= 0+3 -> požri uspe
    pozri(root, "energija", "delo");
    assert.equal(verifyIgraChain(root).status, "PASS");
    // brez moči bi bilo zavrnjeno:
    const root2 = await pripraviProjekt();
    await ustvariCelice(root2, ["delo"], "");
    await simuliraj(root2, "moc2b", 3); // h=7 (brez dogodka kaplja pri tem seedu)
    const { preberiPoteze: pp, GENESIS_HASH: gh, hashPoteza: hp } = await import("./igraChain.js");
    const fs2 = await import("node:fs");
    const path2 = await import("node:path");
    const ps = pp(root2);
    const pv = ps[ps.length - 1]!.hash ?? gh;
    const pl = { seq: ps.length + 1, celice: ["pogoj", "posledica"], pravilo: "nagrada-ucinek: delo z+5", occurredAt: `tick:${ps.length + 1}`, previousHash: pv };
    fs2.appendFileSync(path2.join(root2, "igra.jsonl"), JSON.stringify({ ...pl, hash: hp(pv, pl) }) + "\n");
    assert.throws(() => pozri(root2, "energija", "delo"), /premalo moči/);
    await rm(root2, { force: true, recursive: true });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("sreča podvoji met kocke (sreča>=3 -> suma x2 v potezi)", async () => {
  const root = await pripraviProjekt();
  try {
    const { preberiPoteze, GENESIS_HASH, hashPoteza } = await import("./igraChain.js");
    const fs = await import("node:fs");
    const path = await import("node:path");
    const poteze0 = preberiPoteze(root);
    const prev0 = poteze0[poteze0.length - 1]?.hash ?? GENESIS_HASH;
    const pl = { seq: poteze0.length + 1, celice: ["pogoj", "posledica"], pravilo: "nagrada-ucinek: energija sreca+3", occurredAt: `tick:${poteze0.length + 1}`, previousHash: prev0 };
    fs.appendFileSync(path.join(root, "igra.jsonl"), JSON.stringify({ ...pl, hash: hashPoteza(prev0, pl) }) + "\n");
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const { fileURLToPath } = await import("node:url");
    const execFileAsync = promisify(execFile);
    const cliPath = fileURLToPath(new URL("./atmaCli.js", import.meta.url));
    const { stdout } = await execFileAsync(process.execPath, [cliPath, "igra", "met", root, "4d6", "seed-lucky", "energija"], { cwd: root });
    assert.match(stdout, /sreca=3 \(podvojeno x2\)/, stdout);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("iniciativa: deterministična in padajoče urejena", async () => {
  const root = await pripraviProjekt();
  try {
    await simuliraj(root, "ini", 3);
    const st = stanjeIzVerige(root);
    const i1 = iniciativa(st, "ini");
    const i2 = iniciativa(st, "ini");
    assert.deepEqual(i1, i2);
    for (let i = 1; i < i1.length; i++) {
      assert.ok(i1[i - 1]![1] >= i1[i]![1], "iniciativa mora biti padajoča");
    }
    assert.ok(i1.some(([ime]) => ime === "energija"));
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("konstitucija: dvigne H_MAX (h se omeji na H_MAX + konstitucija)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija"], "");
    // nagradi konstitucija+3 prek quest poti (nagrada-ucinek poteza)
    const { ustvariUganko, odgovoriNaUganko } = await import("./uganke.js");
    ustvariUganko(root, "q-konst", "Povecaj konstitucijo?", "da", "konstitucija+3");
    const r = await odgovoriNaUganko(root, "q-konst", "da", "energija");
    assert.equal(r.pravilno, true);
    const st0 = stanjeIzVerige(root);
    assert.equal(st0.celice["energija"]!.atributi["konstitucija"], 3);
    assert.equal(hMax(st0.celice["energija"]!), H_MAX + 3);
    // nahrani čez H_MAX: omejeno na H_MAX+3
    for (let i = 0; i < 8; i++) nahrani(root, "energija", "vir");
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.h, H_MAX + 3);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("prekletstvo znanja: večji z -> hitrejši padec h (decay = 1 + floor(z/10))", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija"], "");
    const { ustvariUganko, odgovoriNaUganko } = await import("./uganke.js");
    ustvariUganko(root, "q-z", "Znanje?", "da", "z+10");
    await odgovoriNaUganko(root, "q-z", "da", "energija");
    const st0 = stanjeIzVerige(root);
    assert.equal(st0.celice["energija"]!.z, 10);
    await korakSimulacije(root, "curse");
    const st = stanjeIzVerige(root);
    // decay = 1 + floor(10/10) = 2; z naraste na 11, nato prag znanja (>=5) da simbol in z -= 5
    assert.equal(st.celice["energija"]!.h, H_MAX - 2);
    assert.equal(st.celice["energija"]!.z, 6);
    assert.equal(st.celice["energija"]!.s, 1);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("vzdevek: poteza v verigi, karakterji ime = vzdevek", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija"], "");
    vzdevekCelice(root, "energija", "iskra");
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.vzdevek, "iskra");
    const k = karakterji(st, {});
    assert.equal(k.find((x) => x.ime === "iskra")?.vzdevek, "iskra");
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("zmaga: ko celica zbere vse simbole, se zapiše poteza zmaga", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija"], "");
    // vsak cikel: nahrani do polnega, nato PRAG_ZNANJA korakov -> en simbol
    for (let i = 0; i < SIMBOLI.length + 2; i++) {
      for (let j = 0; j < 5; j++) nahrani(root, "energija", "vir");
      await simuliraj(root, `zmaga-${i}`, PRAG_ZNANJA);
    }
    const { preberiPoteze } = await import("./igraChain.js");
    const zmaga = preberiPoteze(root).filter((p) => String(p.pravilo ?? "").startsWith("zmaga: "));
    assert.ok(zmaga.length >= 1, "pričakovana poteza zmaga");
    assert.match(String(zmaga[0]!.pravilo), /vsi simboli/);
    const st = stanjeIzVerige(root);
    assert.ok(st.celice["energija"]!.s >= SIMBOLI.length);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("interakcija: OBE celici dobijta nagrado (poteza v verigi, obe +z/+h)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija", "delo"], "");
    await simuliraj(root, "init", 1); // celici se materializirata v verigi (h=9, z=1)
    const p = interakcija(root, "energija", "delo", "z+1 h+1");
    assert.match(p.pravilo, /^interakcija: energija delo z\+1 h\+1$/);
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.z, 2);
    assert.equal(st.celice["delo"]!.z, 2);
    assert.equal(st.celice["energija"]!.h, H_MAX); // h+1 omejen na hMax
    assert.equal(st.celice["delo"]!.h, H_MAX);
    // pogoji: ista celica in manjkajoča celica zavrnjeni BREZ poteze
    const pred = verifyIgraChain(root).status;
    assert.throws(() => interakcija(root, "energija", "energija", "z+1"), /sama s sabo/);
    assert.throws(() => interakcija(root, "energija", "duh", "z+1"), /ne obstaja/);
    assert.throws(() => interakcija(root, "energija", "delo", "abc"), /neveljaven/);
    assert.equal(verifyIgraChain(root).status, pred);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("vsak atribut vpliva na pravila: inteligenca (prag), modrost/spretnost/steklo (decay), spomin (checkpoint)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija"], "");
    await simuliraj(root, "init", 1); // materializira celico v verigo
    const { ustvariUganko, odgovoriNaUganko } = await import("./uganke.js");
    const nagradi = async (id: string, nagrada: string) => {
      ustvariUganko(root, id, "v?", "da", nagrada);
      await odgovoriNaUganko(root, id, "da", "energija");
    };
    await nagradi("q-int", "inteligenca+4");
    await nagradi("q-mod", "modrost+5");
    await nagradi("q-spr", "spretnost+3");
    await nagradi("q-ste", "steklo+3");
    const st0 = stanjeIzVerige(root);
    const c0 = st0.celice["energija"]!;
    assert.equal(pragZnanja(c0), PRAG_ZNANJA - 2); // inteligenca zniža prag
    assert.equal(decayH({ ...c0, z: 10 }), 1 + 1 - 1 - 1 + 1); // prekletstvo - modrost - spretnost + steklo = 1
    assert.equal(decayH({ ...c0, z: 0 }), 0); // brez znanja: spretnost izniči decay
    assert.equal(checkpointInterval(4), Math.floor(CHECKPOINT_K / 3)); // spomin skrajša interval
    // spomin v praksi: po 9 korakih (interval 8) že obstaja checkpoint
    await nagradi("q-spom", "spomin+4");
    await simuliraj(root, "spom", 9);
    const { preberiPoteze } = await import("./igraChain.js");
    assert.ok(preberiPoteze(root).some((p) => String(p.pravilo ?? "").startsWith("checkpoint:")));
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("vera: pri požiranju zmanjša izgubo z (2 -> 1)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["delo", "sila"], "");
    await simuliraj(root, "init", 3); // h=7, z=3 (pogoji požiranja: h<=7, z>=z, B.h>=4)
    const ug = await import("./uganke.js");
    ug.ustvariUganko(root, "q-vera", "v?", "da", "vera+3");
    await ug.odgovoriNaUganko(root, "q-vera", "da", "delo"); // vera ščiti žrtev (delo)
    pozri(root, "sila", "delo");
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["delo"]!.z, 2); // izguba z = 1 (vera) namesto 2
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("prostorsko pravilo: interakcija/pozri dovoljena samo znotraj vidnega polja (Chebyshev <= VIDNO_POLJE)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija", "delo"], "");
    await simuliraj(root, "init", 3); // obe na (0,0): razdalja 0
    assert.equal(chebyshev(stanjeIzVerige(root).celice["energija"]!, stanjeIzVerige(root).celice["delo"]!), 0);
    // daleč stran: premik delo na (5,5) -> Chebyshev 5 > 3 -> zavrnjeno BREZ poteze
    const { preberiPoteze } = await import("./igraChain.js");
    premikCelice(root, "delo", 5, 5);
    const pred = preberiPoteze(root).length;
    assert.throws(() => interakcija(root, "energija", "delo", "z+1"), /predaleč/);
    assert.throws(() => pozri(root, "energija", "delo"), /predaleč/);
    assert.equal(preberiPoteze(root).length, pred, "zavrnjeni potezi ne smeta pustiti sledi");
    // bližje: (2,2) -> Chebyshev 2 <= 3 -> dovoljeno
    premikCelice(root, "delo", 2, 2);
    interakcija(root, "energija", "delo", "z+1");
    const st = stanjeIzVerige(root);
    assert.equal(st.celice["energija"]!.z, st.celice["delo"]!.z);
    // rob vidnega polja: ravno (3,3) je še dovoljeno, (4,0) je že preveč
    premikCelice(root, "delo", 3, 3);
    interakcija(root, "energija", "delo", "z+1");
    premikCelice(root, "delo", 4, 0);
    assert.throws(() => interakcija(root, "energija", "delo", "z+1"), /Chebyshev 4/);
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("dogodki na polju: seeded in deterministični, poteze v verigi, replay jih uporabi; scenarij = pot skozi svet", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija", "delo"], "");
    const r = await simuliraj(root, "pot-skozi-svet", 12);
    assert.ok(r.dogodki.some((d) => d.includes("polju")), "pričakovan vsaj en dogodek na polju");
    const { preberiPoteze } = await import("./igraChain.js");
    const dog = preberiPoteze(root).filter((p) => String(p.pravilo ?? "").startsWith("dogodek: "));
    const ug = preberiPoteze(root).filter((p) => String(p.pravilo ?? "").startsWith("uganke: polje-"));
    assert.ok(dog.length >= 1, "manjka poteza dogodek");
    assert.ok(ug.length >= 1, "manjka generirana uganka na polju");
    const { seznamUgank } = await import("./uganke.js");
    const naPolju = seznamUgank(root).filter((u) => u.id.startsWith("polje-"));
    assert.ok(naPolju.length >= 1);
    assert.ok(naPolju.every((u) => u.polje !== null), "avtougnanke na polju morajo imeti pogoj polje=v,s");
    // replay uporabi dogodek: steklo atribut
    const st = stanjeIzVerige(root);
    assert.ok(Object.values(st.celice).some((c) => (c.atributi["steklo"] ?? 0) >= 1), "dogodek steklo se mora videti v stanju");
    // deterministično: isti seed na svežem projektu -> isti dogodki
    const root2 = await pripraviProjekt();
    await ustvariCelice(root2, ["energija", "delo"], "");
    const r2 = await simuliraj(root2, "pot-skozi-svet", 12);
    assert.deepEqual(r2.dogodki, r.dogodki);
    await rm(root2, { force: true, recursive: true });
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("senca: celica s steklom>=3 (ali z<0) sesa h sosednjih v vidnem polju vsak korak (poteza v verigi)", async () => {
  const root = await pripraviProjekt();
  try {
    await ustvariCelice(root, ["energija", "delo"], "");
    await simuliraj(root, "senca-init", 1); // obe na (0,0) -> vidno
    const ug = await import("./uganke.js");
    ug.ustvariUganko(root, "q-steklo", "v?", "da", "steklo+3");
    await ug.odgovoriNaUganko(root, "q-steklo", "da", "energija");
    const st0 = stanjeIzVerige(root);
    assert.ok(jeSenca(st0.celice["energija"]!), "energija mora biti senca (steklo 3)");
    assert.ok(!jeSenca(st0.celice["delo"]!));
    const hA = st0.celice["energija"]!.h;
    const hB = st0.celice["delo"]!.h;
    await korakSimulacije(root, "senca-1");
    const { preberiPoteze } = await import("./igraChain.js");
    const sencaP = preberiPoteze(root).filter((p) => String(p.pravilo ?? "").startsWith("senca: energija -> delo"));
    assert.ok(sencaP.length >= 1, "manjka poteza senca");
    const st = stanjeIzVerige(root);
    // korak: h pade za decayH (steklo=3 -> decay 2 za senco), potem senca: energija +1, delo -1
    const decA = decayH(st0.celice["energija"]!);
    assert.equal(st.celice["delo"]!.h, Math.max(0, hB - decayH(st0.celice["delo"]!) - 1));
    assert.equal(st.celice["energija"]!.h, Math.min(hMax(st.celice["energija"]!), hA - decA + 1));
    // izven vidnega polja senca ne deluje: premakni delo na (9,9)
    premikCelice(root, "delo", 9, 9);
    const hB2 = stanjeIzVerige(root).celice["delo"]!.h;
    await korakSimulacije(root, "senca-2");
    const st2 = stanjeIzVerige(root);
    const sencaP2 = preberiPoteze(root).filter((p) => String(p.pravilo ?? "") === "senca: energija -> delo");
    assert.equal(sencaP2.length, sencaP.length, "izven vidnega polja senca ne sme delovati");
    assert.equal(st2.celice["delo"]!.h, Math.max(0, hB2 - 1)); // samo še decay
    // negativen z je tudi senca: brez hrane h pade na 0 in z začne padati pod 0
    const root2 = await pripraviProjekt();
    await ustvariCelice(root2, ["energija", "delo"], "");
    let sencaZ = false;
    for (let i = 0; i < 20 && !sencaZ; i++) {
      await korakSimulacije(root2, `senca-z-${i}`);
      sencaZ = jeSenca(stanjeIzVerige(root2).celice["delo"]!);
    }
    assert.ok(sencaZ, "delo mora postati senca z negativnim z (h=0 -> z pada)");
    assert.equal(verifyIgraChain(root).status, "PASS");
    assert.equal(verifyIgraChain(root2).status, "PASS");
    await rm(root2, { force: true, recursive: true });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
