/**
 * Varna evaluacija formul iz celic znanja (canon ```math bloki).
 *
 * Brez eval/Function: rekurzivni spust (razčlenjevalnik) podpira samo
 * števila, spremenljivke, + - * / % ^ ( ) in oklepaje. Vsak drugi znak -> napaka.
 * Deterministično in preverljivo: ista formula + iste spremenljivke = isti rezultat.
 */
import { beriDatoteko } from "./canonPregled.js";

export function izlusciFormulo(vsebina: string): string | null {
  const m = /```math\s*([\s\S]*?)```/.exec(vsebina);
  if (!m) return null;
  const f = m[1]!.trim();
  return f.length > 0 ? f : null;
}

interface Token {
  kind: "num" | "ident" | "op" | "lparen" | "rparen";
  value: string;
}

function tokeniziraj(formula: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let pik = 0;
      while (j < formula.length && /[0-9.]/.test(formula[j]!)) {
        if (formula[j] === ".") pik++;
        j++;
      }
      const raw = formula.slice(i, j);
      if (pik > 1 || raw === ".") throw new Error(`neveljavno število '${raw}' v formuli`);
      tokens.push({ kind: "num", value: raw });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < formula.length && /[A-Za-z0-9_]/.test(formula[j]!)) j++;
      tokens.push({ kind: "ident", value: formula.slice(i, j) });
      i = j;
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen", value: ch });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen", value: ch });
      i++;
      continue;
    }
    throw new Error(`nedovoljen znak '${ch}' v formuli (dovoljeni: števila, spremenljivke, + - * / % ^ ( ))`);
  }
  return tokens;
}

class Razclenjevalnik {
  private pos = 0;
  constructor(
    private tokens: Token[],
    private spremenljivke: Record<string, number>,
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private vzemi(): Token {
    const t = this.tokens[this.pos];
    if (!t) throw new Error("konec formule (nepričakovan konec izraza)");
    this.pos++;
    return t;
  }

  parse(): number {
    const v = this.izraz();
    if (this.pos !== this.tokens.length) throw new Error("ostanek žetonov za izrazom (neujemanje oklepajev?)");
    return v;
  }

  private izraz(): number {
    let v = this.term();
    while (this.peek()?.kind === "op" && (this.peek()!.value === "+" || this.peek()!.value === "-")) {
      const op = this.vzemi().value;
      const d = this.term();
      v = op === "+" ? v + d : v - d;
    }
    return v;
  }

  private term(): number {
    let v = this.faktor();
    while (this.peek()?.kind === "op" && ["*", "/", "%"].includes(this.peek()!.value)) {
      const op = this.vzemi().value;
      const d = this.faktor();
      if (op === "*") v = v * d;
      else if (op === "/") {
        if (d === 0) throw new Error("deljenje z nič v formuli");
        v = v / d;
      } else {
        if (d === 0) throw new Error("deljenje z nič (modulo) v formuli");
        v = v % d;
      }
    }
    return v;
  }

  private faktor(): number {
    let v = this.unarni();
    if (this.peek()?.kind === "op" && this.peek()!.value === "^") {
      this.vzemi();
      const e = this.faktor(); // ^ je desno asociativna
      v = Math.pow(v, e);
    }
    return v;
  }

  private unarni(): number {
    const t = this.peek();
    if (t?.kind === "op" && (t.value === "-" || t.value === "+")) {
      this.vzemi();
      const v = this.unarni();
      return t.value === "-" ? -v : v;
    }
    return this.osnovni();
  }

  private osnovni(): number {
    const t = this.vzemi();
    if (t.kind === "num") return Number(t.value);
    if (t.kind === "ident") {
      if (!(t.value in this.spremenljivke)) {
        throw new Error(`neznana spremenljivka '${t.value}' (podane: ${Object.keys(this.spremenljivke).join(", ") || "nič"})`);
      }
      return this.spremenljivke[t.value]!;
    }
    if (t.kind === "lparen") {
      const v = this.izraz();
      const zap = this.vzemi();
      if (zap.kind !== "rparen") throw new Error("manjka zaklepaj ) v formuli");
      return v;
    }
    throw new Error(`nepričakovan žeton '${t.value}' v formuli`);
  }
}

/** Pripravi formulo: odstrani vodilni "X =" (definicija) in vstavi implicitno množenje (m c^2 -> m*c^2). */
function pripraviFormulo(formula: string): string {
  let f = formula.trim();
  const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([\s\S]+)$/.exec(f);
  if (m) f = m[2]!;
  f = f.replace(/(\d)(?=[A-Za-z_(])/g, "$1*");
  f = f.replace(/([A-Za-z_0-9)])\s+(?=[A-Za-z_(]|\d)/g, "$1*");
  f = f.replace(/(\))(?=[A-Za-z_(]|\d)/g, ")*");
  f = f.replace(/([A-Za-z_])\(/g, "$1*(");
  return f;
}

export function evaluirajFormulo(formula: string, spremenljivke: Record<string, number>): number {
  const tokens = tokeniziraj(pripraviFormulo(formula));
  if (tokens.length === 0) throw new Error("prazna formula");
  const rezultat = new Razclenjevalnik(tokens, spremenljivke).parse();
  if (!Number.isFinite(rezultat)) throw new Error("rezultat ni končno število");
  return rezultat;
}

export function parseSpremenljivke(raw: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of raw) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(-?\d+(?:\.\d+)?)$/.exec(item.trim());
    if (!m) throw new Error(`neveljavna spremenljivka '${item}' (pričakovano: ime=stevilo, npr. m=3)`);
    out[m[1]!] = Number(m[2]);
  }
  return out;
}

export interface FormulaRezultat {
  datoteka: string;
  formula: string | null;
  spremenljivke: Record<string, number>;
  rezultat: number | null;
  napaka: string | null;
}

export async function formulaIzDatoteke(
  projectRoot: string,
  rel: string,
  spremenljivke: Record<string, number>,
): Promise<FormulaRezultat> {
  const vsebina = await beriDatoteko(projectRoot, rel);
  if (vsebina.binarna) {
    return { datoteka: rel, formula: null, spremenljivke, rezultat: null, napaka: "binarna datoteka" };
  }
  const formula = izlusciFormulo(vsebina.vsebina);
  if (!formula) {
    return { datoteka: rel, formula: null, spremenljivke, rezultat: null, napaka: "datoteka nima ```math bloka" };
  }
  try {
    const rezultat = evaluirajFormulo(formula, spremenljivke);
    return { datoteka: rel, formula, spremenljivke, rezultat, napaka: null };
  } catch (error) {
    return { datoteka: rel, formula, spremenljivke, rezultat: null, napaka: error instanceof Error ? error.message : String(error) };
  }
}
