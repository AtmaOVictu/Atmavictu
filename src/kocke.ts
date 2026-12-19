/**
 * Verifiable kocke (D&D slog): determinističen met iz semena, zapisan v hash-verigo.
 *
 * Determinizem: isti (izraz, seed) vedno da isti rezultat na vsakem stroju,
 * ker je PRNG zapečen iz SHA256(seed). Met se zapiše kot poteza v igra.jsonl,
 * torej velja notarsko pravilo: met šteje samo, če ga verify vidi (v verigi).
 */
import { createHash } from "node:crypto";

export interface KockeRezultat {
  izraz: string;
  n: number;
  k: number;
  seed: string;
  rezultati: number[];
  suma: number;
}

export function parseIzrazKocke(izraz: string): { n: number; k: number } {
  const m = /^(\d{1,3})d(\d{1,4})$/.exec(izraz.trim().toLowerCase());
  if (!m) {
    throw new Error(`neveljaven izraz kocke '${izraz}' (pričakovano: NdK, npr. 4d6)`);
  }
  const n = Number(m[1]);
  const k = Number(m[2]);
  if (n < 1 || n > 100) throw new Error(`število kock mora biti 1..100 (dobimo ${n})`);
  if (k < 2 || k > 1000) throw new Error(`število stranic mora biti 2..1000 (dobimo ${k})`);
  return { n, k };
}

/** mulberry32 PRNG, zapečen iz prvih 4 bajtov SHA256(seed). */
function mulberry32(seedInt: number): () => number {
  let a = seedInt >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function metKocke(izraz: string, seed: string): KockeRezultat {
  const { n, k } = parseIzrazKocke(izraz);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(seed)) {
    throw new Error("seed mora biti 1..64 znakov iz [A-Za-z0-9_-]");
  }
  const h = createHash("sha256").update(seed, "utf8").digest();
  const rng = mulberry32(h.readUInt32BE(0));
  const rezultati = Array.from({ length: n }, () => 1 + Math.floor(rng() * k));
  const suma = rezultati.reduce((a, b) => a + b, 0);
  return { izraz: `${n}d${k}`, n, k, seed, rezultati, suma };
}

/** Pravilo poteze za met kocke (zapisano v verigo). */
export function praviloMeta(izraz: string, seed: string, rezultat: KockeRezultat): string {
  return `met: ${izraz} seed=${seed} = [${rezultat.rezultati.join(", ")}] suma=${rezultat.suma}`;
}
