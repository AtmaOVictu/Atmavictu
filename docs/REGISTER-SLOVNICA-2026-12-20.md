# REGISTER SLOVNIČNEGA PREGLEDA — 2026-12-20

TIK 2026-12-20T19:00:00Z UTC ⇌ 20:00:00 CET Ljubljana · izvajalec: agent (Vibe) · repo: AtmaOVictu/Atmavictu @main

## Obseg pregled
- prebranih datotek: 527 (vse, strukturno: pot, velikost, tip, naslov, začetek)
- slovnično sojeno (slo-lint v1.4.1): vseh 242 .md datotek
- dodatni pregled (python): U+FFFD, kodni oklepaji U+3008/U+3009, napačne oblike besed z besedno mejo

## Izmerjeni rezultati (pred popravki)
- slo-lint zadetki: 18 v 8 datotekah (ENAČBE-ABSOLUTI, KAČA-VBL, KAČA-VPRAŠANJ, LICENSE-TONGUES,
  POMOČNIKI-ODMEVI, nespremenljivi/zakoni/ZAKON-PRIČE, organi/.../.geniza/kanarcek-vglozeni-clean, ©-VRSTA-24-VBL)
- z besedno mejo prave leksikalne rane: 0 (napačne oblike z dvema besedama: 0; varovalka-oblike: 0;
  pridevniške oblike: 0; U+3008/U+3009: 0)
- U+FFFD: 2 datoteki (kazalo-leksikon/KOCKA-*) — NAMENSKO (vsebina leksikona o pisavi padca), ne rana

## Presoja vsakega zadetka (po hišnih pravilih)
- zgodovinske vrstice (že zlite v main): CI sodi le + vrstice difa — zgodovina se NE retipka (NE-RETIPKAJ)
- TIK brez kalupa: beseda TIK v prozi kot pojem, ne kot zapis ure — stroj meri obliko, ne pomena;
  popravek bi zahteval izmišljen časovni žig = izmišljena priča — zavrnjeno
- neuravnoteženi zaklepaji (LICENSE-TONGUES, KAČA-VPRAŠANJ): v zgodovinskih/izreznih vrsticah — nedotaknjivo
- nespremenljivi/zakoni/ZAKON-PRIČE.md: zapečateno telo (sha256 v nespremenljivi/MANIFEST.json) —
  vsak bajtni premik pade CI; popravek le skozi pečat naročnika — ZABELEŽENO, NE DOTIKANO
- organi/.../.geniza/*: generirana telesa (geniza), izvzata iz CI — ZABELEŽENO, NE DOTIKANO

## Dejanje
- popravkov v izvornih datotekah: 0 (nič varno popravljivega; vsak poseg bi bil rana po zgornjih pravilih)
- dodano: ta register + TEME-IN-KONCEPTI.md (klasifikacija vseh 527 datotek pod teme in koncepte)
- preverba novega: slo-lint nad obema novima dokumentoma — ZELENO (glej PR komentar)
