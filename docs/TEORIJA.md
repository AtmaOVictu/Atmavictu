# TEORIJA IGRE (prva teorija, formalna)

Igra Atmavictu je **prehodni sistem nad hash-vezano verigo**. Vse, kar se zgodi, je poteza v verigi; stanje je vedno izpeljano iz verige (replay), nikoli iz UI.

## 1. Veriga (edini vir resnice)

Veriga je zaporedje potez:

```
V = (s_0, s_1, ..., s_n)
hash_i = SHA256(hash_{i-1} || canonicalJson(payload_i)),  hash_{-1} = 0...0
```

Notarsko pravilo: trditev velja (A(s)), če in samo če je s zapisana v verigi: **A(s) ⇔ s ∈ V**. UI nikoli ne piše projektnih datotek neposredno, samo prek CLI ukazov, ki pišejo poteze. `verify` je acceptor: prebere verigo, preveri vsak hash in pečat OSNOVE, izpiše PASS/FAIL.

## 2. Igra kot prehodni sistem

```
(S, P, δ)   S ... stanja, P ... poteze, δ ... prehodna funkcija
δ(s, p) = s'   če pogoji(s, p) veljajo, sicer poteza NE nastane (veriga ostane cela)
stanje(V) = fold δ čez vse poteze verige V (replay; checkpointi so samo hitra pot nazaj)
```

Celica ima stanje:

```
c = (h, z, s, v, c, nadgradnje, simboli[], atributi{}, vzdevek)
h ... hrana (energija), z ... znanje, s ... število simbolov (krogelj),
v,c ... pozicija na polju, atributi ... točkovno skladišče (moč, modrost, ...)
```

Poteze (vse hash-vezane): `korak`, `nahrani`, `pozri`, `premik`, `simbol`, `nadgradi`, `nova celica`, `vzdevek`, `interakcija`, `zmaga`, `checkpoint`, `uganke`, `nagrada`, `nagrada-ucinek`, `met`.

## 3. Atributi kot modifikatorji prehodne funkcije

Vsak atribut ni samo točka, ampak **spremeni pravila prehodov** δ:

| Atribut | Pravilo (formula) |
|---|---|
| konstitucija | hMax(c) = H_MAX + konstitucija |
| inteligenca | prag znanja: P(c) = max(1, PRAG_ZNANJA - floor(inteligenca/2)) |
| modrost | decay: D(c) = max(0, 1 + floor(z/10) - floor(modrost/5) - [spretnost>=3] + [steklo>=3]) |
| spretnost >= 3 | -1 k decay (hitrejša celica manj strada) |
| steklo >= 3 | +1 k decay (krhkost: znanje tehta več) |
| karizma | bonus na nagrade ugank: +floor(karizma/3) |
| sreča >= 3 | met kocke x2 |
| moč | omogoči požiranje močnejšega: moč(A) >= moč(B) + 3 |
| vera >= 3 | pri požiranju izguba z manjša: 1 namesto 2 |
| spomin | pogostejši checkpointi: interval = max(5, floor(25 / (1 + floor(spomin/2)))) |
| kaplja >= 3 | ob simbolu še h + 2 (ustvarjalnost hrani) |

**Senca** (stranski učinek istih atributov): če je `steklo >= 3` ali `z < 0`, celica vsak korak sesa `h - 1` vsaki sosednji celici znotraj vidnega polja (`Chebyshev <= VIDNO_POLJE`) in sama dobi `h + 1` — poteza `senca: A -> B` v verigi. Senca je torej prostorsko omejena: deluje samo, kar vidiš.

## 4. Znanje je blagoslov in prekletstvo (formalno)

Znanje z prinaša simbole (blagoslov), a hkrati pospešuje padec hrane (prekletstvo):

```
ob koraku:  h' = max(0, h - D(c)),  z' = z + 1 (če h' > 0), sicer z - 1
če z' >= P(c):  s += 1, z' -= P(c), izberi simbol iz Σ (seeded RNG)
```

D(c) narašča z z: več znanja pomeni hitrejši padec h. To je matematično ista ideja kot "spoznanje boli".

## 5. Interakcija je simetričen prehod, prostorsko pogojen

Vsaka interakcija z drugo celico nagradi **obe**:

```
δ(s, interakcija(A, B, u))  →  u se uporabi na A IN na B   (npr. z+1 h+1 na obe)
pogoji: A != B, obe obstajata v verigi, u je seznam atribut+N,
        Chebyshev(A,B) = max(|Δv|, |Δs|) <= VIDNO_POLJE (3)   <- prostorsko pravilo
```

Isto prostorsko pravilo velja za požri: `δ(s, pozri(A,B))` velja le, če sta A in B znotraj vidnega polja. Polje torej ni samo risba - je del prehodne funkcije: razdalja med celicama odloča, katere poteze sploh obstajajo.

## 6. Determinizem in zmaga

Vse naključje izhaja iz seedov: `rng = mulberry32(SHA256(seed))` - isti seed, iste poteze, isti končni hash verige. Zmaga: obstaja celica c z `s(c) >= |Σ|` (vsi simboli/kroglje zbrani) - tedaj se zapiše poteza `zmaga`.

## 7. Zakaj je to dobra ideja (in zakaj ne prec slišati)

