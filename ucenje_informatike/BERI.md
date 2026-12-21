# Učenje informatike · BERI

Namizna aplikacija : učenje informatike po desetih stopnicah z razlago in
vadnico. Rojena po ukazu lastnika VERBATIM : »ustvariti determinirano
namizno aplikacijo ki je uporabna kot in ne le kakor!« ; cilj
arhitekture VERBATIM : »jo delava tako da veva da aplikacija zmore
zaganjati adicije? ker to je cilj!«

## Kaj je adicija

ADICIJA = dopolnilo, ki ga aplikacija zazna sama : vsak modul v mapi
`adicije/`, ki izpolni pogodbo ( IME, NASLOV, OPIS, POSTAVKE(), VADNICA() ),
se naloži ob vsakem zagonu, pride v meni in na domačo ploščo, brez dotika
okna ali logike. Prva adicija je `stopnice` ( deset stopnic + vadnica ) ;
naslednja adicija ( igre, simulator ) je le nova datoteka v mapi.

## Določenost ( determinizem )

- odkrivanje adicij je sortirano po imenu modula : dva zagona odkrijeta
  isti seznam v istem vrstnem redu,
- vrstni red vprašanj v vadnici je fiksen, brez mešanja,
- postavke in vadnica se gradita sveže vsak klic in sta vedno enaki
  ( izmera : testi/test_vsega.py ⊢ ),
- neznan ukaz in neznana adicija padeta javno, ne tiho.

## Zahteva ( verzija zaklenjena )

- Python 3.12+
- `PySide6==6.x` ( večja posodobitev Qt prelomi gradnjo, zato verzija
  zaklenjena na glavno vejo 6 ⊙ vzorec okvir/BERI.md )
- Namestitev : `py -m pip install PySide6`
- Licenca PySide6 = LGPLv3 ( meja uporabe orodja, ne gradivo ) ; telo
  aplikacije ostane lastnina lastnika.

## Zagon ( Windows, iz korena repa )

```
py -m ucenje_informatike.okno
```

Samopreverba brez zaslona in brez PySide6 ( poročilo adicij + preizkusi ) :

```
py -m ucenje_informatike.preverba
```

Sami preizkusi ( maketa, brez zaslona ) :

```
py -m unittest discover -s ucenje_informatike/testi -t . -v
```

## Semantika

- Ena roka drži korpus ( `korpus.py`, logika ), druga okno ( `okno.py`,
  Qt ) ; med njima stori `vmesnik.py`, edina skupna točka ⊙ ⟨DVOJE-ROK⟩
  2432. Okno nikoli ne tipka v korpus neposredno, korpus nikoli ne vidi
  zaslona.
- Register adicij : vsaka adicija svojo vrstico ( ime, naslov, opis ) ;
  adicija brez registracije = skrita adicija.
- Vadnica : fiksni vrstni red, razlaga takoj po odgovoru, povzetek na
  koncu, znova od začetka.

## Meja ⚠ ( poštena )

- Okvir se pečata šele po zagonu pri lastniku ( preizkusi tukaj so
  maketa brez zaslona, PySide6 v peskovniku ni dosegljiv ⊙ vzorec
  faze 1 ).
- Ocenjevalni kviz ( deset vprašanj, ključ skrit ) živi v klepetu, ne v
  tej aplikaciji : vadnica tukaj nosi sveža vprašanja z razlago. Kdor
  hoče čisto izmero kviza, odda odgovore v klepetu, preden študira
  vadnico.
