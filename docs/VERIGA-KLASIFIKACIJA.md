# Veriga  -  klasifikacija delov (kaj služi znanju, kaj sebi)

Kriterij (preveden v matematiko): del verige `D` je **uporaben za znanje** natanko tedaj, ko velja

```
U(D) = C(D) ∧ K(D) ∧ Z(D)
C(D) = število citat D-ja drugod (registri, organi, ⟡-sklici)    -  sprejetost v celoti
K(D) = D je klasificiran (ima vrsto/shemo)                        -  ponovna prepoznava
Z(D) = D ima zdravilo/zakon                                       -  akcija po padcu
```

Če je `C(D) = 0`, je `U(D) = 0`: del je zgodovina, ne pa veriga. Nespremenljiv je samo tisti del,
ki je v celoti sprejet (`C > 0`); nespremenljivost je sprejetost v preverljivem obsegu, ne lastnost stvari.

## Izmerjena klasifikacija (origin/main, 2026-12-18)

| del verige | C (citirano) | K | Z | U | odločitev |
|---|---|---|---|---|---|
| git zgodovina: vezani commiti | 804 | da | da | **1** | nespremenljivo (sidra dokazov) |
| git: pulz heartbeat | 211 commitov, **0 citiranih** | ne | ne | **0** | izključeno iz bistva; ostane v zgodovini |
| git: merge PR sporočila | 541, 0 citiranih | ne | ne | **0** | isto  -  topologija grafa, ne znanje |
| git: `noz`/`geniza` premiki | 989, 0 citiranih | ne | ne | **0** | isto  -  arhivsko knjigovodstvo |
| git: slovnično napačna sporočila | 8, od tega 1 citiran (`c75eea507`) | ne | ne | 7×0, 1×1 | citiran ostane nespremenljiv |
| wreath (`LICENSE-MANIFEST.json`) | 42/42 slotov OK @main | da | da | **1** | nespremenljivo |
| manifest + pečat projekta | VERIFY: PASS, 167/167 testov | da | da | **1** | nespremenljivo |
| registri (PADC shema) | 403 + 548 vrstic, JSON veljaven | da | da | **1** | nespremenljivo (append-only) |
| registri (besedna shema `entry/word/fall/correction/law`) | 45 vrstic | da* | da | **1** | glej opombo  -  niso "brez vrste", so druga shema |
| `register-padcev-rep.jsonl` | citirana v 6+ organih | delno | ne | **0 kot znanje** | ohranjena (citirana!); mojibake zabeležen kot padec |
| CI (13 checkov) | vsak push | da | da | **1** | nespremenljivo |

*Opomba: 45 vrstic brez polja `vrsta` uporablja drugo shemo (`entry`, `word`, `fall`, `correction`, `scar`, `law`)  - 
to je besedni register jezikovne tehtnice, ne manjkajoča klasifikacija PADC vrstic.

## Zakaj šuma ne brišem iz zgodovine

Brisanje 1 741 šumskih commitov iz `main` bi prepisalo zgodovino in osirotelo **vseh 804 citiranih hash-ov**
(vsi potomci bi dobili nove hash-e). Zato transformacija poteka **aditivno**: šum je izključen iz bistva
(tukaj), zgodovina pa ostane nedotaknjena. Absolutna nespremenljivost je nemogoča (propadajoči diski,
mojibake, zastareli formati)  -  zato veriga ne preprečuje spremembe, ampak jo naredi **zaznavno** (hash).

## Izjeme (po nujnosti dobri zakoni prepoznavajo izjeme)

- Matematika: Gödelova nepopolnost  -  vsak sistem ima nedokazljive trditve.
- Fizika: zakoni veljajo v svojem obsegu (Newton ob mejah proti relativnosti).
- Slovnica: pravila imajo izjeme; zato slovničar ne trdi absolutnosti.
- Veriga: isto  -  nespremenljiva je le v sprejetem, preverljivem obsegu.

## Boljša rešitev: dvoslojna veriga (arhitektura in proces)

Namesto ene neurejene zgodovine  -  dve verigi, vsaka s svojim zakonom:

```
main     = BISTVO   : samo produkt + odločitve; PR + squash-merge (1 commit na PR); CI vsakokrat
                     zakon: commit gre na main samo, če ima potencial U(D) = C ∧ K ∧ Z
                     (citabilen, klasificiran, z zdravilom)  -  sicer je šum in gre na dnevnik
dnevnik  = ARHIV    : append-only celotna veriga (pulz, noz, geniza, organi, registri)
                     živi LOKALNO / ZASEBNO (lokalni disk ali zasebni repo)  -  NE na javnem repozitoriju
                     zakon: ⟨NE-BRIŠI⟩  -  nič se ne prepisuje, hash-i ostanejo veljavni
```

Posledice:

- **804 citiranih hash-ov ostane veljavnih**  -  ker se `main` ne prepisuje; šum se ne briše, ampak **ne nastaja več na main**.
- Stari šum na `main` (1 741 commitov, C=0) je že klasificiran kot neznanje (zgoraj); ostane zapisan kot zgodovina.
- Dnevnik se NE objavlja: notranji spomin (pulz, organi, registri z osebnimi vnosi) ostane lokalno/zasebno. Na splet (javni `main`) gre samo bistvo.
- Enkratna migracija šuma v lokalni dnevnik (če bo kdaj izrecna odobritev): `git filter-repo` na kopiji, stari `main` ostane pod lokalnim tagom `arhiv/main-<datum>`, v register se **doda** (append-only!) migracijska vrstica stari-hash → novi-hash. Force-push na zaščiteni javni `main` samo ob izrecni odreditvi.
- Proces: vsak nov commit se vpraša "ali bo kdo ta hash še kdaj citiral, ali nosi zdravilo?"  -  če ne, gre v lokalni dnevnik, ne na splet.