- **Preverljivost**: ker je stanje funkcija verige, lahko kdorkoli kadarkoli preveri katerikoli trenutek nazaj (verify, checkpointi). UI ne more lagati - piše samo prek potez.
- **Logična koherenca**: poteza brez izpolnjenih pogojev ne obstaja; veriga ostane cela. Ni "tihega" stanja.
- **Igra, ki se gradi od znotraj**: nove celice, vzdevki, uganke in atributi so sami poteze - igra raste z igranjem, a vsaka rast je zapisana.
- Omejitev (pošteno): verify preverja verigo in pečat, ne pa vsebine slovar/*.md (te so samo sha256 referencirane v potezah nadgradnje).

## 8. Praksa s primeri (dejanski izhodi CLI, projekt z LICENSE-OSNOVA)

Ustvari projekt in celici iz slovarja:

```
node build/src/atmaCli.js slovar-shrani <root> energija "Sposobnost opravljanja dela."
node build/src/atmaCli.js simulacija ustvari <root> energija,delo ""
# -> {"ustvarjene":["delo"],"preskocene":["energija"]}
```

Korak je poteza z logično uro (nikoli pravi čas):

```
node build/src/atmaCli.js simulacija korak <root> demo
# igra.jsonl, seq 1:
# {"seq":1,"pravilo":"korak: delo h=9 z=1 s=0","occurredAt":"tick:1",
#  "previousHash":"000...0","hash":"a6a82c0be612..."}
```

Stanje po 5 korakih (prag znanja P=5 je bil presežen -> simbol in nadgradnja shrambe):

```
node build/src/atmaCli.js simulacija stanje <root>
# energija: (h=5, z=0, s=1, simboli=['⟡']),  delo: (h=5, z=0, s=1, simboli=['⊕'])
```

Interakcija nagradi OBE celici (eno poteza, dva učinka ob replayu):

```
node build/src/atmaCli.js simulacija interakcija <root> energija delo "z+1 h+1"
# -> poteza "interakcija: energija delo z+1 h+1"
# stanje potem: energija (h=6, z=3, s=1), delo enako +1/+1
```

Vzdevek spremeni ime karakterja (original ostane v verigi):

```
node build/src/atmaCli.js simulacija vzdevek <root> energija iskra
# karakterji: [('delo','vezalec',{}), ('iskra','prerok',{})]   <- ime = vzdevek
```

Uganka z dogodkovnim pogojem (odgovor šele po 3 korakih):

```
node build/src/atmaCli.js quest ustvari <root> "q1 | Koliko je 1+2? | 3 | z+2 | minLvl=3"
node build/src/atmaCli.js quest odgovori <root> q1 3 energija
# -> {"pravilno":true,"nagrada":"z+2"} + potezi "nagrada: q1 | z+2" in "nagrada-ucinek: energija z+2"
# pred izpolnjenim pogojem: {"pravilno":false,"sporocilo":"pogoj ni izpolnjen: potreben lvl 3 ..."}
```

Preverjanje verige (acceptor):

```
node build/src/atmaCli.js igra stanje <root>
# IGRA VERIGA: PASS (potez: 19)   ZADNJI HASH: 502beb95...
```

Dogodek na polju (seeded, vsak korak verjetnost 25 % na celico) - resni izhod `simulacija scenarij <root> pot-skozi-svet 12` (2 celici, 12 korakov, 33 potez, veriga PASS):

```
"delo @(0,0): uganka na polju -> quest 'polje-0-0-t1'"
"delo: simbol π, nadgradnja 1"
"delo @(0,0): del razbitega stekla (+steklo 1)"
"energija @(0,0): uganka na polju -> quest 'polje-0-0-t6'"
...
ugankeNaPolju: [{ id: "polje-0-0-t1", vprasanje: "Kaj nosi znanje naprej?", nagrada: "z+2", ... }]
IGRA VERIGA: PASS (potez: 33)
```

Scenarij je torej samo **zaporedje korakov z dogodki**, ki ga določa seed; ker je vsak dogodek poteza, je celotna "pot skozi svet" preverljiva nazaj kot zgodba (kronika).

Formule atributov na konkretnem primeru (celica z z=10, modrost=5, spretnost=3, steklo=3):

```
decay = max(0, 1 + floor(10/10) - floor(5/5) - 1 + 1) = 1   -> h pade za 1, ne za 2
prag  = max(1, 5 - floor(inteligenca/2));  inteligenca=4 -> prag=3 (simbol že po 3 korakih)
```

## 9. Kako teorija usmerja prakso (smer igre)

- Ker je stanje funkcija verige, **UI ne rabi vedeti ničesar o stanju** - bere `simulacija stanje`, piše samo prek CLI. Zato lahko okna menjamo (okno/zavihek), ne da bi ogrozili podatke.
- Ker je vsaka poteza pogojena, **napake ne obstajajo tiho**: zavrnjena poteza ne pusti sledi, `verify` vidi vsako luknjo v verigi.
- Ker so atributi modifikatorji δ, **nova pravila dodajamo kot nove funkcije nad istim stanjem** (npr. prostorsko pravilo: pogoj na Chebyshev razdalji med (v,c) celic), ne kot nov format podatkov.
- Ker je znanje prekletstvo (decay raste z z), **optimalna strategija ni nabiranje z, ampak ravnotežje**: nahranjevanje, interakcije (oboje nagrajeni) in pravočasno rojevanje novih celic.

## 10. Grafična odločitev (zakaj tkinter + Canvas)

Ostajamo v **python/tkinterju in rišemo po Canvasu sami**: polje je mreža, celice so krogi, podatki (h/z) so črtice. To je za to igro dovolj. Omejitve tkinterja so pošteno: brez GPU pospešitve, brez CSS/HTML, brez pravih animacij (samo `after()`), brez prosojnosti in zaobljenih kotov, brez videa; teme ttk so omejene (`clam` je najbolj fleksibilna), pisave samo sistemske, Treeview barvamo samo prek tagov, DPI je grobo. Za bogatejšo grafiko bi šli v PySide/PyQt (večja odvisnost) ali Dear PyGui (GPU) — odločitev: **ne**, ostanemo lokalno in brez odvisnosti, rišemo po svoje.
