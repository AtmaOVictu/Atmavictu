import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { runCaptureIncomingTextProof } from "./captureIncomingTextProof.js";
import { validateManifest, type WorkbenchManifest } from "./workbenchManifest.js";
import { getManifestPath, readManifestFromFile } from "./workbenchManifestRepository.js";
import { LEKSIKON_VERSION, buildLeksikon, buildLookupMap, coinKey, type LeksikonMeta } from "./leksikonZakonov.js";
import { readOrgans, readLeksikonJsonl, writeLeksikon } from "./leksikonZakonovRepository.js";
import { detectWreathDrift, readDeedWitnesses, readLivingDoor, verifyWreath } from "./wreath/index.js";
import { dodajPotezo, loadOsnova, simulirajPotezo, verifyIgra, verifyIgraChain } from "./igraChain.js";
import { metKocke, praviloMeta } from "./kocke.js";
import { formulaIzDatoteke, parseSpremenljivke } from "./formule.js";
import { materializirajPoglavje } from "./knjigaIzvoz.js";
import { izvoziKroniko } from "./kronikaIzvoz.js";
import { preberiNastavitveIgre, shraniNastavitveIgre } from "./nastavitveIgre.js";
import { slovarPregled, slovarPovezi, slovarSeznam, slovarShrani } from "./slovar.js";
import { celiceSimulacije, interakcija, iniciativa, karakterji, korakSimulacije, nahrani, pozri, preveriCheckpointe, premikCelice, simuliraj, stanjeIzVerige, ustvariAvto, ustvariCelice, vzdevekCelice, znakiZaCelice } from "./simulacija.js";
import { hashSeje, odgovoriNaUganko, seznamUgank, steviloNagrad, ugankeIzCanon, ustvariUganko } from "./uganke.js";
import { besedePregled, beriDatoteko, celicePregled, drevoOtroci, drevoProjekta, poisciVse } from "./canonPregled.js";

export type AtmaCliCommand =
  | {
      name: "capture";
      projectRoot: string;
      title: string;
      body: string;
    }
  | {
      name: "show";
      projectRoot: string;
    }
  | {
      name: "verify";
      projectRoot: string;
    }
  | {
      name: "leksikon";
      organiKoren: string;
      izhodMapa: string;
    }
  | {
      name: "najdi";
      leksikonPot: string;
      ime: string;
    }
  | {
      name: "wreath";
      subcommand: "verify" | "drift" | "report";
      projectRoot: string;
    }
  | {
      name: "svc";
      projectRoot: string;
      method: string;
      path: string;
      body: string | undefined;
      extraLibraryRoot: string | undefined;
    }
  | {
      name: "igra";
      subcommand: "stanje" | "poteza" | "simuliraj" | "preveri" | "met";
      projectRoot: string;
      pravilo: string;
      celice: string[];
      dokaz: string[];
      seed: string;
    }
  | { name: "besede"; projectRoot: string; query: string | undefined; limit: number | undefined }
  | { name: "celice"; projectRoot: string }
  | { name: "poisci"; projectRoot: string; query: string }
  | { name: "drevo"; projectRoot: string; maxGlobina: number | undefined }
  | { name: "drevo-otroci"; projectRoot: string; rel: string }
  | { name: "beri"; projectRoot: string; rel: string }
  | { name: "materializiraj"; projectRoot: string; chapterPath: string }
  | { name: "kronika-izvoz"; projectRoot: string; chapterPath: string }
  | { name: "nastavitve"; projectRoot: string; pari: string[] }
  | { name: "formula"; projectRoot: string; rel: string; spremenljivke: Record<string, number> }
  | { name: "slovar"; projectRoot: string; beseda: string }
  | { name: "slovar-seznam"; projectRoot: string }
  | { name: "slovar-shrani"; projectRoot: string; beseda: string; opis: string }
  | { name: "slovar-povezi"; projectRoot: string; beseda: string; cilji: string }
  | { name: "simulacija"; subcommand: "stanje" | "korak" | "simuliraj" | "scenarij" | "nahrani" | "ustvari" | "ustvari-avto" | "pozri" | "vzdevek" | "interakcija" | "premik"; projectRoot: string; seed: string; n: number; celica: string; vir: string; ucinek: string }
  | { name: "quest"; subcommand: "seznam" | "ustvari" | "iz-canon" | "odgovori"; projectRoot: string; id: string; vprasanje: string; odgovor: string; nagrada: string; cilj: string; minLvl: number; potrebno: string; polje: string };

