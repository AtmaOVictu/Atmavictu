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
3. A je močnejša: `A.z >= B.z` (šibkejši ne požre močnejšega)
4. B ima kaj izgubiti: `B.h >= 4`

Učinek: `A.h += 3`, `B.h -= 4`, `B.z -= 2`. Skupaj `-1`: požiranje izgublja energijo
(arbitrarna izbira konstant, ne fizikalni zakon; za ohranjanje bi bilo `+4 / -4`).

## Kaj vse igra zmoreva uvesti (poteze)

`korak`, `nahrani` (h+2), `pozri` (pogoji zgoraj), `premik` (polje), `simbol`, `nadgradnja`,
`nova celica` (rojevanje/meta), `checkpoint`, `met` kocke (seed), `urok` (gumb s funkcijo),
`capture` (vsebina v manifest), `materializiraj` (poglavje -> datoteka), `slovar-shrani` (beseda -> celica).
