# Igra v Atmavictu - opredelitev, kliki, začetna vsebina

## Kaj je igra

Igra ni samo eno okno - igra je **celoten lokalni sistem**, ki teče na treh plasteh:

```
Vsebina   = canon/ + slovar/ + knjiga/ + manifest   (datoteke na disku: kaj obstaja)
Zgodovina = igra.jsonl + REGISTER-PREVERJANJ.jsonl   (append-only, hash-vezano: kaj se je zgodilo)
Sprejemnik = verify                                  (sprejme manifest + verige + pečat OSNOVE)
```

Veriga je **linearna zgodovina**, ne razvejan avtomat: vsaka poteza je vrstica
`hash = SHA256(previousHash || payload)`. Pravilo poteze je prosto besedilo (1..500 znakov) -
veriga sprejme katerikoli niz; simulator razume samo znane glagole
(`korak`, `nahrani`, `pozri`, `premik`, `simbol`, `nadgradnja`, `nova celica`, `checkpoint`),
neznani glagoli ostanejo v zgodovini (verify PASS), a nimajo učinka na stanje simulacije.

Simulacijske poteze imajo logično uro (`occurredAt = "tick:<seq>"`), zato je simulacija
deterministično ponovljiva iz semena; GUI poteze imajo pravi čas.

## Koliko klikov do igre

| Korak | Klik | Rezultat |
|---|---|---|
| 1 | dvoklik `atma-app.cmd` | kontrolno okno (python) |
| 2 | klik na gumb **Simulacija - žive celice** | okno/zavihek simulacije |
| 3 | (avtomatsko ob prvem odprtju, če je projekt prazen) | začetna vsebina: celice iz pogostih besed korpusa (`ustvari-avto 20 2`) |
| 4 | klik **Korak** / **Simuliraj 10** / **Samodejno** | igra teče, vsak korak je poteza v verigi |

Alternativa: gumb **Igra - gojišče** = 1 klik do gojišča z uroki (poteze ročno, met kocke, sprejem).

## S kakšno vsebino igra začne