export function parseAtmaCliArgs(argv: readonly string[]): AtmaCliCommand {
  const [commandName, ...rest] = argv;

  if (commandName === undefined || commandName.trim().length === 0) {
    throw new Error(
      "Usage: node build/src/atmaCli.js <capture|show|verify|leksikon|najdi|wreath|svc|igra|besede|celice|poisci|drevo|drevo-otroci|beri|materializiraj|kronika-izvoz|formula> <projectRoot> [...]\n       capture <root> <title> <body|@datoteka>   svc <projectRoot> <GET|POST|PATCH|PUT|DELETE> </api/...> [jsonBody|@datoteka] [extraLibraryRoot]\n       igra <stanje|poteza|simuliraj|preveri|met> <projectRoot> [pravilo] [celica1,celica2,...] [dokazHash1,...]\n       igra met <projectRoot> <NdK> <seed>   (verifiable met kocke, zapisano v verigo)\n       besede <projectRoot> [query] [limit]   celice <projectRoot>   poisci <projectRoot> <query>\n       drevo <projectRoot> [maxGlobina]   drevo-otroci <projectRoot> <potMape>   beri <projectRoot> <relPot>   (vsi izpišejo JSON)\n       materializiraj <projectRoot> <chapterPath>   kronika-izvoz <projectRoot> <chapterPath.md>   (izvoz zgodbe iz igra.jsonl v poglavje)   nastavitve <projectRoot> [kljuc=vrednost ...]   (nastavitve igre: nastavitve.json; brez argumentov izpiše)   formula <projectRoot> <relPot> [ime=vrednost ...]   (izpišeta JSON)\n       slovar <projectRoot> <beseda>   slovar-seznam <projectRoot>   slovar-shrani <projectRoot> <beseda> [opis]   slovar-povezi <projectRoot> <beseda> <b1,b2,...>   (izpišejo JSON; povezi so dvosmerne)\n       simulacija <stanje|korak|simuliraj|nahrani|pozri|vzdevek|interakcija|premik|scenarij> <projectRoot> [seed] [n] [celica] [vir]   (stanje izpiše JSON)\n       simulacija interakcija <root> <celicaA> <celicaB> [ucinek]   (OBE celici dobijta nagrado; poteza v verigi)\n       simulacija premik <root> <celica> <v> <s>   (premik na polje (v,s); vidno polje: Chebyshev<=3)\n       quest <seznam|ustvari|iz-canon|odgovori> <projectRoot> [...]   (seznam/iz-canon izpišeta JSON)",
    );
  }

  switch (commandName) {
    case "capture":
      return parseCaptureCommand(rest);
    case "show":
      return {
        name: "show",
        projectRoot: requireCliValue("show requires <projectRoot>.", rest[0]),
      };
    case "verify":
      return {
        name: "verify",
        projectRoot: requireCliValue("verify requires <projectRoot>.", rest[0]),
      };
    case "leksikon":
      return {
        name: "leksikon",
        organiKoren: requireCliValue("leksikon requires <organiKoren> <izhodMapa>.", rest[0]),
        izhodMapa: requireCliValue("leksikon requires <organiKoren> <izhodMapa>.", rest[1]),
      };
    case "najdi":
      return {
        name: "najdi",
        leksikonPot: requireCliValue("najdi requires <leksikonPot> <ime>.", rest[0]),
        ime: requireCliValue("najdi requires <leksikonPot> <ime>.", rest[1]),
      };
    case "wreath":
      return parseWreathCommand(rest);
    case "igra":
      return parseIgraCommand(rest);
    case "besede":
      return {
        name: "besede",
        projectRoot: requireCliValue("besede requires <projectRoot>.", rest[0]),
        query: rest[1],
        limit: rest[2] === undefined ? undefined : Number(rest[2]),
      };
    case "celice":
      return { name: "celice", projectRoot: requireCliValue("celice requires <projectRoot>.", rest[0]) };
    case "poisci":
      return {
        name: "poisci",
        projectRoot: requireCliValue("poisci requires <projectRoot>.", rest[0]),
        query: requireCliValue("poisci requires <query>.", rest[1]),
      };
    case "drevo":
      return {
        name: "drevo",
        projectRoot: requireCliValue("drevo requires <projectRoot>.", rest[0]),
        maxGlobina: rest[1] === undefined ? undefined : Number(rest[1]),
      };
    case "drevo-otroci":
      return {
        name: "drevo-otroci",
        projectRoot: requireCliValue("drevo-otroci requires <projectRoot>.", rest[0]),
        rel: rest[1] ?? "",
      };
    case "beri":
      return {
        name: "beri",
        projectRoot: requireCliValue("beri requires <projectRoot>.", rest[0]),
        rel: requireCliValue("beri requires <relPotDoDatoteke>.", rest[1]),
      };
    case "materializiraj":
      return {
        name: "materializiraj",
        projectRoot: requireCliValue("materializiraj requires <projectRoot>.", rest[0]),
        chapterPath: requireCliValue("materializiraj requires <chapterPath>.", rest[1]),
      };
    case "kronika-izvoz":
      return {
        name: "kronika-izvoz",
        projectRoot: requireCliValue("kronika-izvoz requires <projectRoot>.", rest[0]),
        chapterPath: requireCliValue("kronika-izvoz requires <chapterPath> (npr. knjiga/kronika.md).", rest[1]),
      };
    case "nastavitve":
      return {
        name: "nastavitve",
        projectRoot: requireCliValue("nastavitve requires <projectRoot>.", rest[0]),
        pari: rest.slice(1),
      };
    case "formula":
      return {
        name: "formula",
        projectRoot: requireCliValue("formula requires <projectRoot>.", rest[0]),
        rel: requireCliValue("formula requires <relPot>.", rest[1]),
        spremenljivke: parseSpremenljivke(rest.slice(2)),
      };
    case "slovar":
      return {
        name: "slovar",
        projectRoot: requireCliValue("slovar requires <projectRoot>.", rest[0]),
        beseda: requireCliValue("slovar requires <beseda>.", rest[1]),
      };
    case "slovar-seznam":
      return { name: "slovar-seznam", projectRoot: requireCliValue("slovar-seznam requires <projectRoot>.", rest[0]) };
    case "slovar-shrani":
      return {
        name: "slovar-shrani",
        projectRoot: requireCliValue("slovar-shrani requires <projectRoot>.", rest[0]),
        beseda: requireCliValue("slovar-shrani requires <beseda>.", rest[1]),
        opis: rest.slice(2).join(" ") ?? "",
      };
    case "slovar-povezi":
      return {
        name: "slovar-povezi",
        projectRoot: requireCliValue("slovar-povezi requires <projectRoot>.", rest[0]),
        beseda: requireCliValue("slovar-povezi requires <beseda>.", rest[1]),
        cilji: requireCliValue("slovar-povezi requires <b1,b2,...>.", rest[2]),
      };
    case "quest": {
      const [sub, root, ...restArgs] = rest;
      const s = requireCliValue("quest requires <seznam|ustvari|iz-canon|odgovori>.", sub);
      if (!["seznam", "ustvari", "iz-canon", "odgovori"].includes(s)) {
        throw new Error(`Unknown quest subcommand: ${s}. Expected: seznam, ustvari, iz-canon, odgovori.`);
      }
      // ustvari: quest ustvari <root> <id> | <vprasanje> | <odgovor> | <nagrada> [cilj=znak]  ( Argumenti so lahko ločeni z | v enem nizu ali posebej)
      // odgovori: quest odgovori <root> <id> <odgovor> [celica]
      const deli = restArgs.length === 1 && restArgs[0]!.includes("|")
        ? restArgs[0]!.split("|").map((x) => x.trim())
        : restArgs;
      return {
        name: "quest",
        subcommand: s as "seznam" | "ustvari" | "iz-canon" | "odgovori",
        projectRoot: requireCliValue("quest requires <projectRoot>.", root),
        id: deli[0] ?? "",
        vprasanje: deli[1] ?? "",
        odgovor: deli[2] ?? "",
        nagrada: deli[3] ?? "",
        cilj: (deli.find((d) => d.startsWith("cilj=")) ?? "").replace(/^cilj=/, ""),
        minLvl: Number((deli.find((d) => d.startsWith("minLvl=")) ?? "").replace(/^minLvl=/, "")) || 0,
        potrebno: (deli.find((d) => d.startsWith("potrebno=")) ?? "").replace(/^potrebno=/, ""),
        polje: (deli.find((d) => d.startsWith("polje=")) ?? "").replace(/^polje=/, ""),
      };
    }
    case "simulacija": {
      const [sub, root, seed, nRaw, celica, vir] = rest;
      const s = requireCliValue("simulacija requires <stanje|korak|simuliraj|nahrani|ustvari|ustvari-avto>.", sub);
      if (!["stanje", "korak", "simuliraj", "scenarij", "nahrani", "ustvari", "ustvari-avto", "pozri", "vzdevek", "interakcija", "premik"].includes(s)) {
        throw new Error(`Unknown simulacija subcommand: ${s}. Expected: stanje, korak, simuliraj, scenarij, nahrani, ustvari, ustvari-avto, pozri, vzdevek, interakcija, premik.`);
      }
      // ustvari: simulacija ustvari <root> <besede,...> [opis]
      // ustvari-avto: simulacija ustvari-avto <root> [limit=50] [minZadetkov=3]
      return {
        name: "simulacija",
        subcommand: s as "stanje" | "korak" | "simuliraj" | "scenarij" | "nahrani" | "ustvari" | "ustvari-avto" | "pozri" | "vzdevek" | "interakcija" | "premik",
        projectRoot: requireCliValue("simulacija requires <projectRoot>.", root),
        celica: s === "ustvari" || s === "pozri" || s === "vzdevek" || s === "interakcija" || s === "premik" ? (seed ?? "") : celica ?? "",
        vir: s === "ustvari" || s === "pozri" || s === "vzdevek" || s === "interakcija" || s === "premik" ? (nRaw ?? "") : vir ?? "",
        ucinek: s === "interakcija" ? celica ?? "z+1" : s === "premik" ? celica ?? "" : "",
        n: s === "ustvari-avto" ? (nRaw === undefined ? 3 : Number(nRaw)) : nRaw === undefined ? 1 : Number(nRaw),
        seed: s === "ustvari-avto" ? (seed ?? "50") : seed ?? "seed-1",
      };
    }
    case "svc":
      return parseSvcCommand(rest);
    default:
      throw new Error(
        "Unknown command: " +
          commandName +
          ". Expected one of: capture, show, verify, leksikon, najdi.",
      );
  }
}

