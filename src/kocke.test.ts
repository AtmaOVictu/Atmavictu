import assert from "node:assert/strict";
import test from "node:test";

import { metKocke, parseIzrazKocke, praviloMeta } from "./kocke.js";

test("parseIzrazKocke: veljavni in neveljavni izrazi", () => {
  assert.deepEqual(parseIzrazKocke("4d6"), { n: 4, k: 6 });
  assert.deepEqual(parseIzrazKocke(" 1D20 "), { n: 1, k: 20 });
  assert.throws(() => parseIzrazKocke("d6"), /neveljaven/);
  assert.throws(() => parseIzrazKocke("0d6"), /1\.\.100/);
  assert.throws(() => parseIzrazKocke("101d6"), /1\.\.100/);
  assert.throws(() => parseIzrazKocke("4d1"), /2\.\.1000/);
  assert.throws(() => parseIzrazKocke("4d6+3"), /neveljaven/);
});

test("metKocke: determinističen za isti seed", () => {
  const a = metKocke("4d6", "seed-1");
  const b = metKocke("4d6", "seed-1");
  assert.deepEqual(a, b);
  assert.equal(a.rezultati.length, 4);
  for (const r of a.rezultati) assert.ok(r >= 1 && r <= 6, `kocka v območju 1..6, dobimo ${r}`);
  assert.equal(a.suma, a.rezultati.reduce((x, y) => x + y, 0));
});

test("metKocke: različen seed da (skoraj) vedno različen rezultat", () => {
  const a = metKocke("8d6", "seed-A");
  const b = metKocke("8d6", "seed-B");
  assert.notDeepEqual(a.rezultati, b.rezultati);
});

test("metKocke: neveljaven seed zavrnjen", () => {
  assert.throws(() => metKocke("4d6", "has space"), /seed/);
  assert.throws(() => metKocke("4d6", "x".repeat(65)), /seed/);
});

test("praviloMeta vsebuje izraz, seed in rezultate", () => {
  const r = metKocke("2d6", "abc");
  const p = praviloMeta(r.izraz, r.seed, r);
  assert.match(p, /^met: 2d6 seed=abc = \[\d+(, \d+)*\] suma=\d+$/);
});