- **canon/** (knjižnica znanja, samo branje) - vir besed za celice.
- Ob prvem odprtju Simulacije, če ni še nobene celice: `simulacija ustvari-avto <root> 20 2`
  ustvari shrambe (značajne liste) za 20 najpogostejših besed korpusa (min. 2 pojavitvi).
- Vsaka celica dobi: ime (original), znak/titula iz implikacij, rod, poklic (iz simbola), starost (koraki).

## Stanje celice in pravila

```
h = hrana (0..10), z = znanje, s = simboli, pozicija (v,c) na polju
korak:  h' = max(0, h-1);  z' = z+1 če h'>0, sicer z-1
prag:   če z' >= 5: s+=1, z'-=5, simbol + nadgradnja shrambe (sha256 v verigi)
rojevanje: če s >= 2: nova celica iz najpogostejše sovpadajoče besede (max 50 celic)
checkpoint: vsakih 25 korakov (stanje + stanjeHash v verigi)
iniciativa: z + h + razbitje iz semena; celice korakajo po tem vrstnem redu
```

## Požiranje (pozri) - pogoji in učinek

`pozri(A, B)` nastane samo, če so vsi pogoji izpolnjeni (sicer poteza NE nastane, veriga ostane cela):

1. A in B obstajata v verigi
2. A ima prostor: `A.h <= H_MAX - 3` (polna celica ne more požreti)
3. A je močnejša: `A.z >= B.z` **ali** `A.moč >= B.moč + 3` (atribut moč omogoči požiranja močnejšega)
4. B ima kaj izgubiti: `B.h >= 4`

**Atributi vplivajo na pravila:**
- `sreča >= 3` pri metih kocke (`igra met <root> <NdK> <seed> [celica]`) **podvoji sumo**, sicer sešteje (`suma + sreča`) - zapisano v potezi
- `moč` odklene požiranja močnejšega (pogoj 3 zgoraj)

Učinek: `A.h += 3`, `B.h -= 4`, `B.z -= 2`. Skupaj `-1`: požiranje izgublja energijo
(arbitrarna izbira konstant, ne fizikalni zakon; za ohranjanje bi bilo `+4 / -4`).

## Kaj vse igra zmoreva uvesti (poteze)

`korak`, `nahrani` (h+2), `pozri` (pogoji zgoraj), `premik` (polje), `simbol`, `nadgradnja`,
`nova celica` (rojevanje/meta), `checkpoint`, `met` kocke (seed), `urok` (gumb s funkcijo),
`capture` (vsebina v manifest), `materializiraj` (poglavje -> datoteka), `slovar-shrani` (beseda -> celica).

## Potek igre (seja, korak za korakom)

1. **Zagon**: dvoklik `atma-app.cmd` -> python kontrolno okno; ob zagonu `Preveri verigo` (če je vklopljeno v nastavitvah).
2. **Projekt**: privzeti projekt iz nastavitev ali `Izberi projekt…`.
3. **Začetek igre**: gumb **Simulacija** (avto-seed iz korpusa, če je projekt prazen) ali **Igra - gojišče** (ročne poteze, uroki, met kocke).
4. **Krog (tick)** - klik **Korak** ali **Simuliraj N** / **Samodejno**: vsaka celica po vrstnem redu initiative
   izgubi 1 h; če je site (h>0), pridobi 1 z; če z >= 5, dobi simbol in nadgradnjo shrambe; če s >= 2, rodi novo celico;
   vsakih 25 korakov checkpoint (stanje + stanjeHash v verigi).
5. **Dejanja igralca med krogom** (glej katalog spodaj): nahrani, pozri (s pogoji), premik, met kocke, urok, nova celica, ustvari.
6. **Sprejem**: gumb **Preveri verigo (sprejmi)** -> `verify` prebere manifest + verige + pečat;
   `PASS` = SPREJETO (veriga cela). Vsaka poteza je že ob zapisu hash-vezana.
7. **Izvoz**: `materializiraj` (poglavje iz vstavitev v datoteko), `slovar-shrani` (beseda v celico),
   **Kronika** (zgodovina berljivo), **Drevo** (datoteke projekta).

Igra nima konca - teče, dokler teče; "zmaga" je, ko ena celica zbere vse simbole (kroglje):
takrat se zapiše poteza `zmaga: <celica> (vsi simboli ...)` (cilj igre: zbirati zanimive kroglje,
ki vsebujejo celice). Znanje je hkrati blagoslov in prekletstvo: vsak korak h pade za
`1 + floor(z/10)` (več znanja -> hitrejša lakota). Vsak trenutek je preverljiv nazaj (veriga + checkpointi).

## Katalog dejanj: kaj je mogoče storiti in na kakšen način

| Dejanje | Učinek | Pogoji | Kako (CLI) | Kako (GUI) |
|---|---|---|---|---|
| Korak | h-1, z±1 vsem celicam; prag/rojevanje/checkpoint | - | `simulacija korak <root> [seed]` | Simulacija: Korak / Simuliraj 10 / Samodejno |
| Nahrani | h += 2 (max H_MAX + konstitucija) | celica obstaja | `simulacija nahrani <root> <celica> <vir>` | (prek CLI; vir je beseda) |
| Požri | A.h+3, B.h-4, B.z-2 (vera>=3: -1) | A.h<=hMax-3, A.z>=B.z (ali moč+3), B.h>=4, A!=B, **Chebyshev(A,B)<=3** | `simulacija pozri <root> <A> <B>` | Simulacija: izberi žrtev + gumb |
| Premik | pozicija na polju | celica obstaja | `igra poteza <root> "premik: X na (v,s)" pogoj,posledica` | Bojišče: klik žeton, klik polje |
| Met kocke | determinističen met (seed) v verigo | - | `igra met <root> <NdK> <seed>` | Igra: vnos met + gumb |
| Urok | gumb s funkcijo (klic sešteje učinek) | - | `igra poteza <root> "urok: ime \| učinek" pogoj,posledica` | Igra: ustvari urok, klik gumba |
| Nova celica | razširi igro od znotraj (meta) | max 50 celic | `igra poteza <root> "nova celica: X" pogoj,posledica` | samodejno ob rojevanju |
| Vzdevek | celici damo ime iz zgodovine (karakter: ime = vzdevek, original ostane) | celica obstaja | `simulacija vzdevek <root> <celica> <ime>` | Simulacija: karakterji (prikaz imena) |
| Interakcija | OBE celici dobijta nagrado (npr. z+1 h+1) | obe obstajata, A!=B, **Chebyshev(A,B)<=3** | `simulacija interakcija <root> <A> <B> [ucinek]` | Simulacija: izbirnika A/B + učinek + gumb |
| Premik | pozicija na polju (v,s) | celi nenegativni koordinati | `simulacija premik <root> <celica> <v> <s>` | Bojišče: klik žeton, klik polje |

**Prostorsko pravilo**: celici vidita/požreta/interagirajo samo, če je Chebyshev razdalja
`max(|Δv|, |Δs|) <= VIDNO_POLJE (3)`. Premakni se bližje, če je poteza zavrnjena.

## Dogodki na polju in scenariji (pot skozi svet)

Ob vsakem koraku se lahko zgodi **dogodek na polju** (verjetnost 25 % na celico/korak, seeded in
zato determinističen za isti seed). Vsak dogodek je poteza v verigi:

| Dogodek | Poteza | Učinek |
|---|---|---|
| zlata kaplja | `dogodek: <celica> kaplja h+3` | h + 3 |
| del razbitega stekla | `dogodek: <celica> steklo steklo+1` | atribut steklo + 1 |
| uganka na polju | `uganke: polje-<v>-<s>-t<tick> | Kaj nosi znanje naprej? | znanje | z+2 | polje=<v>,<s>` | nova quest, vezana na pozicijo |

**Sence**: celica z `steklo >= 3` (krhkost) ali negativnim `z` je senca — vsak korak sesa `h - 1` vsaki sosednji celici znotraj vidnega polja (Chebyshev ≤ 3) in sama dobi `h + 1`. Vsaka sesanja je poteza `senca: A -> B` v verigi; izven vidnega polja senca ne deluje.

**Scenarij** = pot skozi svet: `simulacija scenarij <root> <seed> <n>` požene n korakov in vrne
`{koraki, poteze, dogodki, ugankeNaPolju, zgodba}` - berljivo kroniko poti, preverljivo v verigi.

## Nastavitve igre (na projekt, `nastavitve.json`)

Vsaka igra ima svoje nastavitve v `<root>/nastavitve.json` (CLI: `nastavitve <root> [kljuc=vrednost ...>`,
brez argumentov izpiše; GUI: Nastavitve -> "Nastavitve igre"). Pravila jih berejo ob vsakem koraku:

| Ključ | Privzeto | Pomen |
|---|---|---|
| pragZnanja | 5 | z, potreben za simbol |
| vidnoPolje | 3 | Chebyshev vidno polje (interakcija/požri/senca) |
| dogodekVerjetnost | 0.25 | verjetnost dogodka na polju na celico/korak |
| hMax | 10 | osnovna zgornja meja h (+ konstitucija) |
| maxCelic | 50 | omejitev rojevanja |
| checkpointK | 25 | checkpoint vsakih K korak-potez |
| autoIntervalMs | 400 | interval samodejnega koraka v GUI |
| vrstic / stolpcev | 8 / 12 | velikost polja v GUI |

**Izvoz zgodbe v poglavje**: `kronika-izvoz <root> <poglavje.md>` (npr. `knjiga/kronika.md`) renderira
celotno verigo v markdown kroniko (poteze po vrsti s hash-i, stanje na koncu), jo zapiše skozi manifest
(incoming -> fragment -> insertion na `targetChapterPath`) in materializira poglavje kot pravo datoteko.
V GUI: okno Kronika -> "Izvozi zgodbo v poglavje".
V GUI (Simulacija): gumb **Scenarij (pot skozi svet, 12 korakov)** + desno **karakter list** (ime/vzdevek,
titula, rod, poklic, starost, lvl, simboli, atributi); klik na vrstici karakterja izbere celico A
za interakcijo/vzdevek.
| Ustvari celice | shrambe za besede | beseda veljavna | `simulacija ustvari <root> b1,b2` / `ustvari-avto <root> [limit] [min]` | Simulacija: vnos + Ustvari / Avto |
| Vnos vsebine | manifest + incoming/ | - | `capture <root> <naslov> <besedilo>` | Vnos kode: prilepi + Knjiži |
| Izvedi lokalno | zažene kodo (30 s, brez omrežja) | python: AST-vrata | (brez CLI - varno izvajanje) | Vnos kode: Izvedi lokalno |
| Beseda -> celica | značajni list v slovar/ | - | `slovar-shrani <root> <beseda> [opis]` | Slovar: Shrani kot celico |
| Poveži besedi | dvosmerna povezava v obeh značajnih listih | besedi obstajata | `slovar-povezi <root> <beseda> <b1,b2,...>` | BesedaOkno: gumbi "povezane besede" |
| Formula | varni eval enačbe celice | samo + - * / % ^ ( ) spremenljivke | `formula <root> <celica> [ime=vrednost]` | Celica/Beseda: Izračunaj formulo |
| Poglavje -> datoteka | knjiga/<pot>.md | pot znotraj projekta | `materializiraj <root> <chapterPath>` | prek CLI |
| Preveri (sprejmi) | verify: manifest + verige + pečat | - | `verify <root>` | katerikoli gumb Preveri verigo |

## Zanka igre, vhod in percepcija (po gamedev okvirju: events -> update -> draw)

- **Zanka**: `after()` periodično kliče `_tick` = update (CLI korak, poteza v verigo) + draw (Canvas). Enkratni kliki so dogodki (events).
- **Vhod (odjemanje)**: Bojišče - puscice premikajo izbranega žetona (poteza `premik`), Enter = preveri.
  Simulacija - Space = korak, S = simuliraj 10, A = samodejno, Enter = preveri, K = konec seje.
- **Percepcija (dojemanje)**: izbrani žeton "vidi" celice znotraj Chebyshev razdalje 3 (zlati obris na polju);
  `vidno_polje(razdalja)` vrne seznam vidnih celic.
- **Stanja igre**: pripravljena -> teče (korak/samodejno) -> premor (izklopljeno samodejno) -> končana (gumb Konec seje,
  poteza `konec seje: seed=...` v verigi + povzetek: celice, koraki, simboli, nadgradnje).

## Uganke (quest): pot do cilja z dialogom in nagradami

Uganka je poteza v verigi: `uganke: <id> | <vprasanje> | <pravilenOdgovor> | <nagrada> | cilj=<znak>`.

- **Dialog**: okno **Uganke** (gumb) - izbereš uganko, vpišeš odgovor, klik Odgovori.
- **Pravilen odgovor** -> poteze `nagrada: <id> | <nagrada>` in `nagrada-ucinek: <celica> z+2` (h/z/s) v verigi; učinek se vidi v simulaciji.
- **Napačen odgovor** -> nič se ne zapiše (veriga ostane cela).
- **Nagrada glede na osebno identifikacijo**: če znak celice (iz implikacij) == `cilj` uganke, se nagrada podvoji (z+2 -> z+4).
- **Iskano delo zunaj** (cilj seje: knjiga/slovar/...) je zabeležen v `hashSeje` (sha256 nad vsemi hash-i potez) - konec seje.
- Avto-uganke iz konstantnih canon formul: `quest iz-canon` (npr. `1+2 = ?`).
- CLI: `quest seznam|ustvari|iz-canon|odgovori <root> ...`

## Atribute na karakter listu (točke, ki se zbirajo)

Vsaka celica ima `atributi` (slovar točk). Nagrade ugank lahko krijejo katerikoli atribut
(`nagrada-ucinek: <celica> <atribut>+N`), ne samo h/z/s. Privzeti seznam (SLO = EN):

| SLO | EN | Kaj zbira |
|---|---|---|
| moč | strength (STR) | fizična moč |
| spretnost | dexterity (DEX) | fleksibilnost, hitrost |
| konstitucija | constitution (CON) | vzdržljivost, zdravje |
| inteligenca | intelligence (INT) | razumevanje, analiza |
| modrost | wisdom (WIS) | izkušnje, presoja |
| karizma | charisma (CHA) | vpliv, pogovor |
| sreča | luck | naključni dogodki |
| vera | faith | prepričanje |
| spomin | memory | spomin na zgodovino (verigo) |
| kaplja | paint drop | kaplje tekoče barve (ustvarjalnost) |
| steklo | glass shard | deli razbitega stekla (krhkost/spomini) |

Katerikoli atribut se da zbirati - seznam je odprt (nov atribut nastane ob prvi nagradi).

Atributi, ki spreminjajo pravila igre (ne samo zbirajo točke) - vsak atribut ima svoj učinek (formule v `docs/TEORIJA.md` §3):

- **konstitucija** dvigne zgornjo mejo hrane celice: `hMax = H_MAX + konstitucija`.
- **inteligenca** zniža prag znanja: `prag = max(1, 5 - floor(int/2))` (pametnejša prej zbira simbole).
- **modrost** mehča prekletstvo znanja: decay `h` se zmanjša za `floor(modrost/5)`.
- **spretnost >= 3** zmanjša decay za 1; **steklo >= 3** poveča decay za 1 (krhkost).
- **karizma** daje bonus na nagrade ugank: `+floor(karizma/3)` (`z+2` postane `z+3` pri karizma 3).
- **sreča >= 3** podvoji met kocke.
- **moč** omogoči požiranje močnejšega (A.moč >= B.moč + 3).
- **vera >= 3** zmanjša izgubo znanja pri požiranju (2 -> 1).
- **spomin** daje pogostejše checkpointe: interval `max(5, floor(25/(1+floor(spomin/2))))`.
- **kaplja >= 3** ob simbolu še `h + 2` (ustvarjalnost hrani).

**Interakcija** je simetrična: `interakcija: A B u` nagradi OBE celici (vsaka interakcija z drugo osebo prinese nagrado tudi drugi).

## Uganke kot dogodki s pogoji (odvisni od atributov in zgodovine)

Uganka lahko zahteva pogoje, zato je vsak dogodek odvisen od predhodnih dejanj:

- `minLvl=N`: odgovor je mogoč šele po N korakih simulacije (lvl = število korakov).
- `potrebno=<id>`: najprej mora biti odgovorjena druga uganka (zaporedje dialogov).
- `polje=v,s`: **uganaka na poziciji** — odgovor je mogoč, samo če izbrana celica stoji na polju `(v,s)` (premakni se tja prek `simulacija premik`). Avtougnanke iz dogodkov na polju imajo ta pogoj samodejno.
- `cilj=<znak>`: če znak celice ustreza cilju, se nagrada podvoji.

CLI: `quest ustvari <root> <id> | <vprasanje> | <odgovor> | <nagrada> [cilj=znak] [minLvl=N] [potrebno=id] [polje=v,s]`.
Če pogoj ni izpolnjen, odgovor zavrne BREZ poteze (veriga ostane cela).

## Pravila koherence

- Vsaka poteza je hash-vezana v verigo ob zapisu; zavrnjena poteza (npr. požri brez pogojev) NE pusti sledi.
- Stanje simulacije se vedno izpelje iz verige (replay); checkpointi pospešijo branje (O(K)).
- UI nikoli ne piše projektnih datotek direktno - samo prek CLI (notarsko pravilo, glej ARCHITECTURE.md).