export async function runAtmaCliCommand(command: AtmaCliCommand): Promise<string> {
  switch (command.name) {
    case "capture":
      return runCaptureIncomingTextProof({
        projectRoot: command.projectRoot,
        title: command.title,
        body: command.body,
      });
    case "show":
      return runShowCommand(command.projectRoot);
    case "verify":
      return runVerifyCommand(command.projectRoot);
    case "leksikon":
      return runLeksikonCommand(command.organiKoren, command.izhodMapa);
    case "najdi":
      return runNajdiCommand(command.leksikonPot, command.ime);
    case "wreath":
      return runWreathCommand(command.subcommand, command.projectRoot);
    case "igra":
      return runIgraCommand(command);
    case "besede":
      return JSON.stringify(await besedePregled(command.projectRoot, command.query, command.limit));
    case "celice":
      return JSON.stringify(await celicePregled(command.projectRoot));
    case "poisci":
      return JSON.stringify(await poisciVse(command.projectRoot, command.query));
    case "drevo":
      return JSON.stringify(await drevoProjekta(command.projectRoot, command.maxGlobina));
    case "drevo-otroci":
      return JSON.stringify(await drevoOtroci(command.projectRoot, command.rel));
    case "beri":
      return JSON.stringify(await beriDatoteko(command.projectRoot, command.rel));
    case "materializiraj":
      return JSON.stringify(await materializirajPoglavje(command.projectRoot, command.chapterPath));
    case "kronika-izvoz":
      return JSON.stringify(await izvoziKroniko(command.projectRoot, command.chapterPath));
    case "nastavitve": {
      // brez argumentov: izpiši; s pari kljuc=vrednost: shrani in izpiši
      if (command.pari.length === 0) {
        return JSON.stringify(preberiNastavitveIgre(command.projectRoot));
      }
      const delno: Record<string, number> = {};
      for (const par of command.pari) {
        const m = /^([a-zA-Z]+)=(.*)$/.exec(par);
        if (!m) throw new Error(`neveljaven par '${par}' (pričakovano: kljuc=vrednost)`);
        delno[m[1]!] = Number(m[2]);
      }
      return JSON.stringify(shraniNastavitveIgre(command.projectRoot, delno));
    }
    case "formula":
      return JSON.stringify(await formulaIzDatoteke(command.projectRoot, command.rel, command.spremenljivke));
    case "slovar":
      return JSON.stringify(await slovarPregled(command.projectRoot, command.beseda));
    case "slovar-seznam":
      return JSON.stringify(await slovarSeznam(command.projectRoot));
    case "slovar-shrani":
      return JSON.stringify(await slovarShrani(command.projectRoot, command.beseda, command.opis));
    case "slovar-povezi":
      return JSON.stringify(
        await slovarPovezi(command.projectRoot, command.beseda, command.cilji.split(",").map((x) => x.trim()).filter(Boolean)),
      );
    case "simulacija": {
      if (command.subcommand === "stanje") {
        const st = stanjeIzVerige(command.projectRoot);
        const znaki = await znakiZaCelice(command.projectRoot, Object.keys(st.celice));
        return JSON.stringify({
          ...st,
          celiceSimulacije: await celiceSimulacije(command.projectRoot),
          iniciativa: iniciativa(st, command.seed),
          checkpointi: preveriCheckpointe(command.projectRoot),
          karakterji: karakterji(st, znaki),
        });
      }
      if (command.subcommand === "korak") {
        const r = await korakSimulacije(command.projectRoot, command.seed);
        return JSON.stringify(r);
      }
      if (command.subcommand === "simuliraj") {
        const r = await simuliraj(command.projectRoot, command.seed, command.n);
        return JSON.stringify(r);
      }
      if (command.subcommand === "scenarij") {
        // pot skozi svet: n korakov z dogodki na polju + zgodba (berljiva kronika poti)
        const r = await simuliraj(command.projectRoot, command.seed, command.n);
        const ugankeNaPolju = seznamUgank(command.projectRoot).filter((u) => u.id.startsWith("polje:"));
        return JSON.stringify({ ...r, ugankeNaPolju, zgodba: r.dogodki });
      }
      if (command.subcommand === "nahrani") {
        if (!command.celica || !command.vir) throw new Error("simulacija nahrani requires <celica> <vir>.");
        const p = nahrani(command.projectRoot, command.celica, command.vir);
        return JSON.stringify({ poteza: p.hash, pravilo: p.pravilo });
      }
      if (command.subcommand === "pozri") {
        if (!command.celica || !command.vir) throw new Error("simulacija pozri requires <celicaA> <celicaB>.");
        const p = pozri(command.projectRoot, command.celica, command.vir);
        return JSON.stringify({ poteza: p.hash, pravilo: p.pravilo });
      }
      if (command.subcommand === "vzdevek") {
        if (!command.celica || !command.vir) throw new Error("simulacija vzdevek requires <celica> <ime>.");
        const p = vzdevekCelice(command.projectRoot, command.celica, command.vir);
        return JSON.stringify({ poteza: p.hash, pravilo: p.pravilo });
      }
      if (command.subcommand === "interakcija") {
        if (!command.celica || !command.vir) throw new Error("simulacija interakcija requires <celicaA> <celicaB> [ucinek].");
        const p = interakcija(command.projectRoot, command.celica, command.vir, command.ucinek || "z+1");
        return JSON.stringify({ poteza: p.hash, pravilo: p.pravilo });
      }
      if (command.subcommand === "premik") {
        if (!command.celica || !command.vir || !command.ucinek) throw new Error("simulacija premik requires <celica> <v> <s>.");
        const p = premikCelice(command.projectRoot, command.celica, Number(command.vir), Number(command.ucinek));
        return JSON.stringify({ poteza: p.hash, pravilo: p.pravilo });
      }
      if (command.subcommand === "ustvari-avto") {
        const limit = Number(command.seed) || 50;
        const minZ = Number(command.n) || 3;
        return JSON.stringify(await ustvariAvto(command.projectRoot, limit, minZ));
      }
      // ustvari: simulacija ustvari <root> <beseda1,beseda2,...> [opis]
      const besede = command.celica.split(",").map((x) => x.trim()).filter(Boolean);
      if (besede.length === 0) throw new Error("simulacija ustvari requires <beseda1,beseda2,...>.");
      return JSON.stringify(await ustvariCelice(command.projectRoot, besede, command.vir));
    }
    case "quest": {
      if (command.subcommand === "seznam") {
        return JSON.stringify({ uganke: seznamUgank(command.projectRoot), izCanon: await ugankeIzCanon(command.projectRoot), nagrade: steviloNagrad(command.projectRoot), hashSeje: hashSeje(command.projectRoot) });
      }
      if (command.subcommand === "iz-canon") {
        return JSON.stringify(await ugankeIzCanon(command.projectRoot));
      }
      if (command.subcommand === "ustvari") {
        const pm = /^(\d+),(\d+)$/.exec(command.polje ?? "");
        const p = ustvariUganko(command.projectRoot, command.id, command.vprasanje, command.odgovor, command.nagrada, command.cilj || undefined, {
          minLvl: command.minLvl,
          potrebno: command.potrebno || undefined,
          polje: pm ? { v: Number(pm[1]), s: Number(pm[2]) } : undefined,
        });
        return JSON.stringify({ poteza: p.hash, pravilo: p.pravilo });
      }
      // odgovori: quest odgovori <root> <id> <odgovor> [celica]  ->  parse: id, vprasanje=odgovor, odgovor=celica
      return JSON.stringify(await odgovoriNaUganko(command.projectRoot, command.id, command.vprasanje, command.odgovor || undefined));
    }
    case "svc":
      return runSvcCommand(command);
  }
}

