# Knjižnica iger · BERI

Aplikacija je ena mapa datotek. Pozeni `python3 dom.py` v terminalu.
Brez namestitve, brez strežnika, brez gradenj. Kar tu zapišeš, je tvoje.
( Prepis v pravi program ⊙ sodba ⟡ »usoda knjižnice je prepis« ; izvirnik
HTML ∧ JS @`knjiznica-iger/`, ta telo je Python, izguba 0. )

## Kaj je v mapi

- `dom.py` : lupina: tukaj tečejo igre; na dnu je seznam naloženih datotek iger in komponent
- `knjiznica.py` : jedro: gradniki, prostor, zaključna plošča, pogovor, ura, shramba, register izmer, platno
- `igre/` : tukaj živijo igre: **ena igra = ena datoteka**
- `igre/vzorec.py` : prazna igra: skopiraj jo in spremeni v svojo
- `komponente/` : deli, deljivi med igrami: ena komponenta = ena datoteka, prijavi se z `Igre.komponenta`
- `preizkusi.py` : izmera brez tebe: `python3 preizkusi.py` ( 26 preizkusov )

## Kako dodam svojo igro (trije koraki)

1. Skopiraj `igre/vzorec.py` in preimenuj, npr. `igre/moja_igra.py`.
2. V datoteki spremeni: `id` (eno besedilo, brez presledkov), `naslov`, `znak`, `opis`, `zacetek` (telo igre).
3. Dodaj eno vrstico v `igre/__init__.py`:
   `from . import moja_igra`

To je vse. Pozeni `python3 dom.py` in tvoja igra stoji na domu, brez vsake druge prijave.

## Gradniki, ki jih ponuja knjižnica

| Klic | Kaj naredi |
|---|---|
| `Igre.dodaj({id, naslov, znak, vrsta, opis, zacetek})` | prijavi igro na dom |
| `Igre.prazno(el)` | izprazni prostor |
| `Igre.okvir(razred, [otroci])` | okvir z razredom in otroki |
| `Igre.gumb(razred, besedilo, klik)` | gumb ( na terminalu : številčna izbira ) |
| `Igre.glava(stopnja, razred, besedilo)` | naslov |
| `Igre.odstavek(razred, besedilo)` / `Igre.oznaka(...)` | odstavek / oznaka |
| `Igre.seznam(razred, [otroci])` / `Igre.postavka(...)` | seznam in postavka |
| `Igre.zakljucnaPlosca(prostor, domov, naslov, lekcija, izmera?)` | zaključna plošča z gumbom Domov |
| `Igre.pogovor(prostor, domov, {prizori, izmera, zabelezi?, pokaziNajboljso?})` | pogon dialogov: prizori z likom, REK-ovimi odgovori in svetlobo |
| `Igre.ura(korak, milisekunde)` | ura simulacije: `.zagon()` ( en paket korakov ) in `.ustavi()` |
| `Igre.shrani(kljuc, vrednost)` / `Igre.preberi(kljuc)` | stanje, ki preživi v datoteki `shramba.json` |
| `Igre.zabelezi(idIgre, {izmera, tekst})` | zabeleži izmero v register |
| `Igre.izmere(idIgre)` / `Igre.najboljsa(idIgre, vecjeJeBoljse)` | zgodovina ∧ najboljša izmera; najboljša se pokaže na kartici doma |
| `Igre.platno(sirina, visina)` | platno za risanje: `.postavi(x, y, znak)` ∧ `.risi()` ( ASCII mreža ) |
| `Igre.komponenta(ime, izdelovalec)` / `Igre.uporabi(ime, …)` | prijavi ∧ uporabi del iz mape komponente/ |

Vsak `zacetek(prostor, domov)` dobi prostor, kjer gradi, in gumb `domov()`, ki vrne na dom.
Pri prijavi igre lahko dodaš `vrsta: "igra" | "dialog" | "simulacija"` (dom razvrsti v kategorije)
in `smerIzmere: "vecje" | "manjse"` (katera izmera šteje za najboljšo).

## Zakon iger

Vsaka trditev v igri nosi izmero; kar je laž, je definirana kot laž ( izmera ×0 ∧ zakaj ).
Igra brez izmere je kip. Kalup novih iger ( `igre/vzorec.py` ) nosi ta zakon ( `ZAKON_IGRE` ),
ulovi-laz ga izreče pred igro ( `DEFINICIJA_LAZI` ), tehtnica razloži vsak par ( `zakaj` ),
drsnik pa meri mejo ( `znotraj_mej` ). Preizkusov : 26 ( `python3 preizkusi.py` ).

## Simulacije

Ista knjižnica zn simulacije: `Igre.ura` vozi korake ( hitrost nastaviš v milisekundah;
na terminalu en zagon pomeni en paket korakov ). Ko igralca zapustiš, kliči `ura.ustavi()`.

## Nasmernje

Besedila v igrah so slovenščina. Kar ni slovenščina, je najmanj zaželjeno.
