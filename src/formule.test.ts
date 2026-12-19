import assert from "node:assert/strict";
import test from "node:test";

import { evaluirajFormulo, izlusciFormulo, parseSpremenljivke } from "./formule.js";

test("izlusciFormulo: najde math blok, sicer null", () => {
  assert.equal(izlusciFormulo("# x\n```math\nE = m c^2\n```\n"), "E = m c^2");
  assert.equal(izlusciFormulo("brez bloka"), null);
  assert.equal(izlusciFormulo("```math\n```"), null);
});

test("evaluirajFormulo: osnovna aritmetika in prednost", () => {
  assert.equal(evaluirajFormulo("1+2*3", {}), 7);
  assert.equal(evaluirajFormulo("(1+2)*3", {}), 9);
  assert.equal(evaluirajFormulo("2^3^2", {}), 512); // ^ desno asociativna
  assert.equal(evaluirajFormulo("10/4", {}), 2.5);
  assert.equal(evaluirajFormulo("10%3", {}), 1);
  assert.equal(evaluirajFormulo("-3+5", {}), 2);
  assert.equal(evaluirajFormulo("--3", {}), 3);
  assert.equal(evaluirajFormulo("2.5*4", {}), 10);
});

test("evaluirajFormulo: spremenljivke (D&D slog: modifikator iz statistike)", () => {
  assert.equal(evaluirajFormulo("(sila-10)/2", { sila: 16 }), 3);
  assert.equal(evaluirajFormulo("E = m c^2", { m: 2, c: 3 }), 18); // vodilni "X =" in implicitna množitev
  assert.equal(evaluirajFormulo("2(3+4)", {}), 14);
  assert.throws(() => evaluirajFormulo("x+1", {}), /neznana spremenljivka 'x'/);
});

test("evaluirajFormulo: zavrne nevarne/zle vnose (brez eval)", () => {
  assert.throws(() => evaluirajFormulo("1/0", {}), /deljenje z nič/);
  assert.throws(() => evaluirajFormulo("1%0", {}), /deljenje z nič/);
  assert.throws(() => evaluirajFormulo("__import__('os')", {}), /nedovoljen znak/);
  assert.throws(() => evaluirajFormulo("open('x')", {}), /nedovoljen znak/);
  assert.throws(() => evaluirajFormulo("1..2", {}), /neveljavno število/);
  assert.throws(() => evaluirajFormulo("(1+2", {}), /manjka zaklepaj|nepričakovan konec/);
  assert.throws(() => evaluirajFormulo("", {}), /prazna formula/);
  assert.throws(() => evaluirajFormulo("1 & 2", {}), /nedovoljen znak/);
  assert.throws(() => evaluirajFormulo("1;2", {}), /nedovoljen znak/);
});

test("parseSpremenljivke: ime=vrednost", () => {
  assert.deepEqual(parseSpremenljivke(["m=3", "c=-2.5"]), { m: 3, c: -2.5 });
  assert.throws(() => parseSpremenljivke(["m3"]), /neveljavna spremenljivka/);
  assert.throws(() => parseSpremenljivke(["1m=3"]), /neveljavna spremenljivka/);
});