const SVC_METHODS = new Set(["GET", "POST", "PATCH", "PUT", "DELETE"]);

function parseIgraCommand(argv: readonly string[]): AtmaCliCommand {
  const [subcommand, projectRoot, pravilo, celiceRaw, dokazRaw] = argv;
  const sub = requireCliValue("igra requires <stanje|poteza|preveri|met> <projectRoot>.", subcommand);
  if (sub !== "stanje" && sub !== "poteza" && sub !== "simuliraj" && sub !== "preveri" && sub !== "met") {
    throw new Error(`Unknown igra subcommand: ${sub}. Expected one of: stanje, poteza, simuliraj, preveri, met.`);
  }
  const root = requireCliValue("igra requires <stanje|poteza|preveri|met> <projectRoot>.", projectRoot);
  const splitList = (s: string | undefined): string[] =>
    (s ?? "").split(",").map((x) => x.trim()).filter((x) => x.length > 0);
  // met: igra met <root> <NdK> <seed>  ->  pravilo=izraz, celiceRaw=seed
  const seed = sub === "met" ? requireCliValue("igra met requires <NdK> <seed>.", celiceRaw) : "";
  return {
    name: "igra",
    subcommand: sub,
    projectRoot: root,
    pravilo: pravilo ?? "",
    celice: splitList(celiceRaw),
    dokaz: splitList(dokazRaw),
    seed,
  };
}

