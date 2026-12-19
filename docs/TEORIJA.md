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

## 4. Znanje je blagoslov in prekletstvo (formalno)

Znanje z prinaša simbole (blagoslov), a hkrati pospešuje padec hrane (prekletstvo):

```
ob koraku:  h' = max(0, h - D(c)),  z' = z + 1 (če h' > 0), sicer z - 1
če z' >= P(c):  s += 1, z' -= P(c), izberi simbol iz Σ (seeded RNG)
```

D(c) narašča z z: več znanja pomeni hitrejši padec h. To je matematično ista ideja kot "spoznanje boli".

## 5. Interakcija je simetričen prehod

Vsaka interakcija z drugo celico nagradi **obe**:

```
δ(s, interakcija(A, B, u))  →  u se uporabi na A IN na B   (npr. z+1 h+1 na obe)
pogoji: A != B, obe obstajata v verigi, u je seznam atribut+N
```

## 6. Determinizem in zmaga

Vse naključje izhaja iz seedov: `rng = mulberry32(SHA256(seed))` - isti seed, iste poteze, isti končni hash verige. Zmaga: obstaja celica c z `s(c) >= |Σ|` (vsi simboli/kroglje zbrani) - tedaj se zapiše poteza `zmaga`.

## 7. Zakaj je to dobra ideja (in zakaj ne prec slišati)

- **Preverljivost**: ker je stanje funkcija verige, lahko kdorkoli kadarkoli preveri katerikoli trenutek nazaj (verify, checkpointi). UI ne more lagati - piše samo prek potez.
- **Logična koherenca**: poteza brez izpolnjenih pogojev ne obstaja; veriga ostane cela. Ni "tihega" stanja.
- **Igra, ki se gradi od znotraj**: nove celice, vzdevki, uganke in atributi so sami poteze - igra raste z igranjem, a vsaka rast je zapisana.
- Omejitev (pošteno): verify preverja verigo in pečat, ne pa vsebine slovar/*.md (te so samo sha256 referencirane v potezah nadgradnje).
