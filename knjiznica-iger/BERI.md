# Knjižnica iger · BERI

Aplikacija je ena mapa datotek. Odpri `index.html` z dvoklikom v brskalniku.
Brez namestitve, brez strežnika, brez gradenj. Kar tu zapišeš, je tvoje.

## Kaj je v mapi

- `index.html` : lupina: tukaj tečejo igre; na dnu je seznam naloženih datotek iger in komponent
- `knjiznica.js` : jedro: gradniki, dom, zaključna plošča, pogovor, ura, shramba, register izmer, platno
- `slog.css` : ves videz na enem mestu
- `igre/` : tukaj živijo igre: **ena igra = ena datoteka**
- `igre/vzorec.js` : prazna igra: skopiraj jo in spremeni v svojo
- `komponente/` : deli, deljivi med igrami: ena komponenta = ena datoteka, prijavi se z `Igre.komponenta`

## Kako dodam svojo igro (trije koraki)

1. Skopiraj `igre/vzorec.js` in preimenuj, npr. `igre/moja-igra.js`.
2. V datoteki spremeni: `id` (eno besedilo, brez presledkov), `naslov`, `znak`, `opis`, `zacetek` (telo igre).
3. Odpri `index.html` in dodaj eno vrstico med ostale igre:
   `<script src="igre/moja-igra.js"></script>`

To je vse. Odpri `index.html` in tvoja igra stoji na domu, brez vsake druge prijave.

## Gradniki, ki jih ponuja knjižnica

| Klic | Kaj naredi |
|---|---|
| `Igre.dodaj({id, naslov, znak, vrsta, opis, zacetek})` | prijavi igro na dom |
| `Igre.prazno(el)` | izprazni prostor |
| `Igre.okvir(razred, [otroci])` | okvir (div) z razredom in otroki |
| `Igre.gumb(razred, besedilo, klik)` | gumb s klikom |
| `Igre.glava(stopnja, razred, besedilo)` | naslov h1 do h6 |
| `Igre.odstavek(razred, besedilo)` / `Igre.oznaka(...)` | odstavek / oznaka |
| `Igre.seznam(razred, [otroci])` / `Igre.postavka(...)` | seznam in postavka |
| `Igre.zakljucnaPlosca(prostor, domov, naslov, lekcija, izmera?)` | zaključna plošča z gumbom Domov |
| `Igre.pogovor(prostor, domov, {prizori, izmera})` | pogon dialogov: prizori z likom, REK-ovimi odgovori in svetlobo |
| `Igre.ura(korak, milisekunde)` | ura simulacije: `.zagon()` in `.ustavi()` |
| `Igre.shrani(kljuc, vrednost)` / `Igre.preberi(kljuc)` | stanje, ki preživi zaprt brskalnik |
| `Igre.zabelezi(idIgre, {izmera, tekst})` | zabeleži izmero v register |
| `Igre.izmere(idIgre)` / `Igre.najboljsa(idIgre, vecjeJeBoljse)` | zgodovina ∧ najboljša izmera; najboljša se pokaže na kartici doma |
| `Igre.platno(sirina, visina)` | platno za risanje: `{element, kontekst, sirina, visina}` |
| `Igre.komponenta(ime, izdelovalec)` / `Igre.uporabi(ime, …)` | prijavi ∧ uporabi del iz mape komponente/ |

Vsak `zacetek(prostor, domov)` dobi prostor, kjer gradi, in gumb `domov()`, ki vrne na dom.

Pri prijavi igre lahko dodaš `vrsta: "igra" | "dialog" | "simulacija"` (dom razvrsti v kategorije)
in `smerIzmere: "vecje" | "manjse"` (katera izmera šteje za najboljšo).

Vsak `zacetek(prostor, domov)` dobi prostor, kjer gradi, in gumb `domov()`, ki vrne na dom.

## Simulacije

Ista knjižnica zn simulacije: vsak korak je en klic `Igre.ura` (hitrost nastaviš v milisekundah).
Ko igrač zapusti, kliči `ura.ustavi()`, da ura ne teče v prazno.

## Nasmernje

Besedila v igrah so slovenščina. Kar ni slovenščina, je najmanj zaželjeno.
Trditve brez izmere so v igrah vedno označene kot laž; tako ostane poučno tisto, kar je poučno.