function runIgraCommand(command: Extract<AtmaCliCommand, { name: "igra" }>): string {
  const root = command.projectRoot;
  if (command.subcommand === "stanje") {
    const osnova = loadOsnova(root);
    const chain = verifyIgraChain(root);
    return [
      `IGRA CELICE: ${osnova.celice.join(", ")}`,
      `IGRA VERIGA: ${chain.status} (potez: ${chain.steviloPotez})`,
      `ZADNJI HASH: ${chain.zadnjiHash ?? "ni potez"}`,
    ].join("\n");
  }
  if (command.subcommand === "simuliraj") {
    const s = simulirajPotezo(root, command.celice, command.pravilo, command.dokaz);
    return [
      `SIMULACIJA: ${s.veljavna ? "VELJAVNA" : "NEVELJAVNA"}`,
      ...(s.napaka ? [`RAZLOG: ${s.napaka}`] : []),
      ...(s.predvidenHash ? [`PREVIDEN HASH: ${s.predvidenHash}`] : []),
      `VERIGA SE NE SPREMENI (potez: ${s.steviloPotez})`,
    ].join("\n");
  }
  if (command.subcommand === "poteza") {
    const entry = dodajPotezo(root, command.celice, command.pravilo, command.dokaz);
    const chain = verifyIgraChain(root);
    return [
      `POTEZA ZAPISANA: seq=${entry.seq} hash=${entry.hash}`,
      `IGRA VERIGA: ${chain.status} (potez: ${chain.steviloPotez})`,
    ].join("\n");
  }
  if (command.subcommand === "met") {
    // verifiable met kocke: determinističen iz seed, zapisan kot poteza v verigo
    // sreča (atribut celice, če je podana): sreča >= 3 podvoji sumo, sicer sešteje (sreča+suma)
    const rezultat = metKocke(command.pravilo, command.seed);
    let suma = rezultat.suma;
    let srecaTxt = "";
    const celicaMet = command.dokaz[0]; // igra met <root> <NdK> <seed> [celica]
    if (celicaMet) {
      const st = stanjeIzVerige(root);
      const sreca = st.celice[celicaMet]?.atributi["sreca"] ?? 0;
      if (sreca >= 3) {
        suma = suma * 2;
        srecaTxt = ` sreca=${sreca} (podvojeno x2)`;
      } else if (sreca > 0) {
        suma = suma + sreca;
        srecaTxt = ` sreca=+${sreca}`;
      }
    }
    const pravilo = praviloMeta(rezultat.izraz, command.seed, { ...rezultat, suma }) + srecaTxt;
    const entry = dodajPotezo(root, ["pogoj", "posledica"], pravilo);
    const chain = verifyIgraChain(root);
    return [
      `MET: ${rezultat.izraz} seed=${rezultat.seed} = [${rezultat.rezultati.join(", ")}] suma=${suma}${srecaTxt ? ` (sreča: ${srecaTxt.trim()})` : ""}`,
      `POTEZA ZAPISANA: seq=${entry.seq} hash=${entry.hash}`,
      `IGRA VERIGA: ${chain.status} (potez: ${chain.steviloPotez})`,
    ].join("\n");
  }
  const igra = verifyIgra(root);
  return [
    ...igra.lines,
    ...igra.chain.napake,
    ...(igra.seal.status !== "PASS" && igra.seal.status !== "NI_V_UPORABI" ? [`OSNOVA PECAT: ${igra.seal.status}`] : []),
    `IGRA VERIFY: ${igra.ok ? "PASS" : "FAIL"}`,
  ].join("\n");
}

