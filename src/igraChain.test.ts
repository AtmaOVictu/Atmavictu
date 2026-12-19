import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  GENESIS_HASH,
  dodajPotezo,
  simulirajPotezo,
  canonicalJson,
  hashPoteza,
  loadOsnova,
  metaCelice,
  verifyIgra,
  verifyIgraChain,
  verifyOsnovaSeal,
} from "./igraChain.js";

import { createHash } from "node:crypto";

const OSNOVA_MD = [
  "# LICENSE-OSNOVA - gojisce (ward: ai stem cells)",
  "",
  "```json",
  JSON.stringify({
    osnova: "ward-ai-stem-cells",
    verzija: 1,
    celice: ["pogoj", "posledica", "trditev", "dokaz"],
    pravila: {
      poteza_rabiti_celice: ["pogoj", "posledica"],
      poteza_najvec_celic: 4,
      pravilo_najvec_znakov: 100,
    dokaz_mora_biti_v_verigi: true,
      veriga_datoteka: "igra.jsonl",
      zacetni_hash: GENESIS_HASH,
    },
  }),
  "```",
  "",
].join("\n");

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function makeRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "igra-chain-"));
  await writeFile(join(root, "LICENSE-OSNOVA.md"), OSNOVA_MD, "utf8");
  const bytes = Buffer.from(OSNOVA_MD.replace(/\r\n/g, "\n"), "utf8");
  await writeFile(
    join(root, "LICENSE-MANIFEST"),
    JSON.stringify({
      items: [
        {
          path: "LICENSE-OSNOVA.md",
          size_bytes: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        },
      ],
    }),
    "utf8",
  );
  return root;
}

function potezaLine(prev: string, seq: number, pravilo: string): string {
  const payload = { seq, celice: ["pogoj", "posledica"], pravilo, occurredAt: "2026-12-18T00:00:00Z", previousHash: prev };
  const hash = hashPoteza(prev, payload);
  return JSON.stringify({ ...payload, hash });
}

test("canonicalJson sortira ključe rekurzivno", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: [3, 1] } }), '{"a":{"c":[3,1],"d":2},"b":1}');
});

