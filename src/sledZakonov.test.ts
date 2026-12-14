// Preizkus sledi: vsak zakon pove rojstvo in življenje, iskanje najde pot.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { buildLeksikon } from "./leksikonZakonov.js";
import { poisciSled, zgradiSledi } from "./sledZakonov.js";

describe("sled zakonov", () => {
  it("vsak zakon nosi rojstvo in življenje", () => {
    const { leksikon } = buildLeksikon([
      { organ: "beta", telo: "⟨ZAKON-A⟩ v beti" },
      { organ: "alfa", telo: "⟨ZAKON-A⟩ v alfi\n⟨pojem-b⟩ v alfi" },
    ]);
    const sledi = zgradiSledi(leksikon);
    const sled = poisciSled(sledi, "ZAKON-A");
    assert.ok(sled);
    assert.equal(sled?.rojstvo, "alfa");
    assert.deepEqual(sled?.zivljenje, ["alfa", "beta"]);
    assert.equal(sled?.razprsenost, 2);
  });

  it("iskanje najde tudi z oklepaji in brez", () => {
    const { leksikon } = buildLeksikon([{ organ: "alfa", telo: "⟨MOJ-ZAKON⟩" }]);
    const sledi = zgradiSledi(leksikon);
    assert.ok(poisciSled(sledi, "⟨MOJ-ZAKON⟩"));
    assert.ok(poisciSled(sledi, "MOJ-ZAKON"));
    assert.equal(poisciSled(sledi, "NI-GA"), undefined);
  });
});