function parseSvcCommand(argv: readonly string[]): AtmaCliCommand {
  const [projectRoot, method, path, body, extraLibraryRoot] = argv;
  const upper = requireCliValue("svc requires <projectRoot> <METHOD> </api/path> [jsonBody] [extraLibraryRoot].", method).toUpperCase();
  if (!SVC_METHODS.has(upper)) {
    throw new Error(`svc requires method one of: ${[...SVC_METHODS].join("|")}.`);
  }
  const apiPath = requireCliValue("svc requires <projectRoot> <METHOD> </api/path> [jsonBody] [extraLibraryRoot].", path);
  if (!apiPath.startsWith("/api/")) {
    throw new Error("svc path must start with /api/.");
  }
  return {
    name: "svc",
    projectRoot: requireCliValue("svc requires <projectRoot> <METHOD> </api/path> [jsonBody] [extraLibraryRoot].", projectRoot),
    method: upper,
    path: apiPath,
    body,
    extraLibraryRoot,
  };
}

/**
 * Enkratni klic delovnega toka prek kratkoživečega povratne zanke (127.0.0.1, vrata 0)
 * znotraj tega istega procesa — strežnik NE teče naprej, po odgovoru se zapre.
 * Rezultat se izpiše kot JSON: {"status":<http status>,"body":<odgovor>}.
 */