test("loadOsnova bere json blok iz LICENSE-OSNOVA.md", async () => {
  const root = await makeRoot();
  try {
    const o = loadOsnova(root);
    assert.deepEqual(o.celice, ["pogoj", "posledica", "trditev", "dokaz"]);
    assert.equal(o.pravila.pravilo_najvec_znakov, 100);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("verifyIgraChain: prazna veriga je PASS, dve potezi PASS, prirejena poteza FAIL", async () => {
  const root = await makeRoot();
  try {
    assert.equal(verifyIgraChain(root).status, "PASS");
    assert.equal(verifyIgraChain(root).steviloPotez, 0);

    const l1 = potezaLine(GENESIS_HASH, 1, "ce A potem B");
    const h1 = JSON.parse(l1).hash as string;
    const l2 = potezaLine(h1, 2, "A velja");
    await writeFile(join(root, "igra.jsonl"), `${l1}\n${l2}\n`, "utf8");
    const ok = verifyIgraChain(root);
    assert.equal(ok.status, "PASS");
    assert.equal(ok.steviloPotez, 2);
    assert.equal(ok.zadnjiHash, JSON.parse(l2).hash);

    const tampered = `${l1}\n${l2}`.replace("ce A potem B", "ce A potem C") + "\n";
    await writeFile(join(root, "igra.jsonl"), tampered, "utf8");
    const bad = verifyIgraChain(root);
    assert.equal(bad.status, "FAIL");
    assert.ok(bad.napake.length > 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("verifyIgraChain: dokaz, ki ne kaže na obstoječo potezo, je FAIL", async () => {
  const root = await makeRoot();
  try {
    const l1 = potezaLine(GENESIS_HASH, 1, "ce A potem B");
    const h1 = JSON.parse(l1).hash as string;
    const payload2 = { seq: 2, celice: ["pogoj", "posledica", "dokaz"], pravilo: "sledi", occurredAt: "2026-12-18T00:00:00Z", previousHash: h1, dokaz: ["0".repeat(64)] };
    const l2 = JSON.stringify({ ...payload2, hash: hashPoteza(h1, payload2) });
    await writeFile(join(root, "igra.jsonl"), l1 + "\n" + l2 + "\n", "utf8");
    const bad = verifyIgraChain(root);
    assert.equal(bad.status, "FAIL");
    assert.ok(bad.napake.some((n) => n.includes("dokaz")));
    const payload3 = { ...payload2, dokaz: [h1] };
    const l3 = JSON.stringify({ ...payload3, hash: hashPoteza(h1, payload3) });
    await writeFile(join(root, "igra.jsonl"), l1 + "\n" + l3 + "\n", "utf8");
    assert.equal(verifyIgraChain(root).status, "PASS");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("verifyOsnovaSeal: PASS ob ujemanju, FAIL ob prirejeni osnovi", async () => {
  const root = await makeRoot();
  try {
    assert.equal(verifyOsnovaSeal(root).status, "PASS");
    await writeFile(join(root, "LICENSE-OSNOVA.md"), OSNOVA_MD + "prirejeno\n", "utf8");
    assert.equal(verifyOsnovaSeal(root).status, "FAIL");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("verifyIgra zdruzi verigo in pecat", async () => {
  const root = await makeRoot();
  try {
    await writeFile(join(root, "igra.jsonl"), potezaLine(GENESIS_HASH, 1, "ok") + "\n", "utf8");
    const r = verifyIgra(root);
    assert.equal(r.ok, true);
    assert.deepEqual(r.lines, ["IGRA VERIGA: PASS (potez: 1)", "OSNOVA PECAT: PASS"]);
    await rm(join(root, "LICENSE-OSNOVA.md"), { force: true });
    const r2 = verifyIgra(root);
    assert.equal(r2.ok, false);
    assert.equal(r2.seal.status, "MANJKA");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("verifyIgra: brez igre (ni igra.jsonl, ni OSNOVE) je NI_V_UPORABI in ok", async () => {
  const root = await mkdtemp(join(tmpdir(), "igra-prazno-"));
  try {
    const r = verifyIgra(root);
    assert.equal(r.ok, true);
    assert.equal(r.seal.status, "NI_V_UPORABI");
    assert.match(r.lines[1]!, /NI_V_UPORABI/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("hashPoteza je sha256(previousHash + kanonicni payload)", () => {
  const payload = { seq: 1, pravilo: "x" };
  assert.equal(hashPoteza(GENESIS_HASH, payload), sha256Hex(GENESIS_HASH + canonicalJson(payload)));
});

test("dodajPoteza: zapis, validacija celic in dokazov", async () => {
  const root = await makeRoot();
  try {
    assert.throws(() => dodajPotezo(root, [], "x"), /vsaj eno celico/);
    assert.throws(() => dodajPotezo(root, ["neznana"], "x"), /neznana celica/);
    assert.throws(() => dodajPotezo(root, ["trditev"], "x"), /pogoj/);
    assert.throws(() => dodajPotezo(root, ["pogoj", "posledica"], ""), /1\.\./);
    const e1 = dodajPotezo(root, ["pogoj", "posledica"], "ce A potem B");
    assert.equal(e1.seq, 1);
    assert.equal(verifyIgraChain(root).status, "PASS");
    // dokaz brez reference -> napaka
    assert.throws(() => dodajPotezo(root, ["pogoj", "posledica", "dokaz"], "sledi"), /dokaz/);
    assert.throws(() => dodajPotezo(root, ["pogoj", "posledica", "dokaz"], "sledi", ["0".repeat(64)]), /ni hash/);
    const e2 = dodajPotezo(root, ["pogoj", "posledica", "dokaz"], "sledi iz #1", [e1.hash]);
    assert.equal(e2.seq, 2);
    assert.deepEqual(e2.dokaz, [e1.hash]);
    const chain = verifyIgraChain(root);
    assert.equal(chain.status, "PASS");
    assert.equal(chain.steviloPotez, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("simulirajPotezo: veljavna/neveljavna brez zapisa v verigo", async () => {
  const root = await makeRoot();
  try {
    const s1 = simulirajPotezo(root, ["pogoj", "posledica"], "ce A potem B");
    assert.equal(s1.veljavna, true);
    assert.ok(s1.predvidenHash && s1.predvidenHash.length === 64);
    assert.equal(s1.steviloPotez, 0);
    assert.equal(verifyIgraChain(root).steviloPotez, 0);
    const s2 = simulirajPotezo(root, ["trditev"], "x");
    assert.equal(s2.veljavna, false);
    assert.match(s2.napaka ?? "", /pogoj/);
    assert.equal(verifyIgraChain(root).steviloPotez, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("meta-celice: poteza 'nova celica: X' razširi igro od znotraj, nova celica je potem dovoljena", async () => {
  const root = await makeRoot();
  try {
    dodajPotezo(root, ["pogoj", "posledica"], "nova celica: energijaMoc");
    assert.deepEqual(metaCelice(root), ["energijaMoc"]);
    const p = dodajPotezo(root, ["pogoj", "posledica", "energijaMoc"], "ce energijaMoc, potem vecja moc");
    assert.equal(p.celice.length, 3);
    assert.equal(verifyIgraChain(root).status, "PASS");
    assert.throws(() => dodajPotezo(root, ["pogoj", "posledica", "neznanaX"], "x"), /neznana celica/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