async function runSvcCommand(command: Extract<AtmaCliCommand, { name: "svc" }>): Promise<string> {
  const { createWorkbenchApiApp } = await import("./workbenchApiServer.js");
  const options =
    command.extraLibraryRoot !== undefined && command.extraLibraryRoot.trim().length > 0
      ? { extraLibraryRoot: resolve(command.extraLibraryRoot) }
      : {};
  const app = createWorkbenchApiApp(resolve(command.projectRoot), options);
  const server = await new Promise<Server>((resolveServer, rejectServer) => {
    const s = app.listen(0, "127.0.0.1", () => resolveServer(s));
    s.on("error", rejectServer);
  });
  try {
    const address = server.address();
    const port = typeof address === "object" && address !== null ? address.port : 0;
    if (port === 0) {
      throw new Error("svc: ephemeral port is 0");
    }
    const fetchInit: RequestInit = { method: command.method, headers: { "content-type": "application/json" } };
    if (command.method !== "GET" && command.method !== "HEAD") {
      // @datoteka: jsonBody preberemo iz datoteke (dolgi vnosi)
      fetchInit.body = command.body?.startsWith("@") ? readFileSync(command.body.slice(1), "utf8") : command.body ?? "";
    }
    const response = await fetch(`http://127.0.0.1:${port}${command.path}`, fetchInit);
    const text = await response.text();
    let parsedBody: unknown = text;
    try {
      parsedBody = JSON.parse(text);
    } catch {
      // ostanek je čisti tekst
    }
    return JSON.stringify({ status: response.status, body: parsedBody });
  } finally {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
  }
}

function parseWreathCommand(argv: readonly string[]): AtmaCliCommand {
  const [subcommand, projectRoot] = argv;
  const sub = requireCliValue("wreath requires <verify|drift|report> <projectRoot>.", subcommand);
  if (sub !== "verify" && sub !== "drift" && sub !== "report") {
    throw new Error(`Unknown wreath subcommand: ${sub}. Expected one of: verify, drift, report.`);
  }
  return {
    name: "wreath",
    subcommand: sub,
    projectRoot: requireCliValue("wreath requires <verify|drift|report> <projectRoot>.", projectRoot),
  };
}

function runWreathCommand(subcommand: "verify" | "drift" | "report", projectRoot: string): string {
  if (subcommand === "verify") {
    const verification = verifyWreath(projectRoot);
    const lines = [
      "WREATH VERIFY:",
      `STATUS: ${verification.status}`,
      `SLOTS: ${verification.total}`,
      `MATCHED: ${verification.matched}`,
      ...verification.results.map((result) => `- ${result.path}: ${result.matched ? "MATCH" : "MISMATCH"} (${result.actualSha256.length > 0 ? result.actualSha256 : "<absent>"})`),
    ];
    if (verification.status === "FAIL") {
      throw new Error(lines.join("\n"));
    }
    return lines.join("\n");
  }

  if (subcommand === "drift") {
    const report = detectWreathDrift(projectRoot);
    const lines = [
      "WREATH DRIFT:",
      `DRIFT: ${report.drift ? "DA" : "NE"}`,
      `DOOR HASH: ${report.doorHash ?? "<absent>"}`,
      ...report.details.map((detail) => `- ${detail}`),
    ];
    if (report.drift) {
      throw new Error(lines.join("\n"));
    }
    return lines.join("\n");
  }

  const verification = verifyWreath(projectRoot);
  return [
    "WREATH REPORT:",
    `STATUS: ${verification.status}`,
    `SLOTS: ${verification.total}`,
    `MATCHED: ${verification.matched}`,
    `DEEDS: ${readDeedWitnesses(projectRoot).length}`,
    `LIVING DOOR: ${readLivingDoor(projectRoot) !== null ? "DA" : "NE"}`,
  ].join("\n");
}

function parseCaptureCommand(argv: readonly string[]): AtmaCliCommand {
  const [projectRoot, title, body] = argv;
  let bodyText = requireCliValue("capture requires <projectRoot> <title> <body|@datoteka>.", body);
  if (bodyText.startsWith("@")) {
    // @datoteka: vsebino preberemo iz datoteke (dolgi vnosi, npr. transkripti)
    bodyText = readFileSync(bodyText.slice(1), "utf8");
  }

  return {
    name: "capture",
    projectRoot: requireCliValue("capture requires <projectRoot> <title> <body|@datoteka>.", projectRoot),
    title: requireCliValue("capture requires <projectRoot> <title> <body|@datoteka>.", title),
    body: bodyText,
  };
}

async function runLeksikonCommand(organiKoren: string, izhodMapa: string): Promise<string> {
  const { organi, merice, izpusteni } = await readOrgans(organiKoren);
  const { leksikon, zrcaljeniOklepaji } = buildLeksikon(organi);

  const skupnoBajtov = merice.reduce((vsota, merica) => vsota + merica.bajti, 0);
  const meta: LeksikonMeta = {
    tik: new Date().toISOString().replace(/\.\d{1,6}Z$/, "Z"),
    generator: "src/leksikonZakonov.ts",
    verzija: LEKSIKON_VERSION,
    organi: merice,
    skupnoBajtov,
    zrcaljeniOklepaji,
  };

  const zapis = await writeLeksikon(izhodMapa, leksikon, meta);
  const zakoni = leksikon.filter((vnos) => vnos.vrsta === "zakon").length;
  const pojmi = leksikon.filter((vnos) => vnos.vrsta === "pojem").length;

  return [
    "LEKSIKON-ZAKONOV",
    `ORGANOV: ${organi.length} (SKUPNO ${skupnoBajtov} B)`,
    izpusteni.length > 0 ? `IZPUSTENI (brez KNOWLEDGE.md): ${izpusteni.join(", ")}` : "IZPUSTENI: 0",
    `ZAKONI: ${zakoni} · POJMI: ${pojmi} · SKUPNO: ${leksikon.length}`,
    `ZRCALJENI OKLEPAJI NORMALIZIRANI: ${zrcaljeniOklepaji}`,
    `JSONL: ${zapis.jsonlPot} (${zapis.jsonlBajti} B)`,
    `MARKDOWN: ${zapis.mdPot} (${zapis.mdBajti} B)`,
  ].join("\n");
}

async function runNajdiCommand(leksikonPot: string, ime: string): Promise<string> {
  const { leksikon } = await readLeksikonJsonl(leksikonPot);
  const mapa = buildLookupMap(leksikon);
  const kljuc = coinKey(ime);
  const vnos = mapa.get(kljuc);

  if (vnos === undefined) {
    return [
      "NAJDEN: ⟨ne⟩",
      `KOVANEC: ${ime} ni v leksikonu (izmerjeno pri kazalu, ⟨ne⟩ ugibano ⊙ Z-2)`,
    ].join("\n");
  }

  const vrstice = vnos.obiski.map((obisk) => {
    if (obisk.condensed) {
      return `- ${obisk.organ} → ×${obisk.count} (prva ${obisk.first} · zadnja ${obisk.last})`;
    }
    return `- ${obisk.organ} → vrstice ${obisk.lines.join(", ")}`;
  });

  return [
    `KOVANEC: ${vnos.ime}`,
    `VRSTA: ${vnos.vrsta} · SKUPNO ×${vnos.skupno} · ORGANOV ×${vnos.obiski.length}`,
    ...vrstice,
  ].join("\n");
}

async function runShowCommand(projectRoot: string): Promise<string> {
  const manifest = await readManifestFromFile(getManifestPath(projectRoot));
  const lastIncomingText = manifest.incomingTexts[manifest.incomingTexts.length - 1];

  return [
    "ATMAVICTU WORKBENCH",
    `MANIFEST VERSION: ${manifest.manifestVersion}`,
    `INCOMING TEXTS: ${manifest.incomingTexts.length}`,
    `FRAGMENTS: ${manifest.fragments.length}`,
    `INSERTIONS: ${manifest.insertions.length}`,
    `LAST INCOMING ID: ${lastIncomingText?.id ?? "<none>"}`,
    `LAST SOURCE: ${lastIncomingText?.sourcePath ?? "<none>"}`,
    `LAST STATUS: ${lastIncomingText?.status ?? "<none>"}`,
  ].join("\n");
}

async function runVerifyCommand(projectRoot: string): Promise<string> {
  const manifestPath = getManifestPath(projectRoot);

  let rawManifest: string;
  try {
    rawManifest = await readFile(manifestPath, "utf8");
  } catch (error) {
    return renderVerifyFailure([
      `Manifest file does not exist or cannot be read: ${manifestPath}`,
      formatErrorMessage(error),
    ]);
  }

  let parsedManifest: unknown;
  try {
    parsedManifest = JSON.parse(rawManifest) as unknown;
  } catch (error) {
    return renderVerifyFailure([
      `Manifest file contains invalid JSON: ${manifestPath}`,
      formatErrorMessage(error),
    ]);
  }

  const result = validateManifest(parsedManifest as WorkbenchManifest);
  const igra = verifyIgra(projectRoot);
  const cp = preveriCheckpointe(projectRoot);
  const cpVrstice =
    cp.stevilo > 0
      ? [`IGRA CHECKPOINTI: ${cp.stevilo} (${cp.napake.length === 0 ? "vsi stanjeHash ustrezajo" : "NAPAKA: " + cp.napake.join("; ")})`]
      : [];
  const cpOk = cp.napake.length === 0;
  if (result.isValid && igra.ok && cpOk) {
    return [...igra.lines, ...cpVrstice, "VERIFY: PASS", "ERRORS: 0"].join("\n");
  }

  const igraErrors = igra.ok
    ? []
    : [
        ...igra.chain.napake,
        ...(igra.seal.status !== "PASS" ? [`OSNOVA PECAT: ${igra.seal.status}`] : []),
      ];
  return renderVerifyFailure([...result.errors, ...igraErrors, ...cp.napake]);
}

function renderVerifyFailure(errors: readonly string[]): string {
  return ["VERIFY: FAIL", "ERRORS:", ...errors.map((error) => `- ${error}`)].join("\n");
}

function requireCliValue(message: string, value: string | undefined): string {
  if (value === undefined || value.trim().length === 0) {
    throw new Error(message);
  }

  return value;
}

function formatErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  const command = parseAtmaCliArgs(process.argv.slice(2));
  const output = await runAtmaCliCommand(command);
  process.stdout.write(`${output}\n`);
}

function isDirectExecution(): boolean {
  const entryPath = process.argv[1];
  if (entryPath === undefined) {
    return false;
  }

  return resolve(entryPath) === fileURLToPath(import.meta.url);
}

if (isDirectExecution()) {
  try {
    await main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
